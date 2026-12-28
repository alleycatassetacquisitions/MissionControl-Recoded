"""Tests for Game Master event services (Phase 1c — moved from Registration).

create_event / update_event / set_active_event

All HTTP is mocked — no live MCS needed.
"""
from __future__ import annotations

from unittest.mock import AsyncMock, patch

import pytest
from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.game_master.const import DOMAIN

TOKEN = "gm-token"


def _mock_response(json_data=None, status: int = 200, text: str | None = None):
    import json as _json

    resp = AsyncMock()
    resp.status = status
    resp.release = AsyncMock()
    if text is not None:
        resp.text = AsyncMock(return_value=text)
        resp.json = AsyncMock(side_effect=Exception("not json"))
    elif json_data is not None:
        raw = _json.dumps(json_data)
        resp.text = AsyncMock(return_value=raw)
        resp.json = AsyncMock(return_value=json_data)
    else:
        resp.text = AsyncMock(return_value="")
        resp.json = AsyncMock(return_value=None)
    return resp


@pytest.fixture
async def loaded_entry(hass: HomeAssistant):
    entry = MockConfigEntry(
        domain=DOMAIN,
        data={},
        unique_id=DOMAIN,
    )
    entry.add_to_hass(hass)
    with (
        patch(
            "custom_components.game_master.affiliations.async_request",
            new=AsyncMock(return_value=None),
        ),
        patch(
            "custom_components.game_master.events.restore_active_to_mcs",
            new=AsyncMock(),
        ),
    ):
        await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()
    return entry


def _pb_event(**fields):
    from custom_components.shared_libraries import mcs_pb2 as pb
    from custom_components.shared_libraries.protobuf import PROTOBUF, PbResponse

    return PbResponse(201, pb.Event(**fields).SerializeToString(), PROTOBUF)


async def test_create_event_calls_mcs(hass: HomeAssistant, loaded_entry):
    from custom_components.shared_libraries import mcs_pb2 as pb

    with (
        patch("custom_components.game_master.mcs_events.get_mcs_token", return_value=TOKEN),
        patch("custom_components.game_master.get_mcs_token", return_value=TOKEN),
        patch(
            "custom_components.game_master.mcs_events.async_request_pb",
            new=AsyncMock(return_value=_pb_event(
                id="e1", name="Night Run", venue_name="Hall", created_at="2026-01-01T00:00:00Z")),
        ) as mock_pb,
        patch(
            "custom_components.game_master.async_request",
            new=AsyncMock(return_value=_mock_response(None, 204)),
        ) as mock_req,
        patch(
            "custom_components.game_master._push_active_event_to_gbn",
            new=AsyncMock(),
        ),
        patch(
            "custom_components.game_master.affiliations.async_request",
            new=AsyncMock(return_value=_mock_response([], 200)),
        ),
    ):
        await hass.services.async_call(
            DOMAIN,
            "create_event",
            {"name": "Night Run", "venue_name": "Hall", "set_active": True},
            blocking=True,
        )
        await hass.async_block_till_done()

    call = mock_pb.await_args
    assert (call.args[2], call.args[3]) == ("POST", "/events")
    sent = call.kwargs["message"]
    assert isinstance(sent, pb.EventCreate)
    assert sent.name == "Night Run" and sent.venue_name == "Hall" and not sent.HasField("details")
    put_call = next(c for c in mock_req.await_args_list if c.args[2] == "PUT")
    assert put_call.args[3] == "/events/e1/active"
    assert put_call.kwargs.get("json") == {"name": "Night Run", "venue_name": "Hall"}
    # Event should be in Game Master's cache
    from custom_components.game_master.events import event_cache
    cache = event_cache(hass)
    assert cache["e1"]["name"] == "Night Run"
    assert hass.data[DOMAIN]["active_event_id"] == "e1"


async def test_create_event_with_details_and_start_from(hass: HomeAssistant, loaded_entry):
    with (
        patch("custom_components.game_master.mcs_events.get_mcs_token", return_value=TOKEN),
        patch(
            "custom_components.game_master.mcs_events.async_request_pb",
            new=AsyncMock(return_value=_pb_event(id="e2", name="Neo 2027")),
        ) as mock_pb,
    ):
        await hass.services.async_call(
            DOMAIN,
            "create_event",
            {
                "name": "Neo 2027",
                "copy_details_from": "e1",
                "details": {
                    "starts_on": "2027-05-13",
                    "timezone": "America/Los_Angeles",
                    "app_settings": {"some_app.mode": "x"},
                    "schedule": [{"date": "2027-05-13", "opens_at": "10:00", "closes_at": "22:00"}],
                },
            },
            blocking=True,
        )
    call = mock_pb.await_args
    assert call.args[3] == "/events?copy_details_from=e1"
    d = call.kwargs["message"].details
    assert d.starts_on == "2027-05-13" and d.schedule[0].closes_at == "22:00"
    assert dict(d.app_settings) == {"some_app.mode": "x"}


async def test_update_event_details_only(hass: HomeAssistant, loaded_entry):
    with (
        patch("custom_components.game_master.mcs_events.get_mcs_token", return_value=TOKEN),
        patch(
            "custom_components.game_master.mcs_events.async_request_pb",
            new=AsyncMock(return_value=_pb_event(id="e1", name="Neo")),
        ) as mock_pb,
    ):
        await hass.services.async_call(
            DOMAIN,
            "update_event",
            {"event_id": "e1", "details": {"notes": "n", "schedule": [], "app_settings": {"a.b": ""}}},
            blocking=True,
        )
    call = mock_pb.await_args
    assert (call.args[2], call.args[3]) == ("PATCH", "/events/e1")
    msg = call.kwargs["message"]
    assert not msg.HasField("name") and not msg.HasField("venue_name")
    assert msg.details.notes == "n"
    assert msg.details.HasField("schedule") and len(msg.details.schedule.days) == 0
    assert dict(msg.details.app_settings) == {"a.b": ""}


async def test_update_event_mcs_error_is_raised(hass: HomeAssistant, loaded_entry):
    from homeassistant.exceptions import HomeAssistantError
    from custom_components.shared_libraries.protobuf import PbResponse

    with (
        patch("custom_components.game_master.mcs_events.get_mcs_token", return_value=TOKEN),
        patch(
            "custom_components.game_master.mcs_events.async_request_pb",
            new=AsyncMock(return_value=PbResponse(422, b"details: timezone: 'X' is not an IANA timezone")),
        ),
        pytest.raises(HomeAssistantError, match="IANA"),
    ):
        await hass.services.async_call(
            DOMAIN, "update_event", {"event_id": "e1", "details": {"timezone": "X"}}, blocking=True,
        )


async def test_ws_get_event_details_preview(hass: HomeAssistant, loaded_entry, hass_ws_client):
    from custom_components.shared_libraries import mcs_pb2 as pb
    from custom_components.shared_libraries.protobuf import PROTOBUF, PbResponse

    details = pb.EventDetails(starts_on="2027-05-13", day_count=1, timezone="America/Chicago",
                              copied_from_event_id="e1",
                              schedule=[pb.ScheduleDay(date="2027-05-13", opens_at="10:00", closes_at="22:00")])
    responses = [PbResponse(200, details.SerializeToString(), PROTOBUF), PbResponse(404, b"none")]
    with (
        patch("custom_components.game_master.mcs_events.get_mcs_token", return_value=TOKEN),
        patch(
            "custom_components.game_master.mcs_events.async_request_pb",
            new=AsyncMock(side_effect=responses),
        ) as mock_pb,
    ):
        ws = await hass_ws_client(hass)
        await ws.send_json({"id": 1, "type": "game_master/get_event_details",
                            "event_id": "e1", "starts_on": "2027-05-13"})
        first = await ws.receive_json()
        await ws.send_json({"id": 2, "type": "game_master/get_event_details", "event_id": "e9"})
        second = await ws.receive_json()
    assert mock_pb.await_args_list[0].args[3] == "/events/e1/details?starts_on=2027-05-13"
    assert first["success"] and first["result"]["details"]["schedule"][0]["date"] == "2027-05-13"
    assert first["result"]["details"]["timezone"] == "America/Chicago"
    assert second["success"] and second["result"]["details"] is None


async def test_set_active_event_calls_mcs(hass: HomeAssistant, loaded_entry):
    from custom_components.game_master.events import event_cache

    event_cache(hass)["e9"] = {
        "id": "e9",
        "name": "Test Event 2027",
        "venue_name": None,
        "created_at": "",
    }
    with (
        patch("custom_components.game_master.get_mcs_token", return_value=TOKEN),
        patch(
            "custom_components.game_master.async_request",
            new=AsyncMock(return_value=_mock_response(None, 204)),
        ) as mock_req,
        patch(
            # Bound name in __init__.py (imported as _push_active_event_to_gbn)
            "custom_components.game_master._push_active_event_to_gbn",
            new=AsyncMock(),
        ) as mock_gbn,
        patch(
            "custom_components.game_master.affiliations.async_request",
            new=AsyncMock(return_value=_mock_response([], 200)),
        ),
    ):
        await hass.services.async_call(
            DOMAIN,
            "set_active_event",
            {"event_id": "e9"},
            blocking=True,
        )
        await hass.async_block_till_done()

    # MCS set-active PUT
    assert mock_req.await_count >= 1
    mcs_call = mock_req.await_args_list[0]
    assert mcs_call.args[2] == "PUT"
    assert mcs_call.args[3] == "/events/e9/active"
    assert mcs_call.kwargs.get("json") == {"name": "Test Event 2027"}
    # GBN push called
    mock_gbn.assert_awaited_once()
    gbn_args = mock_gbn.await_args
    assert gbn_args.args[1] == "e9"
    assert gbn_args.args[2] == "Test Event 2027"
    # active_event_id persisted
    assert hass.data[DOMAIN]["active_event_id"] == "e9"


async def test_active_event_change_is_announced(hass, hass_storage):
    """Data Node Nexus resends RDN configs on this event."""
    from custom_components.game_master.const import EVENT_ACTIVE_CHANGED
    from custom_components.game_master.events import load_event_store, remember_active

    seen = []
    hass.bus.async_listen(EVENT_ACTIVE_CHANGED, lambda e: seen.append(e.data["event_id"]))
    await load_event_store(hass)
    await remember_active(hass, "evt-1")
    await load_event_store(hass)
    await hass.async_block_till_done()
    assert seen == ["evt-1", "evt-1"]


async def test_scoring_switch_is_announced_only_when_mcs_accepts(hass, loaded_entry, hass_ws_client):
    from pytest_homeassistant_custom_component.common import async_capture_events

    from custom_components.game_master.const import EVENT_SCORING_CHANGED

    fired = async_capture_events(hass, EVENT_SCORING_CHANGED)
    replies = [_mock_response({"enabled": True}), _mock_response({"detail": "no"}, status=500), None]
    with (
        patch("custom_components.game_master.get_mcs_token", return_value=TOKEN),
        patch("custom_components.game_master.async_request", new=AsyncMock(side_effect=replies)),
    ):
        ws = await hass_ws_client(hass)
        for n in range(len(replies)):
            await ws.send_json(
                {"id": n + 1, "type": "game_master/set_scoring", "enabled": True, "event_id": "e1"}
            )
            assert (await ws.receive_json())["success"] is (n == 0)
    await hass.async_block_till_done()
    assert [e.data for e in fired] == [{"enabled": True, "event_id": "e1"}]
