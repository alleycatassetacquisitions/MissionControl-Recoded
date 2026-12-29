"""The active event, as Game Master holds it and as nodes and bands carry it.

Game Master owns the active event and stores it under these names. It is an
optional integration, so other apps read its id here instead of importing it,
and listen for GAME_MASTER_ACTIVE_CHANGED.

Master Control Server holds the live answer. ``async_resolve_active_event_id``
asks it first and falls back to Game Master's stored id; every lookup of the
active event goes through here.
"""
from __future__ import annotations

import uuid
from typing import Any

from homeassistant.core import HomeAssistant

from custom_components.core_configurator.const import KEY_MASTER_CONTROL_SERVER

from .http import async_request, get_mcs_token

GAME_MASTER_DOMAIN = "game_master"
GAME_MASTER_ACTIVE_EVENT_ID = "active_event_id"
GAME_MASTER_ACTIVE_CHANGED = "game_master_active_event_changed"

# A band holds the first 6 bytes of its event's UUID.
_BAND_TAG_HEX = 12


def active_event_id(hass: HomeAssistant) -> str:
    """The active event's id as Game Master stores it. Empty: no event."""
    return str(
        hass.data.get(GAME_MASTER_DOMAIN, {}).get(GAME_MASTER_ACTIVE_EVENT_ID) or ""
    )


async def async_fetch_active_event(hass: HomeAssistant) -> dict[str, Any] | None:
    """Master Control Server's ``GET /events/active`` body.

    None when there is no MCS token, MCS does not answer, or the body is unreadable.
    """
    token = get_mcs_token(hass)
    if not token:
        return None
    response = await async_request(
        hass, KEY_MASTER_CONTROL_SERVER, "GET", "/events/active", token=token
    )
    if response is None or response.status >= 400:
        return None
    try:
        data = await response.json()
    except Exception:  # noqa: BLE001 - any body can come back
        return None
    return data if isinstance(data, dict) else None


async def async_resolve_active_event_id(hass: HomeAssistant) -> str:
    """The active event's id: Master Control Server's, else Game Master's. Empty: none."""
    data = await async_fetch_active_event(hass) or {}
    return str(data.get("active_event_id") or "") or active_event_id(hass)


def active_event_hex(hass: HomeAssistant) -> str | None:
    """The active event as 32 hex digits, as RdnConfig carries it. None: no event."""
    event_id = active_event_id(hass)
    try:
        return uuid.UUID(event_id).hex if event_id else None
    except ValueError:
        return None


def active_band_tag(hass: HomeAssistant) -> str:
    """The active event as a band holds it, in hex. Empty: no event."""
    return (active_event_hex(hass) or "")[:_BAND_TAG_HEX]
