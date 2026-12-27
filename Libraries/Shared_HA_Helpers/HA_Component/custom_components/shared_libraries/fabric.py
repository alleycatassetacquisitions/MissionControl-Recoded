"""MQTT fabric presence — status/LWT → HA devices and presence entities.

Reusable by Data Node Nexus (``dnn`` FDNs, ``rdn`` RDNs, ``ldn`` LDNs) and AlleycatTV (``tv``).

Design contracts
----------------
- Status and LWT create a Home Assistant device and a presence entity
  (``online`` / ``offline`` / ``unknown``).
- Presence comes only from the plain status topic. A kind may also report
  telemetry on ``mc/{kind}/status/{id}/pb``; it decorates a device that
  presence created and never creates one or marks it online.
- Integrations do not open a private MQTT client; this module uses
  ``shared_libraries.mqtt.async_subscribe``.
- Calling integrations own the config entry id passed into
  ``async_start_presence_tracking`` so devices appear under that entry.
"""
from __future__ import annotations

import json
import logging
import re
from collections.abc import Callable
from dataclasses import dataclass, field
from typing import Any

from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import device_registry as dr
from homeassistant.util import dt as dt_util

from .mqtt import async_subscribe, mc_topic

_LOGGER = logging.getLogger(__name__)

PRESENCE_ONLINE = "online"
PRESENCE_OFFLINE = "offline"
PRESENCE_UNKNOWN = "unknown"

_VALID_PRESENCE = frozenset({PRESENCE_ONLINE, PRESENCE_OFFLINE, PRESENCE_UNKNOWN})

# hass.data[DOMAIN]["presence"][kind] → PresenceTracker
DATA_PRESENCE = "presence"
# hass.data[DOMAIN]["presence_listeners"][kind] → listeners, kept across trackers
DATA_PRESENCE_LISTENERS = "presence_listeners"

# Telemetry sits beside presence: mc/{kind}/status/{device_id}/pb
TELEMETRY_SEGMENT = "pb"

# Kinds that share an HA domain with another kind. Their ids are prefixed in HA
# so RDN "07" and an FDN "07" (both data_node_nexus) stay separate devices.
_PREFIXED_KINDS = frozenset({"rdn", "ldn"})

# payload -> normalised report, or None when it cannot be read
TelemetryParser = Callable[[bytes | str], dict[str, Any] | None]

# (device_id, presence) on every status message; presence None = forgotten
PresenceListener = Callable[[str, str | None], None]


def registry_device_id(kind: str, device_id: str) -> str:
    """Return the id used in HA's device registry and entity ids."""
    return f"{kind}_{device_id}" if kind in _PREFIXED_KINDS else device_id


def _slug_device_id(device_id: str) -> str:
    """Make a device_id safe for entity_id segments."""
    slug = re.sub(r"[^a-zA-Z0-9_]", "_", device_id).lower()
    return slug or "unknown"


def presence_entity_id(domain: str, device_id: str) -> str:
    """Return the sensor entity_id for a fabric presence entity."""
    return f"sensor.{domain}_{_slug_device_id(device_id)}_presence"


def parse_presence_payload(payload: bytes | str | None) -> str:
    """Map an MQTT status/LWT payload to online | offline | unknown.

    Accepted forms:
    - Plain text ``online`` / ``offline`` / ``unknown`` (case-insensitive)
    - Empty or missing payload → ``offline`` (typical LWT)
    - JSON object with boolean ``online`` or string ``state`` / ``status``
    """
    if payload is None:
        return PRESENCE_OFFLINE

    if isinstance(payload, bytes):
        if not payload:
            return PRESENCE_OFFLINE
        try:
            text = payload.decode("utf-8")
        except UnicodeDecodeError:
            return PRESENCE_UNKNOWN
    else:
        text = str(payload)

    text = text.strip()
    if not text:
        return PRESENCE_OFFLINE

    lower = text.lower()
    if lower in _VALID_PRESENCE:
        return lower

    if text[0] == "{":
        try:
            data = json.loads(text)
        except json.JSONDecodeError:
            return PRESENCE_UNKNOWN
        if isinstance(data, dict):
            if "online" in data:
                return PRESENCE_ONLINE if data["online"] else PRESENCE_OFFLINE
            for key in ("state", "status", "presence"):
                value = data.get(key)
                if isinstance(value, str) and value.lower() in _VALID_PRESENCE:
                    return value.lower()
                if isinstance(value, bool):
                    return PRESENCE_ONLINE if value else PRESENCE_OFFLINE

    return PRESENCE_UNKNOWN


def device_id_from_status_topic(kind: str, topic: str) -> str | None:
    """Extract device_id from ``mc/{kind}/status/{device_id}``."""
    prefix = mc_topic(kind, "status") + "/"
    if not topic.startswith(prefix):
        return None
    device_id = topic[len(prefix) :]
    if not device_id or "/" in device_id:
        return None
    return device_id


def device_id_from_telemetry_topic(kind: str, topic: str) -> str | None:
    """Extract device_id from ``mc/{kind}/status/{device_id}/pb``."""
    suffix = f"/{TELEMETRY_SEGMENT}"
    if not topic.endswith(suffix):
        return None
    return device_id_from_status_topic(kind, topic[: -len(suffix)])


@dataclass
class TelemetryReport:
    """Latest telemetry report from one endpoint."""

    data: dict[str, Any]
    # Arrival time (ISO). None for a retained replay: its real age is unknown.
    received_at: str | None


@dataclass
class PresenceDevice:
    """Tracked fabric endpoint."""

    device_id: str
    presence: str = PRESENCE_UNKNOWN
    attributes: dict[str, Any] = field(default_factory=dict)


class PresenceTracker:
    """Subscribes to ``mc/{kind}/status/#`` and mirrors presence into HA."""

    def __init__(
        self,
        hass: HomeAssistant,
        kind: str,
        *,
        config_entry_id: str,
        domain: str,
        manufacturer: str = "Alleycat",
        model: str | None = None,
        name_prefix: str | None = None,
        telemetry_parser: TelemetryParser | None = None,
        telemetry_attributes: tuple[str, ...] = (),
        on_presence: PresenceListener | None = None,
    ) -> None:
        self.hass = hass
        self.kind = kind
        self.config_entry_id = config_entry_id
        self.domain = domain
        self.manufacturer = manufacturer
        self.model = model or kind.upper()
        self.name_prefix = name_prefix or kind.upper()
        self._telemetry_parser = telemetry_parser
        # Only these go on the entity. Reports arrive every few seconds, and a
        # changing counter in the attributes would write a recorder row each time.
        self._telemetry_attributes = telemetry_attributes
        self._on_presence = on_presence
        self._telemetry: dict[str, TelemetryReport] = {}
        self._unreadable: set[str] = set()
        self._devices: dict[str, PresenceDevice] = {}
        # After forget, ignore offline/empty status echoes until a real online.
        self._forgotten: set[str] = set()
        self._unsub: Callable[[], None] | None = None

    @property
    def devices(self) -> dict[str, PresenceDevice]:
        return dict(self._devices)

    def list_devices(self) -> list[dict[str, Any]]:
        """Serialisable device list for websocket / panels."""
        return [
            {
                "device_id": device.device_id,
                "presence": device.presence,
                "entity_id": self._entity_id(device.device_id),
                **device.attributes,
                **self._telemetry_fields(device.device_id),
            }
            for device in sorted(
                self._devices.values(), key=lambda item: item.device_id
            )
        ]

    def _entity_id(self, device_id: str) -> str:
        return presence_entity_id(
            self.domain, registry_device_id(self.kind, device_id)
        )

    def _telemetry_fields(self, device_id: str) -> dict[str, Any]:
        """Full latest report for panels; empty for kinds without telemetry."""
        if self._telemetry_parser is None:
            return {}
        report = self._telemetry.get(device_id)
        return {
            "telemetry": report.data if report else None,
            "last_report_at": report.received_at if report else None,
        }

    async def async_forget_device(self, device_id: str) -> bool:
        """Remove a fabric device so its id can be reused or retired.

        Clears the in-memory tracker entry, HA device registry row, presence
        state, and the retained ``mc/{kind}/status/{device_id}`` topic (plus its
        ``/pb`` telemetry for kinds that report it). Offline
        or empty MQTT echoes are ignored until the device publishes online again.
        """
        device_id = (device_id or "").strip()
        if not device_id:
            return False

        self._forgotten.add(device_id)
        self._devices.pop(device_id, None)
        self._telemetry.pop(device_id, None)
        self._unreadable.discard(device_id)

        registry = dr.async_get(self.hass)
        device = registry.async_get_device(
            identifiers={(self.domain, registry_device_id(self.kind, device_id))}
        )
        if device is not None:
            registry.async_remove_device(device.id)

        entity_id = self._entity_id(device_id)
        if self.hass.states.get(entity_id) is not None:
            self.hass.states.async_remove(entity_id)

        from .mqtt import async_publish

        # Empty retained payload clears the broker so HA restart won't revive it.
        await async_publish(
            self.hass,
            self.kind,
            "status",
            device_id,
            payload=b"",
            qos=1,
            retain=True,
        )
        if self._telemetry_parser is not None:
            await async_publish(
                self.hass,
                self.kind,
                "status",
                device_id,
                TELEMETRY_SEGMENT,
                payload=b"",
                qos=1,
                retain=True,
            )
        self._announce(device_id, None)
        _LOGGER.info(
            "fabric presence: forgot device %s/%s (domain %s)",
            self.kind,
            device_id,
            self.domain,
        )
        return True

    async def async_start(self) -> None:
        """Subscribe to the status wildcard for this kind."""
        if self._unsub is not None:
            return

        from .mqtt import async_ensure_mqtt

        await async_ensure_mqtt(self.hass)

        @callback
        def _on_message(msg: Any) -> None:
            self._handle_message(msg)

        # Telemetry may be binary, so take raw bytes for kinds that report it.
        raw = {"encoding": None} if self._telemetry_parser is not None else {}
        self._unsub = await async_subscribe(
            self.hass,
            self.kind,
            "status",
            "#",
            callback=_on_message,
            qos=1,
            **raw,
        )
        _LOGGER.debug(
            "fabric presence: tracking mc/%s/status/# for domain %s",
            self.kind,
            self.domain,
        )

    def async_stop(self) -> None:
        """Unsubscribe from status topics."""
        if self._unsub is not None:
            self._unsub()
            self._unsub = None

    @callback
    def _handle_message(self, msg: Any) -> None:
        topic = getattr(msg, "topic", "") or ""
        payload = getattr(msg, "payload", None)
        if self._telemetry_parser is not None:
            reporter = device_id_from_telemetry_topic(self.kind, topic)
            if reporter is not None:
                self._handle_telemetry(
                    reporter, payload, bool(getattr(msg, "retain", False))
                )
                return
        device_id = device_id_from_status_topic(self.kind, topic)
        if device_id is None:
            _LOGGER.debug("fabric presence: ignoring topic %s", topic)
            return

        presence = parse_presence_payload(payload)
        if device_id in self._forgotten:
            if presence != PRESENCE_ONLINE:
                # Drop retain-clear / LWT echoes after an operator forget.
                return
            self._forgotten.discard(device_id)

        attributes: dict[str, Any] = {"kind": self.kind, "device_id": device_id}

        if isinstance(payload, bytes):
            try:
                text = payload.decode("utf-8").strip()
            except UnicodeDecodeError:
                text = ""
        else:
            text = str(payload).strip() if payload is not None else ""

        if text.startswith("{"):
            try:
                data = json.loads(text)
            except json.JSONDecodeError:
                data = None
            if isinstance(data, dict):
                for key in ("firmware", "ip", "rssi", "uptime", "free_heap"):
                    if key in data:
                        attributes[key] = data[key]

        self._apply_presence(device_id, presence, attributes)

    @callback
    def _handle_telemetry(
        self, device_id: str, payload: bytes | str | None, retained: bool
    ) -> None:
        """Store a report. Presence decides whether the device exists."""
        if device_id in self._forgotten:
            return
        if not payload:
            # The retained report was cleared.
            self._telemetry.pop(device_id, None)
        else:
            current = self._telemetry.get(device_id)
            if retained and current is not None and current.received_at:
                # A broker replay must not replace a report we saw arrive.
                return
            data = self._telemetry_parser(payload)
            if data is None:
                if device_id not in self._unreadable:
                    self._unreadable.add(device_id)
                    _LOGGER.warning(
                        "fabric telemetry: unreadable report from %s/%s, "
                        "starts with %r",
                        self.kind,
                        device_id,
                        payload[:24],
                    )
                return
            self._unreadable.discard(device_id)
            self._telemetry[device_id] = TelemetryReport(
                data, None if retained else dt_util.utcnow().isoformat()
            )
        # Retained topics replay in any order; wait for presence if it is later.
        if device_id in self._devices:
            self._write_device(self._devices[device_id])

    @callback
    def _apply_presence(
        self,
        device_id: str,
        presence: str,
        attributes: dict[str, Any],
    ) -> None:
        tracked = self._devices.get(device_id)
        if tracked is None:
            tracked = PresenceDevice(device_id=device_id)
            self._devices[device_id] = tracked

        tracked.presence = presence
        tracked.attributes = attributes
        self._write_device(tracked)
        self._announce(device_id, presence)

    @callback
    def _announce(self, device_id: str, presence: str | None) -> None:
        """Tell the owner, then every other app following this kind."""
        if self._on_presence is not None:
            self._on_presence(device_id, presence)
        _tell_listeners(self.hass, self.kind, device_id, presence)

    @callback
    def _write_device(self, tracked: PresenceDevice) -> None:
        """Mirror a tracked device into the device registry and its entity."""
        device_id = tracked.device_id
        report = self._telemetry.get(device_id)
        data = report.data if report else {}
        firmware = data.get("firmware")

        registry = dr.async_get(self.hass)
        registry.async_get_or_create(
            config_entry_id=self.config_entry_id,
            identifiers={(self.domain, registry_device_id(self.kind, device_id))},
            manufacturer=self.manufacturer,
            model=self.model,
            name=f"{self.name_prefix} {device_id}",
            **({"sw_version": firmware} if firmware else {}),
        )

        self.hass.states.async_set(
            self._entity_id(device_id),
            tracked.presence,
            {
                "friendly_name": f"{self.name_prefix} {device_id} presence",
                "device_class": "enum",
                "options": [PRESENCE_ONLINE, PRESENCE_OFFLINE, PRESENCE_UNKNOWN],
                **tracked.attributes,
                **{k: data[k] for k in self._telemetry_attributes if k in data},
            },
        )


async def async_start_presence_tracking(
    hass: HomeAssistant,
    kind: str,
    *,
    config_entry_id: str,
    domain: str,
    manufacturer: str = "Alleycat",
    model: str | None = None,
    name_prefix: str | None = None,
    telemetry_parser: TelemetryParser | None = None,
    telemetry_attributes: tuple[str, ...] = (),
    on_presence: PresenceListener | None = None,
) -> PresenceTracker:
    """Start (or return existing) presence tracking for ``mc/{kind}/status/#``.

    ``telemetry_parser`` turns on ``mc/{kind}/status/{id}/pb`` reports. The
    owning app supplies it because the app, not the fabric, owns its payloads.
    ``on_presence`` is called with each status message, and with None on forget.
    """
    from .const import DOMAIN

    store = hass.data.setdefault(DOMAIN, {})
    by_kind: dict[str, PresenceTracker] = store.setdefault(DATA_PRESENCE, {})

    existing = by_kind.get(kind)
    if existing is not None:
        return existing

    tracker = PresenceTracker(
        hass,
        kind,
        config_entry_id=config_entry_id,
        domain=domain,
        manufacturer=manufacturer,
        model=model,
        name_prefix=name_prefix,
        telemetry_parser=telemetry_parser,
        telemetry_attributes=telemetry_attributes,
        on_presence=on_presence,
    )
    await tracker.async_start()
    by_kind[kind] = tracker
    return tracker


def async_stop_presence_tracking(hass: HomeAssistant, kind: str) -> None:
    """Stop presence tracking for a kind if it was started."""
    from .const import DOMAIN

    store = hass.data.get(DOMAIN) or {}
    by_kind: dict[str, PresenceTracker] = store.get(DATA_PRESENCE) or {}
    tracker = by_kind.pop(kind, None)
    if tracker is not None:
        tracker.async_stop()
        # Nobody tracks the kind now, so followers stop seeing it online.
        for device_id in tracker.devices:
            _tell_listeners(hass, kind, device_id, PRESENCE_UNKNOWN)


def _presence_listeners(hass: HomeAssistant, kind: str) -> set[PresenceListener]:
    from .const import DOMAIN

    store = hass.data.setdefault(DOMAIN, {})
    return store.setdefault(DATA_PRESENCE_LISTENERS, {}).setdefault(kind, set())


@callback
def _tell_listeners(
    hass: HomeAssistant, kind: str, device_id: str, presence: str | None
) -> None:
    # Another app's mistake must not stop the owner or the other followers.
    for listener in list(_presence_listeners(hass, kind)):
        try:
            listener(device_id, presence)
        except Exception:  # noqa: BLE001
            _LOGGER.exception("fabric presence: a %s listener failed", kind)


@callback
def async_listen_presence(
    hass: HomeAssistant, kind: str, listener: PresenceListener
) -> Callable[[], None]:
    """Follow presence of ``kind`` without owning it; returns the unsubscribe.

    ``listener`` gets what ``on_presence`` gets, and ``unknown`` for every device
    when the owner stops tracking. It keeps working when the owner reloads and its
    tracker is replaced. Read the current presence with
    ``get_presence_tracker``.
    """
    listeners = _presence_listeners(hass, kind)
    listeners.add(listener)
    return lambda: listeners.discard(listener)


def get_presence_tracker(hass: HomeAssistant, kind: str) -> PresenceTracker | None:
    """Return the active PresenceTracker for ``kind``, if any."""
    from .const import DOMAIN

    store = hass.data.get(DOMAIN) or {}
    by_kind: dict[str, PresenceTracker] = store.get(DATA_PRESENCE) or {}
    return by_kind.get(kind)
