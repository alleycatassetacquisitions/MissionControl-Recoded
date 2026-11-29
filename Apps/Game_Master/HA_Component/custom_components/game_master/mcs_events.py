"""Event create / update / details calls to MCS in protobuf (alleycat.mcs.v1).

Services and the panel speak dicts; this module converts at the edge with
json_format, so dict keys are the proto field names.
"""
from __future__ import annotations

from typing import Any
from urllib.parse import quote, urlencode

from google.protobuf import json_format
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import HomeAssistantError

from custom_components.shared_libraries import mcs_pb2 as pb
from custom_components.shared_libraries.http import get_mcs_token
from custom_components.shared_libraries.protobuf import PbResponse, async_request_pb

from .const import KEY_MCS


def to_dict(message) -> dict[str, Any]:
    return json_format.MessageToDict(
        message, preserving_proto_field_name=True, always_print_fields_with_no_presence=True
    )


def _parse(data: dict[str, Any] | None, message_type):
    msg = message_type()
    if data:
        try:
            json_format.ParseDict(data, msg, ignore_unknown_fields=True)
        except json_format.ParseError as err:
            raise HomeAssistantError(f"Invalid event details: {err}") from err
    return msg


def event_to_dict(event: pb.Event) -> dict[str, Any]:
    out = to_dict(event)
    out["venue_name"] = event.venue_name if event.HasField("venue_name") else None
    out["details"] = to_dict(event.details) if event.HasField("details") else None
    return out


async def _call(hass: HomeAssistant, method: str, path: str, action: str, message=None) -> PbResponse:
    token = get_mcs_token(hass)
    if not token:
        raise HomeAssistantError(f"MCS token not set in Core Configurator — {action} skipped.")
    resp = await async_request_pb(hass, KEY_MCS, method, path, token=token, message=message)
    if resp.status == 0:
        raise HomeAssistantError(f"MCS unreachable during {action}.")
    return resp


def _raise_for(resp: PbResponse, action: str) -> None:
    if not resp.ok:
        raise HomeAssistantError(resp.error_detail() or f"MCS returned HTTP {resp.status} during {action}.")


async def create_event(
    hass: HomeAssistant,
    *,
    name: str,
    venue_name: str = "",
    details: dict[str, Any] | None = None,
    copy_details_from: str = "",
) -> dict[str, Any]:
    msg = pb.EventCreate(name=name)
    if venue_name:
        msg.venue_name = venue_name
    if details:
        msg.details.CopyFrom(_parse(details, pb.EventDetails))
    path = "/events"
    if copy_details_from:
        path += "?" + urlencode({"copy_details_from": copy_details_from})
    resp = await _call(hass, "POST", path, "create_event", msg)
    _raise_for(resp, "create_event")
    try:
        return event_to_dict(resp.decode(pb.Event))
    except ValueError as err:
        raise HomeAssistantError(f"MCS create_event: {err}") from err


async def update_event(
    hass: HomeAssistant,
    event_id: str,
    *,
    fields: dict[str, Any],
) -> dict[str, Any]:
    """fields: any of name, venue_name ("" or None clears), details (EventDetailsPatch dict;
    `schedule` may be a plain list of days)."""
    msg = pb.EventUpdate()
    if fields.get("name") is not None:
        msg.name = fields["name"]
    if "venue_name" in fields:
        msg.venue_name = fields["venue_name"] or ""
    if fields.get("details") is not None:
        patch = dict(fields["details"])
        if isinstance(patch.get("schedule"), list):
            patch["schedule"] = {"days": patch["schedule"]}
        msg.details.CopyFrom(_parse(patch, pb.EventDetailsPatch))
        if "schedule" in patch and not msg.details.HasField("schedule"):
            msg.details.schedule.SetInParent()  # an empty list still means "replace"
    resp = await _call(hass, "PATCH", f"/events/{quote(event_id, safe='')}", "update_event", msg)
    if resp.status == 404:
        raise HomeAssistantError(f"Event {event_id!r} not found.")
    _raise_for(resp, "update_event")
    try:
        return event_to_dict(resp.decode(pb.Event))
    except ValueError as err:
        raise HomeAssistantError(f"MCS update_event: {err}") from err


async def get_event_details(
    hass: HomeAssistant, event_id: str, starts_on: str = ""
) -> dict[str, Any] | None:
    """Stored details for an event, moved to `starts_on` when given. None = no details."""
    path = f"/events/{quote(event_id, safe='')}/details"
    if starts_on:
        path += "?" + urlencode({"starts_on": starts_on})
    resp = await _call(hass, "GET", path, "get_event_details")
    if resp.status == 404:
        return None
    _raise_for(resp, "get_event_details")
    try:
        return to_dict(resp.decode(pb.EventDetails))
    except ValueError as err:
        raise HomeAssistantError(f"MCS get_event_details: {err}") from err
