"""DataPet — lite Home Assistant integration (status, pet lookup, ruleset tools).

Design contracts:
  - Every call to the DataPet server is plain protobuf (D6); the card gets JSON
    over HA's own websocket. Conversions happen here.
  - The player picker reads the MCS roster (protobuf) — operators never type UUIDs.
  - On setup and on Core Configurator updates, the MCS URL + token are pushed to
    DataPet (POST /admin/config), so MCS itself never names DataPet.
  - The card is served from this package; no sidebar panel.
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import voluptuous as vol

from homeassistant.components import websocket_api
from homeassistant.components.frontend import add_extra_js_url
from homeassistant.components.http import StaticPathConfig
from homeassistant.config_entries import ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from custom_components.core_configurator.const import EVENT_UPDATED
from custom_components.core_configurator.helpers import get_url
from custom_components.shared_libraries import mcs_pb2
from custom_components.shared_libraries.http import get_mcs_token
from custom_components.shared_libraries.protobuf import async_request_pb

from .api import DataPetApi, DataPetError, to_dict, uuid_text
from .const import (
    CARD_URL,
    DOMAIN,
    KEY_MCS,
    SCAN_INTERVAL,
    WS_DELETE,
    WS_HEALTH,
    WS_LOOKUP,
    WS_PLAYERS,
    WS_REPORT,
    WS_RULESET_COPY,
    WS_RULESET_RELOAD,
    WS_RULESETS,
    WS_SUMMARY,
)

_LOGGER = logging.getLogger(__name__)
PLATFORMS = [Platform.BINARY_SENSOR, Platform.SENSOR]
CONFIG_SCHEMA = cv.empty_config_schema(DOMAIN)


class DataPetCoordinator(DataUpdateCoordinator[dict[str, Any]]):
    """Polls /health (open) and /admin/summary for the entities."""

    def __init__(self, hass: HomeAssistant, entry: ConfigEntry, api: DataPetApi) -> None:
        super().__init__(hass, _LOGGER, name=DOMAIN, update_interval=SCAN_INTERVAL, config_entry=entry)
        self.api = api

    async def _async_update_data(self) -> dict[str, Any]:
        try:
            health = await self.api.health()
        except DataPetError as err:
            raise UpdateFailed(str(err)) from err
        try:
            summary = to_dict(await self.api.summary())
        except DataPetError:
            summary = None
        return {"health": health_dict(health), "summary": summary}


def health_dict(h) -> dict[str, Any]:
    out = to_dict(h)
    out["active_event_id"] = uuid_text(h.active_event_id) if h.active_event_id else ""
    return out


def creature_dict(c) -> dict[str, Any]:
    out = to_dict(c)
    out["creature"]["player_id"] = uuid_text(c.creature.player_id)
    return out


def _api(hass: HomeAssistant) -> DataPetApi | None:
    return hass.data.get(DOMAIN, {}).get("api")


async def _push_mcs_config(hass: HomeAssistant) -> None:
    api = _api(hass)
    mcs_url, mcs_token = get_url(hass, KEY_MCS), get_mcs_token(hass)
    if api is None or not (mcs_url or mcs_token):
        return
    try:
        await api.push_config(mcs_url, mcs_token)
        _LOGGER.info("DataPet: pushed MCS config (%s)", mcs_url or "token only")
    except DataPetError as err:
        _LOGGER.warning("DataPet: could not push MCS config: %s", err)


async def _register_card(hass: HomeAssistant) -> None:
    """Serve www/ from this package and load the card on every dashboard (once)."""
    store = hass.data.setdefault(DOMAIN, {})
    if store.get("card_registered"):
        return
    await hass.http.async_register_static_paths([
        StaticPathConfig("/data_pet_static", str(Path(__file__).parent / "www"), False)
    ])
    add_extra_js_url(hass, CARD_URL)
    store["card_registered"] = True


async def async_setup(hass: HomeAssistant, config: dict) -> bool:
    _register_ws(hass)
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    store = hass.data.setdefault(DOMAIN, {})
    api = DataPetApi(hass, entry)
    store["api"] = api
    coordinator = DataPetCoordinator(hass, entry, api)
    store["coordinator"] = coordinator
    await coordinator.async_refresh()  # an offline server must not block HA startup

    await _register_card(hass)

    async def _on_cc_update(_event: Event) -> None:
        await _push_mcs_config(hass)
        await coordinator.async_request_refresh()

    entry.async_on_unload(hass.bus.async_listen(EVENT_UPDATED, _on_cc_update))
    hass.async_create_task(_push_mcs_config(hass))
    _register_ws(hass)
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if ok:
        store = hass.data.get(DOMAIN, {})
        store.pop("api", None)
        store.pop("coordinator", None)
    return ok


# ---------------------------------------------------------------------------
# Websocket (card)
# ---------------------------------------------------------------------------


async def _run(hass: HomeAssistant, connection, msg: dict, fn) -> None:
    api = _api(hass)
    if api is None:
        connection.send_error(msg["id"], "not_loaded", "DataPet integration is not set up")
        return
    try:
        connection.send_result(msg["id"], await fn(api))
    except DataPetError as err:
        connection.send_error(msg["id"], err.code, str(err))


@websocket_api.websocket_command({vol.Required("type"): WS_HEALTH})
@websocket_api.async_response
async def ws_health(hass, connection, msg) -> None:
    """Status dot: an unreachable server is a result (online: false), not an error."""
    api = _api(hass)
    if api is None:
        connection.send_error(msg["id"], "not_loaded", "DataPet integration is not set up")
        return
    try:
        health = await api.health()
    except DataPetError as err:
        connection.send_result(msg["id"], {"online": False, "health": None, "detail": str(err)})
        return
    connection.send_result(msg["id"], {"online": True, "health": health_dict(health), "detail": ""})


@websocket_api.websocket_command({vol.Required("type"): WS_SUMMARY})
@websocket_api.async_response
async def ws_summary(hass, connection, msg) -> None:
    async def fn(api: DataPetApi):
        return to_dict(await api.summary())

    await _run(hass, connection, msg, fn)


@websocket_api.websocket_command({vol.Required("type"): WS_LOOKUP, vol.Required("player_id"): cv.string})
@websocket_api.async_response
async def ws_lookup(hass, connection, msg) -> None:
    async def fn(api: DataPetApi):
        found = await api.creature(msg["player_id"])
        return {"has_pet": found is not None, "pet": creature_dict(found) if found else None}

    await _run(hass, connection, msg, fn)


@websocket_api.websocket_command({vol.Required("type"): WS_DELETE, vol.Required("player_id"): cv.string})
@websocket_api.async_response
async def ws_delete(hass, connection, msg) -> None:
    async def fn(api: DataPetApi):
        return {"deleted": await api.delete_creature(msg["player_id"])}

    await _run(hass, connection, msg, fn)


@websocket_api.websocket_command({vol.Required("type"): WS_PLAYERS})
@websocket_api.async_response
async def ws_players(hass, connection, msg) -> None:
    """MCS roster (protobuf) for the player picker."""
    token = get_mcs_token(hass)
    if not token:
        connection.send_error(msg["id"], "mcs_token", "MCS token not set in Core Configurator")
        return
    resp = await async_request_pb(hass, KEY_MCS, "GET", "/players", token=token)
    if not resp.ok:
        code = "mcs_unreachable" if resp.status == 0 else "mcs_error"
        connection.send_error(msg["id"], code, resp.error_detail() or f"MCS returned HTTP {resp.status}")
        return
    try:
        roster = resp.decode(mcs_pb2.Roster)
    except ValueError as err:
        connection.send_error(msg["id"], "bad_response", str(err))
        return
    players = sorted(
        ({"id": p.id, "name": p.name, "pdn_code": p.pdn_code} for p in roster.players if p.active),
        key=lambda p: p["name"].lower(),
    )
    connection.send_result(msg["id"], {"players": players})


@websocket_api.websocket_command({vol.Required("type"): WS_RULESETS})
@websocket_api.async_response
async def ws_rulesets(hass, connection, msg) -> None:
    async def fn(api: DataPetApi):
        return to_dict(await api.rulesets())

    await _run(hass, connection, msg, fn)


@websocket_api.websocket_command({
    vol.Required("type"): WS_RULESET_COPY,
    vol.Required("from_name"): cv.string,
    vol.Required("to_name"): cv.string,
})
@websocket_api.async_response
async def ws_ruleset_copy(hass, connection, msg) -> None:
    async def fn(api: DataPetApi):
        return to_dict(await api.ruleset_copy(msg["from_name"], msg["to_name"].strip()))

    await _run(hass, connection, msg, fn)


@websocket_api.websocket_command({vol.Required("type"): WS_RULESET_RELOAD})
@websocket_api.async_response
async def ws_ruleset_reload(hass, connection, msg) -> None:
    async def fn(api: DataPetApi):
        info = to_dict(await api.ruleset_reload())
        coordinator = hass.data.get(DOMAIN, {}).get("coordinator")
        if coordinator is not None:
            await coordinator.async_request_refresh()
        return info

    await _run(hass, connection, msg, fn)


@websocket_api.websocket_command({
    vol.Required("type"): WS_REPORT,
    vol.Optional("since"): cv.string,  # YYYY-MM-DD (UTC); empty = all time
})
@websocket_api.async_response
async def ws_report(hass, connection, msg) -> None:
    since = (msg.get("since") or "").strip()
    try:
        since_ms = int(datetime.fromisoformat(since).replace(tzinfo=timezone.utc).timestamp() * 1000) if since else 0
    except ValueError:
        connection.send_error(msg["id"], "bad_since", "since must be YYYY-MM-DD")
        return

    async def fn(api: DataPetApi):
        return to_dict(await api.report(since_ms))

    await _run(hass, connection, msg, fn)


@callback
def _register_ws(hass: HomeAssistant) -> None:
    store = hass.data.setdefault(DOMAIN, {})
    if store.get("ws_registered"):
        return
    for handler in (ws_health, ws_summary, ws_lookup, ws_delete, ws_players, ws_rulesets,
                    ws_ruleset_copy, ws_ruleset_reload, ws_report):
        websocket_api.async_register_command(hass, handler)
    store["ws_registered"] = True
