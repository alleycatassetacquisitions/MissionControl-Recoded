"""Registration integration — Home Assistant face of Master Control Server.

Design contracts:
  P2  Authority: MCS is the single Central adapter. Registration reads from MCS only.
  P5  Propagate truth: on setup AND on core_configurator_updated, push one
      peer snapshot to MCS POST /config (Central URLs + LXC peer URLs). MCS fans
      out to companions; AlleycatTV HA publishes retained Pi config over MQTT.
  P6  No retry loops: if MCS is down during config push, log and continue.
      The coordinator /health poll surfaces unavailability.
  P8  Reusable primitives: all HTTP goes through shared_libraries.http.async_request.

Event ownership: Game Master creates / edits / sets-active events (Phase 1c).
Registration is read-only for the active event — the active event id gates
player registration but operators cannot change it from this panel.

Token storage: MCS API token lives in Core Configurator (extra.token on
master_control_server). Registration never stores credentials in its config entry.
"""
from __future__ import annotations

import json
import logging
from collections.abc import Mapping
from typing import Any
from urllib.parse import urlparse

from homeassistant.components import websocket_api
from homeassistant.config_entries import SOURCE_IMPORT, ConfigEntry
from homeassistant.core import Event, HomeAssistant, ServiceCall, callback
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers.dispatcher import (
    async_dispatcher_connect,
    async_dispatcher_send,
)
from homeassistant.helpers.storage import Store
from homeassistant.helpers.typing import ConfigType

import voluptuous as vol
from homeassistant.helpers import config_validation as cv

from custom_components.core_configurator.helpers import get_extra, get_url
from custom_components.shared_libraries.active_event import (
    async_fetch_active_event,
    async_resolve_active_event_id,
)
from custom_components.shared_libraries.http import async_request, get_mcs_token

from .const import (
    AFFILIATION_CATALOG_KEY,
    DOMAIN,
    KEY_ALLEYCATTV,
    KEY_CENTRAL_PRIMARY,
    KEY_CENTRAL_SECONDARY,
    KEY_GBN,
    KEY_MCS,
    KEY_NET_TIME,
    KEY_PROXMOX,
    PLAYER_NAME_MAX_LEN,
    SESSION_LABEL_MAX,
    SIGNAL_ROSTER_CHANGED,
    SIGNAL_STATIONS_CHANGED,
    STATIONS_KEY,
    WS_ASSIGN_STATION,
    WS_CLEAR_BAND,
    WS_CREATE_AND_WRITE,
    WS_END_SESSION,
    WS_GET_ACTIVE_EVENT,
    WS_GET_AFFILIATION_CATALOG,
    WS_GET_ROSTER,
    WS_GET_TEAMS,
    WS_START_SESSION,
    WS_SUBSCRIBE_ROSTER,
    WS_SUBSCRIBE_STATIONS,
    WS_WRITE_BAND,
)
from .coordinator import McsDataUpdateCoordinator
from .stations import StationError, StationManager, get_station_manager

# Core Configurator keys that belong in the MCS peer snapshot.
_PEER_PUSH_KEYS = frozenset(
    {
        KEY_MCS,
        KEY_CENTRAL_PRIMARY,
        KEY_CENTRAL_SECONDARY,
        KEY_GBN,
        "alleycattv",
        "net_time",
        "proxmox",
    }
)

_LOGGER = logging.getLogger(__name__)

CONFIG_SCHEMA = cv.empty_config_schema(DOMAIN)

PLATFORMS = ["sensor"]

_PLAYER_NAME = vol.All(cv.string, vol.Length(min=1, max=PLAYER_NAME_MAX_LEN))

_PLAYER_WRITE_SCHEMA = vol.Schema(
    {
        vol.Required("name"): _PLAYER_NAME,
        vol.Optional("email", default=""): cv.string,
        vol.Optional("affiliations"): dict,
    }
)

_PLAYER_UPDATE_SCHEMA = vol.Schema(
    {
        vol.Required("player_id"): cv.string,
        vol.Optional("name"): _PLAYER_NAME,
        vol.Optional("email"): vol.Any(cv.string, None),
        vol.Optional("team_id"): vol.Any(cv.string, None),
        vol.Optional("active"): cv.boolean,
        vol.Optional("clear_email", default=False): cv.boolean,
        vol.Optional("clear_team", default=False): cv.boolean,
        vol.Optional("affiliations"): dict,
    }
)

_PLAYER_DELETE_SCHEMA = vol.Schema({vol.Required("player_id"): cv.string})


# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------


async def _response_detail(response) -> str:
    """Extract human-readable detail from MCS/Central error body."""
    try:
        text = (await response.text()).strip()
    except Exception:  # noqa: BLE001
        return ""
    if not text:
        return ""
    try:
        data = json.loads(text)
        if isinstance(data, dict):
            detail = data.get("detail") or data.get("message") or data.get("error")
            if detail:
                return str(detail)
    except Exception:  # noqa: BLE001
        pass
    return text


def _host_clock_url_from_proxmox(proxmox_url: str) -> str:
    """Derive Net Time host clock agent URL from Core Configurator Proxmox URL."""
    raw = (proxmox_url or "").strip()
    if not raw:
        return ""
    parsed = urlparse(raw if "://" in raw else f"https://{raw}")
    host = parsed.hostname
    if not host:
        return ""
    return f"http://{host}:8721"


async def _push_central_config(hass: HomeAssistant) -> None:
    """Push Central URLs + venue peer snapshot to MCS POST /config.

    Pi MQTT broker hints stay on AlleycatTV retained ``mc/tv/cmd/all/config`` —
    not in this peer snapshot.
    """
    token = get_mcs_token(hass)
    if not token:
        _LOGGER.warning(
            "Registration: MCS token not set in Core Configurator — peer config push skipped."
        )
        return

    primary = get_url(hass, KEY_CENTRAL_PRIMARY)
    secondary = get_url(hass, KEY_CENTRAL_SECONDARY)
    mcs_url = get_url(hass, KEY_MCS)
    gbn_url = get_url(hass, KEY_GBN)
    alleycattv_url = get_url(hass, KEY_ALLEYCATTV)
    net_time_url = get_url(hass, KEY_NET_TIME)
    net_time_token = str(get_extra(hass, KEY_NET_TIME, "token", "") or "")
    host_clock_url = _host_clock_url_from_proxmox(get_url(hass, KEY_PROXMOX))

    payload = {
        "central_primary": primary,
        "central_secondary": secondary,
        "mcs_url": mcs_url,
        "gbn_url": gbn_url,
        "alleycattv_url": alleycattv_url,
        "net_time_url": net_time_url,
        "net_time_token": net_time_token,
        "host_clock_url": host_clock_url,
    }

    response = await async_request(
        hass,
        KEY_MCS,
        "POST",
        "/config",
        token=token,
        json=payload,
    )
    if response is None:
        _LOGGER.warning(
            "Registration: MCS is unreachable — peer config push skipped. "
            "Will retry on next HA restart or sync_now call."
        )
    elif response.status >= 400:
        _LOGGER.warning(
            "Registration: MCS /config returned HTTP %d — config not applied.",
            response.status,
        )
    else:
        _LOGGER.info(
            "Registration: peer config pushed — mcs=%r gbn=%r net_time=%r alleycattv=%r",
            mcs_url,
            gbn_url,
            net_time_url,
            alleycattv_url,
        )


def _player_payload(data: Mapping[str, Any]) -> dict[str, Any]:
    """Build MCS player create/update JSON body."""
    payload: dict[str, Any] = {}
    if "name" in data and data.get("name") is not None:
        name = str(data.get("name") or "").strip()
        if name:
            if len(name) > PLAYER_NAME_MAX_LEN:
                raise HomeAssistantError(
                    f"name must be at most {PLAYER_NAME_MAX_LEN} characters"
                )
            payload["name"] = name
    if data.get("clear_email"):
        payload["clear_email"] = True
    elif "email" in data:
        email = data.get("email")
        if email is None:
            payload["clear_email"] = True
        else:
            email_s = str(email).strip()
            if email_s:
                payload["email"] = email_s
            else:
                payload["clear_email"] = True
    if data.get("clear_team"):
        payload["clear_team"] = True
    elif "team_id" in data:
        team_id = data.get("team_id")
        if team_id is None or str(team_id).strip() == "":
            payload["clear_team"] = True
        else:
            payload["team_id"] = str(team_id).strip()
    if "active" in data and data.get("active") is not None:
        payload["active"] = bool(data["active"])
    if "affiliations" in data:
        raw = data.get("affiliations")
        if isinstance(raw, dict):
            cleaned: dict[str, str | None] = {}
            for key, value in raw.items():
                cat = str(key).strip()
                if not cat:
                    continue
                if value is None or value == "":
                    cleaned[cat] = None
                else:
                    cleaned[cat] = str(value).strip()
            payload["affiliations"] = cleaned
    return payload


def _affiliation_catalog(hass: HomeAssistant) -> dict[str, Any]:
    store = hass.data.setdefault(DOMAIN, {})
    return store.setdefault(
        AFFILIATION_CATALOG_KEY,
        {"event_id": None, "categories": []},
    )


async def _refresh_affiliation_catalog(
    hass: HomeAssistant, *, event_id: str | None = None
) -> dict[str, Any]:
    """Delegate to Game Master catalog (owner). Keep a local mirror for legacy WS."""
    try:
        from custom_components.game_master.affiliations import (
            defaults_memory,
            enrich_catalog_with_defaults,
            refresh_catalog as gm_refresh,
        )

        result = await gm_refresh(hass, event_id=event_id)
        enriched = enrich_catalog_with_defaults(result, defaults_memory(hass))
        hass.data.setdefault(DOMAIN, {})[AFFILIATION_CATALOG_KEY] = enriched
        return enriched
    except ImportError:
        _LOGGER.warning(
            "Registration: game_master not available — affiliation catalog empty"
        )
        empty = {"event_id": (event_id or None), "categories": []}
        hass.data.setdefault(DOMAIN, {})[AFFILIATION_CATALOG_KEY] = empty
        return empty


async def _mcs_request(
    hass: HomeAssistant,
    method: str,
    path: str,
    *,
    json_body: dict | None = None,
    action: str,
) -> Any | None:
    """Call MCS; raise HomeAssistantError with Central/MCS detail on failure.

    Returns parsed JSON body (or None for empty success bodies).
    """
    token = get_mcs_token(hass)
    if not token:
        raise HomeAssistantError(
            "MCS token not set in Core Configurator — "
            f"{action} skipped."
        )
    response = await async_request(
        hass, KEY_MCS, method, path, token=token, json=json_body
    )
    if response is None:
        raise HomeAssistantError(f"MCS unreachable during {action}.")
    if response.status >= 400:
        detail = await _response_detail(response)
        raise HomeAssistantError(
            detail or f"MCS returned HTTP {response.status} during {action}."
        )
    if response.status == 204:
        return None
    try:
        text = (await response.text()).strip()
    except Exception:  # noqa: BLE001
        return None
    if not text:
        return None
    try:
        return json.loads(text)
    except Exception:  # noqa: BLE001
        return text


# ---------------------------------------------------------------------------
# HA lifecycle
# ---------------------------------------------------------------------------


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    """Load from YAML ``registration:`` and import the install-only config entry."""
    if DOMAIN in config and not hass.config_entries.async_entries(DOMAIN):
        hass.async_create_task(
            hass.config_entries.flow.async_init(
                DOMAIN, context={"source": SOURCE_IMPORT}, data={}
            )
        )
        _LOGGER.info("Registration: starting config-entry import from YAML")
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    """Set up Registration."""
    coordinator = McsDataUpdateCoordinator(hass)
    hass.data.setdefault(DOMAIN, {})[entry.entry_id] = coordinator

    stations = StationManager(hass)
    await stations.async_load()
    hass.data[DOMAIN][STATIONS_KEY] = stations
    # In the background: the roster must not wait for the MQTT broker.
    entry.async_create_background_task(
        hass, stations.async_start(), "registration stations"
    )

    _register_services(hass, entry)
    _register_ws(hass)

    await _push_central_config(hass)

    @callback
    def _on_cc_updated(event: Event) -> None:
        changed_key = event.data.get("key")
        if changed_key is None or changed_key in _PEER_PUSH_KEYS:
            hass.async_create_task(_push_central_config(hass))
        if changed_key in (KEY_MCS, KEY_CENTRAL_PRIMARY, KEY_CENTRAL_SECONDARY, None):
            hass.async_create_task(coordinator.async_refresh())

    entry.async_on_unload(
        hass.bus.async_listen("core_configurator_updated", _on_cc_updated)
    )

    # Panels follow the roster; the signal outlasts a reload of the coordinator.
    entry.async_on_unload(
        coordinator.async_add_listener(
            lambda: async_dispatcher_send(hass, SIGNAL_ROSTER_CHANGED)
        )
    )

    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    await coordinator.async_refresh()
    return True


def _register_services(hass: HomeAssistant, entry: ConfigEntry) -> None:
    """Register HA services for Registration."""

    async def _handle_sync_now(_service_call: ServiceCall) -> None:
        # Re-push Central URLs then refresh roster + affiliation catalog
        await _push_central_config(hass)
        coordinator: McsDataUpdateCoordinator = hass.data[DOMAIN][entry.entry_id]
        await coordinator.async_refresh()
        await _refresh_affiliation_catalog(hass)

    async def _handle_register_player(service_call: ServiceCall) -> None:
        body = _player_payload(service_call.data)
        if not body.get("name"):
            raise HomeAssistantError("name is required")
        await _mcs_request(
            hass,
            "POST",
            "/players",
            json_body=body,
            action="register_player",
        )
        await hass.data[DOMAIN][entry.entry_id].async_refresh()

    async def _handle_update_player(service_call: ServiceCall) -> None:
        player_id = service_call.data["player_id"]
        body = _player_payload(service_call.data)
        if not body:
            raise HomeAssistantError(
                "Supply name, email, team_id, active, or affiliations"
            )
        await _mcs_request(
            hass,
            "PUT",
            f"/players/{player_id}",
            json_body=body,
            action="update_player",
        )
        await hass.data[DOMAIN][entry.entry_id].async_refresh()

    async def _handle_delete_player(service_call: ServiceCall) -> None:
        """Soft-deactivate player (MCS maps DELETE → PATCH active=false)."""
        player_id = service_call.data["player_id"]
        await _mcs_request(
            hass,
            "DELETE",
            f"/players/{player_id}",
            action="delete_player",
        )
        await hass.data[DOMAIN][entry.entry_id].async_refresh()

    # Affiliation catalog CRUD and event management live on Game Master.

    registrations = (
        ("sync_now", _handle_sync_now, None),
        ("register_player", _handle_register_player, _PLAYER_WRITE_SCHEMA),
        ("update_player", _handle_update_player, _PLAYER_UPDATE_SCHEMA),
        ("delete_player", _handle_delete_player, _PLAYER_DELETE_SCHEMA),
    )
    for name, handler, schema in registrations:
        if not hass.services.has_service(DOMAIN, name):
            hass.services.async_register(DOMAIN, name, handler, schema=schema)


def _coordinator(hass: HomeAssistant) -> McsDataUpdateCoordinator | None:
    domain_data = hass.data.get(DOMAIN) or {}
    for value in domain_data.values():
        if isinstance(value, McsDataUpdateCoordinator):
            return value
    return None


def _roster(hass: HomeAssistant) -> dict[str, Any]:
    """The coordinator-cached roster, as the panel takes it."""
    coordinator = _coordinator(hass)
    data = (coordinator.data if coordinator is not None else None) or {}
    return {
        "players": list(data.get("players") or []),
        "count": int(data.get("count") or 0),
    }


@websocket_api.websocket_command({vol.Required("type"): WS_GET_ROSTER})
@websocket_api.async_response
async def ws_get_roster(hass: HomeAssistant, connection, msg) -> None:
    """Return the coordinator-cached roster for the Registration panel."""
    connection.send_result(msg["id"], _roster(hass))


@websocket_api.websocket_command({vol.Required("type"): WS_SUBSCRIBE_ROSTER})
@callback
def ws_subscribe_roster(hass: HomeAssistant, connection, msg) -> None:
    """Send the roster now and after every refresh from MCS.

    Without it a panel only sees changes made from that panel.
    """

    @callback
    def _push() -> None:
        connection.send_message(websocket_api.event_message(msg["id"], _roster(hass)))

    connection.subscriptions[msg["id"]] = async_dispatcher_connect(
        hass, SIGNAL_ROSTER_CHANGED, _push
    )
    connection.send_result(msg["id"])
    _push()


@websocket_api.websocket_command({vol.Required("type"): WS_GET_ACTIVE_EVENT})
@websocket_api.async_response
async def ws_get_active_event(hass: HomeAssistant, connection, msg) -> None:
    """Return active event from MCS (Central game-state backed).

    Enriches the name from Game Master's event cache when MCS only returns
    the UUID (e.g. after an MCS restart before Central responds).
    """
    empty = {
        "ready": False,
        "active_event_id": None,
        "event": None,
        "source": "mcs_memory",
    }
    data = await async_fetch_active_event(hass)
    if data is None:
        connection.send_result(msg["id"], empty)
        return
    # Enrich from Game Master's event cache (GM owns event names after Phase 1c).
    try:
        from custom_components.game_master.events import (
            cache_event as gm_cache_event,
            enrich_active_from_cache as gm_enrich_active,
        )

        data = gm_enrich_active(hass, data)
        if data.get("event"):
            gm_cache_event(hass, data["event"])
    except ImportError:
        pass
    connection.send_result(msg["id"], data)


@websocket_api.websocket_command({vol.Required("type"): WS_GET_AFFILIATION_CATALOG})
@websocket_api.async_response
async def ws_get_affiliation_catalog(hass: HomeAssistant, connection, msg) -> None:
    """Return event-keyed affiliation catalog (refresh from MCS when needed)."""
    catalog = await _refresh_affiliation_catalog(hass)
    connection.send_result(
        msg["id"],
        {
            "event_id": catalog.get("event_id"),
            "categories": list(catalog.get("categories") or []),
        },
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): WS_GET_TEAMS,
        vol.Optional("event_id"): cv.string,
    }
)
@websocket_api.async_response
async def ws_get_teams(hass: HomeAssistant, connection, msg) -> None:
    """List teams for an event (defaults to active event)."""
    event_id = (msg.get("event_id") or "").strip()
    if not event_id:
        event_id = await async_resolve_active_event_id(hass)
    if not event_id:
        connection.send_result(msg["id"], {"teams": [], "event_id": None})
        return
    token = get_mcs_token(hass)
    if not token:
        connection.send_result(msg["id"], {"teams": [], "event_id": event_id})
        return
    response = await async_request(
        hass, KEY_MCS, "GET", f"/events/{event_id}/teams", token=token
    )
    if response is None or response.status >= 400:
        connection.send_result(msg["id"], {"teams": [], "event_id": event_id})
        return
    try:
        data = await response.json()
    except Exception:  # noqa: BLE001
        connection.send_result(msg["id"], {"teams": [], "event_id": event_id})
        return
    teams = data if isinstance(data, list) else []
    connection.send_result(msg["id"], {"teams": teams, "event_id": event_id})


@websocket_api.websocket_command(
    {
        vol.Required("type"): WS_SUBSCRIBE_STATIONS,
        vol.Optional("session_id"): vol.Any(cv.string, None),
    }
)
@callback
def ws_subscribe_stations(hass: HomeAssistant, connection, msg) -> None:
    """Send stations, sessions and this desk's band now and on every change.

    It follows whichever manager is running, so it outlasts a reload.
    """
    if get_station_manager(hass) is None:
        connection.send_error(msg["id"], "not_ready", "Registration is not loaded")
        return

    @callback
    def _push() -> None:
        manager = get_station_manager(hass)
        state = (
            manager.describe(msg.get("session_id"))
            if manager is not None
            else {"ready": False, "stations": [], "sessions": [], "session": None}
        )
        connection.send_message(websocket_api.event_message(msg["id"], state))

    connection.subscriptions[msg["id"]] = async_dispatcher_connect(
        hass, SIGNAL_STATIONS_CHANGED, _push
    )
    connection.send_result(msg["id"])
    _push()


async def _station_command(hass: HomeAssistant, connection, msg, run) -> None:
    """Run one station command and report what went wrong to the operator."""
    manager = get_station_manager(hass)
    if manager is None:
        connection.send_error(msg["id"], "not_ready", "Registration is not loaded")
        return
    try:
        result = await run(manager)
    except StationError as err:
        connection.send_error(msg["id"], "not_possible", str(err))
    except HomeAssistantError as err:
        connection.send_error(msg["id"], "not_sent", str(err))
    else:
        connection.send_result(msg["id"], result)


@websocket_api.websocket_command(
    {
        vol.Required("type"): WS_START_SESSION,
        vol.Optional("label", default=""): vol.All(
            cv.string, vol.Length(max=SESSION_LABEL_MAX)
        ),
    }
)
@websocket_api.async_response
async def ws_start_session(hass: HomeAssistant, connection, msg) -> None:
    """Start a desk session."""

    async def _run(manager: StationManager) -> dict[str, str]:
        return {"session_id": await manager.async_start_session(msg["label"])}

    await _station_command(hass, connection, msg, _run)


@websocket_api.websocket_command(
    {vol.Required("type"): WS_END_SESSION, vol.Required("session_id"): cv.string}
)
@websocket_api.async_response
async def ws_end_session(hass: HomeAssistant, connection, msg) -> None:
    """End a desk session and free its station."""
    await _station_command(
        hass, connection, msg, lambda m: m.async_end_session(msg["session_id"])
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): WS_ASSIGN_STATION,
        vol.Required("session_id"): cv.string,
        vol.Required("station"): vol.Any(cv.string, None),
        # Take the station from the session that has it.
        vol.Optional("take", default=False): cv.boolean,
    }
)
@websocket_api.async_response
async def ws_assign_station(hass: HomeAssistant, connection, msg) -> None:
    """Give a desk session a station, or none."""
    await _station_command(
        hass,
        connection,
        msg,
        lambda m: m.async_assign(msg["session_id"], msg["station"], take=msg["take"]),
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): WS_WRITE_BAND,
        vol.Required("session_id"): cv.string,
        # The scan the operator was looking at.
        vol.Required("scan_id"): vol.All(int, vol.Range(min=1, max=0xFFFFFFFF)),
        vol.Required("player_code"): cv.string,
    }
)
@websocket_api.async_response
async def ws_write_band(hass: HomeAssistant, connection, msg) -> None:
    """Write a player code on the band. The outcome follows on the subscription."""
    await _station_command(
        hass,
        connection,
        msg,
        lambda m: m.async_write(msg["session_id"], msg["scan_id"], msg["player_code"]),
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): WS_CLEAR_BAND,
        vol.Required("session_id"): cv.string,
        # The scan the operator was looking at.
        vol.Required("scan_id"): vol.All(int, vol.Range(min=1, max=0xFFFFFFFF)),
    }
)
@websocket_api.async_response
async def ws_clear_band(hass: HomeAssistant, connection, msg) -> None:
    """Make the band blank. The outcome follows on the subscription."""
    await _station_command(
        hass,
        connection,
        msg,
        lambda m: m.async_clear(msg["session_id"], msg["scan_id"]),
    )


@websocket_api.websocket_command(
    {
        vol.Required("type"): WS_CREATE_AND_WRITE,
        vol.Required("session_id"): cv.string,
        # The scan the operator was looking at.
        vol.Required("scan_id"): vol.All(int, vol.Range(min=1, max=0xFFFFFFFF)),
        vol.Required("player"): _PLAYER_WRITE_SCHEMA,
        # False: only the PDN, with no band on the reader.
        vol.Optional("write_band", default=True): bool,
    }
)
@websocket_api.async_response
async def ws_create_and_write(hass: HomeAssistant, connection, msg) -> None:
    """Create a player and write them to the desk's PDN, and its band if asked.

    An error means no player was created, unless the server's answer was lost. Once
    one is, the result names the player, and its ``error`` says why the write did not
    start, or is empty.
    """

    def check(manager: StationManager) -> None:
        manager.check_new_player(
            msg["session_id"], msg["scan_id"], write_band=msg["write_band"]
        )

    async def _run(manager: StationManager) -> dict[str, str]:
        check(manager)
        body = _player_payload(msg["player"])
        if not body.get("name"):
            raise HomeAssistantError("name is required")
        player = await _mcs_request(
            hass, "POST", "/players", json_body=body, action="register_player"
        )
        code = str(player.get("pdn_code") or "") if isinstance(player, dict) else ""
        error = ""
        try:
            if not code:
                raise StationError("The server did not return a player code")
            # Again: a write goes to whatever is on the station by now.
            check(manager)
            await manager.async_write(msg["session_id"], msg["scan_id"], code)
        except (StationError, HomeAssistantError) as err:
            error = str(err)
        coordinator = _coordinator(hass)
        if coordinator is not None:
            await coordinator.async_refresh()
        return {"name": body["name"], "pdn_code": code, "error": error}

    await _station_command(hass, connection, msg, _run)


@callback
def _register_ws(hass: HomeAssistant) -> None:
    store = hass.data.setdefault(DOMAIN, {})
    if store.get("ws_registered"):
        return
    websocket_api.async_register_command(hass, ws_get_roster)
    websocket_api.async_register_command(hass, ws_subscribe_roster)
    websocket_api.async_register_command(hass, ws_get_active_event)
    websocket_api.async_register_command(hass, ws_get_teams)
    websocket_api.async_register_command(hass, ws_get_affiliation_catalog)
    websocket_api.async_register_command(hass, ws_subscribe_stations)
    websocket_api.async_register_command(hass, ws_start_session)
    websocket_api.async_register_command(hass, ws_end_session)
    websocket_api.async_register_command(hass, ws_assign_station)
    websocket_api.async_register_command(hass, ws_write_band)
    websocket_api.async_register_command(hass, ws_clear_band)
    websocket_api.async_register_command(hass, ws_create_and_write)
    store["ws_registered"] = True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    unload_ok = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unload_ok:
        hass.data[DOMAIN].pop(entry.entry_id, None)
        stations = hass.data[DOMAIN].pop(STATIONS_KEY, None)
        if stations is not None:
            stations.async_stop()
    return unload_ok
