"""RDN settings → one retained RdnConfig per node.

Published on ``mc/rdn/desired/device/{id}/config`` as plain protobuf (no fabric
prefix), as defined by docs/rdn_config.proto. Each message holds everything set in
Mission Control: fleet settings, then the node's own, then the values Mission
Control fills in itself (Net Time address, active event).

A node leaves any field that is missing as it is. Clearing a setting therefore
does not undo it on the node; undoing something takes an explicit value.
"""
from __future__ import annotations

import asyncio
import ipaddress
import logging
import re
import uuid
from collections.abc import Callable
from typing import Any
from urllib.parse import urlsplit

import voluptuous as vol
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.start import async_at_started
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from custom_components.core_configurator.helpers import get_url
from custom_components.shared_libraries.fabric import PRESENCE_ONLINE
from custom_components.shared_libraries.mc_codec import WIRE_MAGIC, encode_message
from custom_components.shared_libraries.mqtt import async_publish

from .const import (
    CORE_CONFIGURATOR_UPDATED,
    DOMAIN,
    GAME_MASTER_ACTIVE_CHANGED,
    GAME_MASTER_ACTIVE_EVENT_ID,
    GAME_MASTER_DOMAIN,
    KEY_NET_TIME,
    MQTT_KIND_RDN,
    RDN_CONFIG_STORE,
    RDN_CONFIG_STORE_VERSION,
)

_LOGGER = logging.getLogger(__name__)

LABEL_MAX = 32

# Node ids are 2 to 99, written as two digits.
_NODE_ID = re.compile(r"0[2-9]|[1-9][0-9]")


def _setting(validator: Any) -> Any:
    return vol.Any(None, validator)


def _number(low: int, high: int) -> Any:
    return _setting(vol.All(int, vol.Range(min=low, max=high)))


# What staff can set. These limits only catch typing mistakes: the firmware
# clamps to its own. Null clears a setting: it is no longer sent.
SETTINGS_SCHEMA = vol.Schema(
    {
        vol.Optional("status_interval_s"): _number(1, 3600),
        vol.Optional("frozen"): _setting(bool),
        vol.Optional("max_children"): _number(0, 8),
        vol.Optional("max_depth"): _number(0, 8),
        vol.Optional("pinned_parent"): _number(2, 99),
        vol.Optional("record_rate_limit"): _number(0, 1000),
        vol.Optional("log_level"): _setting(vol.In(["error", "warn", "info", "debug"])),
    }
)


def get_rdn_config_manager(hass: HomeAssistant) -> RdnConfigManager | None:
    """Return the running manager, if Data Node Nexus is loaded."""
    return hass.data.get(DOMAIN, {}).get("rdn_config")


class RdnConfigManager:
    """Holds fleet and per-node settings and keeps each node's topic current."""

    def __init__(self, hass: HomeAssistant) -> None:
        self.hass = hass
        self._store: Store[dict[str, Any]] = Store(
            hass, RDN_CONFIG_STORE_VERSION, RDN_CONFIG_STORE
        )
        self._fleet: dict[str, Any] = {}
        # id -> {"label", "settings", "published": {"version", "fields"}}
        self._nodes: dict[str, dict[str, Any]] = {}
        # Nodes the presence tracker currently knows.
        self._known: set[str] = set()
        self._started = False
        self._lock = asyncio.Lock()
        self._unsubs: list[Callable[[], None]] = []

    async def async_load(self) -> None:
        data = await self._store.async_load() or {}
        self._fleet = data.get("fleet") or {}
        self._nodes = data.get("nodes") or {}

    async def _async_save(self) -> None:
        await self._store.async_save({"fleet": self._fleet, "nodes": self._nodes})

    @callback
    def async_start(self) -> None:
        """Follow the sources of the automatic values and begin publishing."""

        @callback
        def _source_changed(_event: Event) -> None:
            self._schedule(self._async_publish_all())

        async def _started(_hass: HomeAssistant) -> None:
            self._started = True
            await self._async_publish_all(force=True)

        for event in (CORE_CONFIGURATOR_UPDATED, GAME_MASTER_ACTIVE_CHANGED):
            self._unsubs.append(self.hass.bus.async_listen(event, _source_changed))
        # Not before startup finishes: Game Master may still be loading, and a
        # config without the event would briefly tell nodes that there is none.
        self._unsubs.append(async_at_started(self.hass, _started))

    @callback
    def async_stop(self) -> None:
        self._started = False
        while self._unsubs:
            self._unsubs.pop()()

    @callback
    def handle_presence(self, device_id: str, presence: str | None) -> None:
        """Publish to a node that appears; drop everything for a removed one."""
        if not _NODE_ID.fullmatch(device_id):
            return
        if presence is None:
            self._known.discard(device_id)
            self._schedule(self._async_forget(device_id))
            return
        self._known.add(device_id)
        # Resending on connect also restores a topic the broker has lost.
        self._schedule(
            self._async_publish_node(device_id, force=presence == PRESENCE_ONLINE)
        )

    def _schedule(self, coro: Any) -> None:
        self.hass.async_create_task(coro, "data_node_nexus RDN config")

    # --- Settings -----------------------------------------------------------

    async def async_update(
        self,
        device_id: str | None,
        settings: dict[str, Any],
        *,
        label: str | None = None,
    ) -> None:
        """Merge ``settings`` into the fleet or one node, then publish."""
        if device_id is None:
            if label is not None or settings.get("pinned_parent") is not None:
                raise ValueError("Labels and pinned parents are set per RDN")
            self._merge(self._fleet, settings)
            await self._async_save()
            await self._async_publish_all()
            return

        if device_id not in self._known:
            raise ValueError(f"RDN {device_id} is not known")
        if settings.get("pinned_parent") == int(device_id):
            raise ValueError("An RDN cannot be its own parent")
        node = self._nodes.setdefault(device_id, {})
        self._merge(node.setdefault("settings", {}), settings)
        if label is not None:
            node["label"] = label.strip()
        await self._async_save()
        await self._async_publish_node(device_id)

    @staticmethod
    def _merge(target: dict[str, Any], changes: dict[str, Any]) -> None:
        for key, value in changes.items():
            if value is None:
                target.pop(key, None)
            else:
                target[key] = value

    def describe_node(self, device_id: str) -> dict[str, Any]:
        node = self._nodes.get(device_id) or {}
        return {
            "label": node.get("label") or "",
            "settings": node.get("settings") or {},
            "version": (node.get("published") or {}).get("version"),
        }

    def describe_fleet(self) -> dict[str, Any]:
        return {
            "settings": self._fleet,
            "time_server": self._time_server(),
            "event_id": self._event_id(),
        }

    # --- Automatic values ---------------------------------------------------

    def _time_server(self) -> str | None:
        """Net Time's address. Nodes cannot rely on DNS, so IPv4 only."""
        try:
            host = urlsplit(get_url(self.hass, KEY_NET_TIME)).hostname or ""
            return str(ipaddress.IPv4Address(host))
        except ValueError:
            return None

    def _event_id(self) -> str | None:
        """The active event as 32 hex digits."""
        event_id = self.hass.data.get(GAME_MASTER_DOMAIN, {}).get(
            GAME_MASTER_ACTIVE_EVENT_ID
        )
        try:
            return uuid.UUID(str(event_id)).hex if event_id else None
        except ValueError:
            return None

    # --- Publishing ---------------------------------------------------------

    def _fields_for(self, device_id: str) -> dict[str, Any]:
        node = self._nodes.get(device_id) or {}
        # 0 unpins. Always sent, because a missing field would leave an old pin.
        fields = {"pinned_parent": 0, **self._fleet, **(node.get("settings") or {})}
        for key, value in (
            ("time_server", self._time_server()),
            ("event_id", self._event_id()),
        ):
            if value is not None:
                fields[key] = value
        return fields

    async def _async_publish_all(self, *, force: bool = False) -> None:
        for device_id in sorted(self._known):
            await self._async_publish_node(device_id, force=force)

    async def _async_publish_node(self, device_id: str, *, force: bool = False) -> None:
        """Publish if the node's config changed, or always with ``force``."""
        async with self._lock:
            if not self._started or device_id not in self._known:
                return
            fields = self._fields_for(device_id)
            published = (self._nodes.get(device_id) or {}).get("published") or {}
            changed = published.get("fields") != fields
            if not changed and not force:
                return
            version = published.get("version", 0)
            if changed:
                # Clock-based, so versions are not reused if this store is lost
                # and a node cannot look up to date when it is not.
                version = max(version + 1, int(dt_util.utcnow().timestamp()))
            payload = encode_message(
                "RdnConfig", {"version": version, **fields}, wire="protobuf"
            )[len(WIRE_MAGIC) :]
            if not await self._async_send(device_id, payload):
                return
            if changed:
                self._nodes.setdefault(device_id, {})["published"] = {
                    "version": version,
                    "fields": fields,
                }
                await self._async_save()

    async def _async_forget(self, device_id: str) -> None:
        async with self._lock:
            if device_id in self._known:  # came back online meanwhile
                return
            await self._async_send(device_id, b"")
            if self._nodes.pop(device_id, None) is not None:
                await self._async_save()

    async def _async_send(self, device_id: str, payload: bytes) -> bool:
        try:
            await async_publish(
                self.hass,
                MQTT_KIND_RDN,
                "desired",
                "device",
                device_id,
                "config",
                payload=payload,
                qos=1,
                retain=True,
            )
        except HomeAssistantError as err:
            # Sent again when the node next connects or its config changes.
            _LOGGER.warning("RDN %s config not published: %s", device_id, err)
            return False
        return True
