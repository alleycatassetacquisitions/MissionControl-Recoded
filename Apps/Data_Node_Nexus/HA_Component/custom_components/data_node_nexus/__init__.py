"""Data Node Nexus — FDN paging / LED / haptic and RDN status over the MQTT fabric.

Design contracts:
  - Home Assistant is the only MQTT command publisher (via shared_libraries.mqtt).
  - Fabric owns presence (shared_libraries.fabric); DNN owns page/LED/haptic payloads.
  - RDNs report presence + RdnStatus on ``mc/rdn/status/#`` and take their
    settings from a retained RdnConfig (rdn_config.py). They get no commands here.
  - Roster for page targets comes from Registration (``registration/get_roster``).
  - Panels call HA services/websocket only — no LAN fetch.
"""
from __future__ import annotations

import logging
import uuid

import voluptuous as vol
from homeassistant.components import websocket_api
from homeassistant.config_entries import SOURCE_IMPORT, ConfigEntry
from homeassistant.core import HomeAssistant, ServiceCall, callback
from homeassistant.exceptions import ConfigEntryNotReady, HomeAssistantError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType

from .const import (
    DOMAIN,
    MQTT_KIND,
    MQTT_KIND_RDN,
    RDN_ENTITY_ATTRIBUTES,
    WS_GET_DEVICES,
    WS_SET_RDN_CONFIG,
)
from .payloads import encode_haptic_cmd, encode_led_cmd, encode_page_cmd
from .rdn_config import (
    LABEL_MAX,
    SETTINGS_SCHEMA,
    RdnConfigManager,
    get_rdn_config_manager,
)
from .rdn_status import parse_rdn_status

_LOGGER = logging.getLogger(__name__)

CONFIG_SCHEMA = cv.empty_config_schema(DOMAIN)

from custom_components.shared_libraries.fabric import (
    async_start_presence_tracking,
    async_stop_presence_tracking,
    get_presence_tracker,
)
from custom_components.shared_libraries.mqtt import (
    async_ensure_mqtt,
    async_publish,
    resolve_cmd_segments,
)


_PAGE_SCHEMA = vol.Schema(
    {
        vol.Required("message"): cv.string,
        vol.Optional("duration", default=10): vol.All(
            vol.Coerce(int), vol.Range(min=1, max=60)
        ),
        vol.Optional("scroll", default=False): cv.boolean,
        vol.Optional("device_id"): cv.string,
        vol.Optional("target"): vol.In(["all"]),
        vol.Optional("broadcast_group_id"): cv.string,
        vol.Optional("player_id"): cv.string,
        vol.Optional("role"): cv.string,
        vol.Optional("neocorp"): cv.string,
    }
)

_LED_SCHEMA = vol.Schema(
    {
        vol.Optional("device_id"): cv.string,
        vol.Optional("target"): vol.In(["all"]),
        vol.Optional("state", default=True): cv.boolean,
        vol.Optional("brightness", default=255): vol.All(
            vol.Coerce(int), vol.Range(min=0, max=255)
        ),
        vol.Optional("r", default=255): vol.All(
            vol.Coerce(int), vol.Range(min=0, max=255)
        ),
        vol.Optional("g", default=255): vol.All(
            vol.Coerce(int), vol.Range(min=0, max=255)
        ),
        vol.Optional("b", default=255): vol.All(
            vol.Coerce(int), vol.Range(min=0, max=255)
        ),
        vol.Optional("effect", default="solid"): cv.string,
    }
)

_HAPTIC_SCHEMA = vol.Schema(
    {
        vol.Optional("device_id"): cv.string,
        vol.Optional("target"): vol.In(["all"]),
        vol.Optional("pattern", default="short"): cv.string,
        vol.Optional("intensity", default=255): vol.All(
            vol.Coerce(int), vol.Range(min=0, max=255)
        ),
        vol.Optional("duration_ms", default=100): vol.All(
            vol.Coerce(int), vol.Range(min=1, max=5000)
        ),
        vol.Optional("repeat", default=1): vol.All(
            vol.Coerce(int), vol.Range(min=1, max=20)
        ),
    }
)


async def _publish_cmd(
    hass: HomeAssistant,
    segments: list[str],
    action: str,
    payload: bytes,
) -> None:
    await async_publish(
        hass,
        MQTT_KIND,
        *segments,
        action,
        payload=payload,
        qos=1,
        retain=False,
    )


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Load from YAML ``data_node_nexus:`` and import the install-only config entry."""
    if DOMAIN in config and not hass.config_entries.async_entries(DOMAIN):
        hass.async_create_task(
            hass.config_entries.flow.async_init(
                DOMAIN, context={"source": SOURCE_IMPORT}, data={}
            )
        )
        _LOGGER.info("Data Node Nexus: starting config-entry import from YAML")
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up Data Node Nexus: fabric presence, services, websocket."""
    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = {"entry": entry}

    # Wait for HA MQTT (or retry later). Presence subscribe needs the broker client.
    try:
        await async_ensure_mqtt(hass)
    except HomeAssistantError as err:
        raise ConfigEntryNotReady(str(err)) from err

    rdn_config = RdnConfigManager(hass)
    await rdn_config.async_load()

    try:
        await async_start_presence_tracking(
            hass,
            MQTT_KIND,
            config_entry_id=entry.entry_id,
            domain=DOMAIN,
            name_prefix="FDN",
            model="FDN",
        )
        await async_start_presence_tracking(
            hass,
            MQTT_KIND_RDN,
            config_entry_id=entry.entry_id,
            domain=DOMAIN,
            name_prefix="RDN",
            model="RDN",
            telemetry_parser=parse_rdn_status,
            telemetry_attributes=RDN_ENTITY_ATTRIBUTES,
            on_presence=rdn_config.handle_presence,
        )
    except HomeAssistantError as err:
        raise ConfigEntryNotReady(str(err)) from err

    hass.data[DOMAIN]["rdn_config"] = rdn_config
    rdn_config.async_start()

    _register_services(hass)
    _register_ws(hass)
    return True


def _register_services(hass: HomeAssistant) -> None:
    async def handle_page(call: ServiceCall) -> None:
        data = call.data
        device_id = data.get("device_id") or None
        target = data.get("target") or None
        broadcast_group_id = data.get("broadcast_group_id") or None
        player_id = (data.get("player_id") or "").strip()
        role = (data.get("role") or "").strip()
        neocorp = (data.get("neocorp") or "").strip()
        has_stamps = bool(player_id or role or neocorp)

        try:
            segments = resolve_cmd_segments(
                device_id=device_id,
                target=target,
                broadcast_group_id=broadcast_group_id,
                default_all_for_stamps=has_stamps,
            )
        except ValueError as err:
            _LOGGER.warning("Data Node Nexus page: %s", err)
            return

        payload = encode_page_cmd(
            text=data["message"],
            duration=data.get("duration", 10),
            scroll=bool(data.get("scroll", False)),
            player_id=player_id,
            role=role,
            neocorp=neocorp,
            id=str(uuid.uuid4()),
        )
        await _publish_cmd(hass, segments, "page", payload)

    async def handle_set_led(call: ServiceCall) -> None:
        data = call.data
        try:
            segments = resolve_cmd_segments(
                device_id=data.get("device_id") or None,
                target=data.get("target") or None,
            )
        except ValueError as err:
            _LOGGER.warning("Data Node Nexus set_led: %s", err)
            return
        payload = encode_led_cmd(
            state=bool(data.get("state", True)),
            brightness=data.get("brightness", 255),
            r=data.get("r", 255),
            g=data.get("g", 255),
            b=data.get("b", 255),
            effect=data.get("effect", "solid"),
        )
        await _publish_cmd(hass, segments, "led", payload)

    async def handle_trigger_haptic(call: ServiceCall) -> None:
        data = call.data
        try:
            segments = resolve_cmd_segments(
                device_id=data.get("device_id") or None,
                target=data.get("target") or None,
            )
        except ValueError as err:
            _LOGGER.warning("Data Node Nexus trigger_haptic: %s", err)
            return
        payload = encode_haptic_cmd(
            pattern=data.get("pattern", "short"),
            intensity=data.get("intensity", 255),
            duration_ms=data.get("duration_ms", 100),
            repeat=data.get("repeat", 1),
        )
        await _publish_cmd(hass, segments, "haptic", payload)

    if not hass.services.has_service(DOMAIN, "page"):
        hass.services.async_register(
            DOMAIN, "page", handle_page, schema=_PAGE_SCHEMA
        )
    if not hass.services.has_service(DOMAIN, "set_led"):
        hass.services.async_register(
            DOMAIN, "set_led", handle_set_led, schema=_LED_SCHEMA
        )
    if not hass.services.has_service(DOMAIN, "trigger_haptic"):
        hass.services.async_register(
            DOMAIN,
            "trigger_haptic",
            handle_trigger_haptic,
            schema=_HAPTIC_SCHEMA,
        )


@websocket_api.websocket_command({vol.Required("type"): WS_GET_DEVICES})
@websocket_api.async_response
async def ws_get_devices(hass: HomeAssistant, connection, msg) -> None:
    """Return fabric-tracked devices for the DNN panel.

    RDNs are listed apart from ``devices`` because those are page/LED/haptic
    targets on ``mc/dnn/cmd/…``, which RDNs do not subscribe to.
    """

    def _tracked(kind: str) -> list[dict]:
        tracker = get_presence_tracker(hass, kind)
        return tracker.list_devices() if tracker is not None else []

    result = {"devices": _tracked(MQTT_KIND), "rdns": _tracked(MQTT_KIND_RDN)}
    manager = get_rdn_config_manager(hass)
    if manager is not None:
        for rdn in result["rdns"]:
            rdn["config"] = manager.describe_node(rdn["device_id"])
        result["rdn_config"] = manager.describe_fleet()
    connection.send_result(msg["id"], result)


@websocket_api.websocket_command(
    {
        vol.Required("type"): WS_SET_RDN_CONFIG,
        # Without a device_id the settings apply to every RDN.
        vol.Optional("device_id"): cv.string,
        vol.Optional("label"): vol.All(cv.string, vol.Length(max=LABEL_MAX)),
        vol.Optional("settings", default=dict): SETTINGS_SCHEMA,
    }
)
@websocket_api.require_admin
@websocket_api.async_response
async def ws_set_rdn_config(hass: HomeAssistant, connection, msg) -> None:
    """Change RDN settings and publish them. A null setting is cleared."""
    manager = get_rdn_config_manager(hass)
    if manager is None:
        connection.send_error(msg["id"], "not_ready", "Data Node Nexus is not loaded")
        return
    try:
        await manager.async_update(
            msg.get("device_id"), msg["settings"], label=msg.get("label")
        )
    except ValueError as err:
        connection.send_error(msg["id"], "invalid_config", str(err))
        return
    connection.send_result(msg["id"])


@callback
def _register_ws(hass: HomeAssistant) -> None:
    store = hass.data.setdefault(DOMAIN, {})
    if store.get("ws_registered"):
        return
    websocket_api.async_register_command(hass, ws_get_devices)
    websocket_api.async_register_command(hass, ws_set_rdn_config)
    store["ws_registered"] = True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    async_stop_presence_tracking(hass, MQTT_KIND)
    async_stop_presence_tracking(hass, MQTT_KIND_RDN)
    rdn_config = hass.data.get(DOMAIN, {}).pop("rdn_config", None)
    if rdn_config is not None:
        rdn_config.async_stop()
    hass.data.get(DOMAIN, {}).pop(entry.entry_id, None)
    return True
