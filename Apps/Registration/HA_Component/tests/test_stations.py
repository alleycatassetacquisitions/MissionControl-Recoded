"""Registration stations: desk sessions, band scans and band writes over MQTT."""
from __future__ import annotations

import asyncio
import json
from datetime import timedelta
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from aiohttp import ClientError
from homeassistant.exceptions import HomeAssistantError
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import (
    MockConfigEntry,
    async_fire_time_changed,
)

from custom_components.registration.const import (
    DOMAIN,
    SESSION_STORE,
    WRITE_TIMEOUT_S,
)
from custom_components.registration.stations import StationError, StationManager
from custom_components.shared_libraries.active_event import GAME_MASTER_ACTIVE_CHANGED
from custom_components.shared_libraries.fabric import parse_presence_payload

EVENT = "0123abcd-4567-89ab-cdef-0123456789ab"
TAG = bytes.fromhex("0123abcd4567")
UID = bytes.fromhex("04a1b2c3")
MAC = bytes.fromhex("a0b1c2d3e4f5")
NO_PLAYER, HAS_PLAYER = 1, 2
# Not text and not valid protobuf: decoding it on the way would show.
PLAYER = b"\x0a\x04\xff\x00\r\n0042\x80"


def _field(number: int, value: int | bytes) -> bytes:
    """One protobuf field, encoded here so the codec is not testing itself."""

    def varint(n: int) -> bytes:
        out = b""
        while n > 0x7F:
            out += bytes([n & 0x7F | 0x80])
            n >>= 7
        return out + bytes([n])

    if isinstance(value, bytes):
        return varint(number << 3 | 2) + varint(len(value)) + value
    return varint(number << 3) + varint(value)


def band(
    scan_id, uid=UID, code=b"", tag=b"", unreadable=0, pdn=0, pdn_code=b"", mac=MAC
) -> bytes:
    fields = (
        (1, scan_id),
        (2, uid),
        (3, code),
        (4, tag),
        (5, pdn),
        (6, mac if pdn else b""),
        (7, pdn_code),
        (8, unreadable),
    )
    return b"".join(_field(n, v) for n, v in fields if v)


def outcome(scan_id, code, value) -> bytes:
    return _field(1, scan_id) + _field(2, value) + _field(3, UID) + _field(4, code)


class Desk:
    """A StationManager with a fake broker, and fake Data Node Nexus presence."""

    def __init__(self, hass) -> None:
        self.manager = StationManager(hass)
        self.handlers = {}
        # What Data Node Nexus's LDN tracker holds, and who follows it.
        self.devices = {}
        self.presence_listeners = []
        self.publish = AsyncMock()
        self.request = AsyncMock()
        self.server(200, PLAYER)

    def server(self, status, body):
        """What Master Control Server answers; a status of None is no answer."""
        response = MagicMock(status=status)
        response.read = AsyncMock(return_value=body)
        response.json = AsyncMock(side_effect=lambda: json.loads(body))
        self.request.return_value = response if status else None

    async def subscribe(self, _hass, kind, *segments, callback, qos, encoding):
        # HA would drop binary payloads if it tried to decode them as UTF-8.
        assert (kind, qos, encoding) == ("ldn", 1, None)
        self.handlers[segments[-1]] = callback
        return MagicMock()

    def tracker(self, _hass, kind):
        assert kind == "ldn"
        return SimpleNamespace(devices=dict(self.devices))

    def listen_presence(self, _hass, kind, listener):
        assert kind == "ldn"
        self.presence_listeners.append(listener)
        return lambda: self.presence_listeners.remove(listener)

    def announce(self, node, presence):
        for listener in list(self.presence_listeners):
            listener(node, presence)

    def forget(self, node):
        """Data Node Nexus removes the station from the fabric."""
        self.devices.pop(node, None)
        self.announce(node, None)

    def feed(self, suffix, payload):
        if suffix.startswith("status/"):
            # As the fabric tracker reports it: an empty payload is offline.
            node = suffix.split("/")[1]
            presence = parse_presence_payload(payload)
            self.devices[node] = SimpleNamespace(presence=presence)
            self.announce(node, presence)
            return
        self.handlers[suffix.split("/")[-1]](
            SimpleNamespace(topic=f"mc/ldn/{suffix}", payload=payload, retain=False)
        )

    def online(self, *nodes):
        for node in nodes:
            self.feed(f"status/{node}", b"online")

    def scan(self, node, payload):
        self.feed(f"registration/{node}/scan", payload)

    def result(self, node, payload):
        self.feed(f"registration/{node}/result", payload)

    async def session(self, node=None) -> str:
        session_id = await self.manager.async_start_session()
        if node:
            await self.manager.async_assign(session_id, node)
        return session_id

    def view(self, session_id):
        return self.manager.describe(session_id)["session"]


@pytest.fixture
async def desk(hass, hass_storage):
    hass.data["game_master"] = {"active_event_id": EVENT}
    desk = Desk(hass)
    base = "custom_components.registration.stations."
    with (
        patch(base + "async_ensure_mqtt", new=AsyncMock()),
        patch(base + "async_subscribe", new=desk.subscribe),
        patch(base + "async_publish", new=desk.publish),
        patch(base + "async_request", new=desk.request),
        patch(base + "get_mcs_token", return_value="token"),
        patch(base + "get_presence_tracker", new=desk.tracker),
        patch(base + "async_listen_presence", new=desk.listen_presence),
    ):
        await desk.manager.async_load()
        await desk.manager.async_start()
        yield desk
        desk.manager.async_stop()


async def test_scan_reaches_only_the_desk_with_that_station(desk):
    desk.online("08", "09")
    one, two = await desk.session("08"), await desk.session("09")
    desk.scan("08", band(65537, code=b"0042", tag=TAG))
    assert desk.view(one)["scan"] == {
        "scan_id": 65537,
        "band_id": "04A1B2C3",
        "player_code": "0042",
        "current_event": True,
        "unreadable": False,
        "pdn_state": "absent",
        "pdn_mac": "",
        "pdn_code": "",
    }
    assert desk.view(two)["scan"] is None
    assert "scan" not in str(desk.manager.describe(two)["sessions"])


async def test_band_of_another_event_blank_and_unreadable(desk):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(1, code=b"0042", tag=b"\x01" * 6))
    assert desk.view(session)["scan"]["current_event"] is False
    desk.scan("08", band(2))
    assert desk.view(session)["scan"]["player_code"] == ""
    desk.scan("08", band(3, unreadable=1))
    assert desk.view(session)["scan"]["unreadable"] is True
    desk.scan("08", b"\xff\xff")  # not a scan: the last one stands
    assert desk.view(session)["scan"]["scan_id"] == 3


async def test_band_already_there_shows_as_soon_as_the_station_is_assigned(desk):
    desk.online("08")
    desk.scan("08", band(5))
    assert desk.view(await desk.session("08"))["scan"]["scan_id"] == 5


async def test_write_goes_to_the_station_and_reports_done(desk):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(65537))
    await desk.manager.async_write(session, 65537, "0042")
    call = desk.publish.await_args
    assert call.args[1:] == ("ldn", "cmd", "device", "08", "registration")
    # scan_id and code; write_pdn is false, so it is not on the wire.
    assert call.kwargs == {
        "payload": bytes.fromhex("0881800412" "04") + b"0042",
        "qos": 1,
        "retain": False,
    }
    desk.request.assert_not_awaited()
    assert desk.view(session)["write"]["state"] == "pending"
    with pytest.raises(StationError):
        await desk.manager.async_write(session, 65537, "0043")

    desk.result("08", outcome(65537, b"0042", 1))
    view = desk.view(session)
    assert view["write"]["state"] == "done"
    assert (view["scan"]["player_code"], view["scan"]["current_event"]) == (
        "0042",
        True,
    )
    # The result stays while the band is lifted and goes with the next band.
    desk.scan("08", band(65538, uid=b""))
    assert desk.view(session)["write"]["state"] == "done"
    desk.scan("08", band(65539))
    assert desk.view(session)["write"] is None


@pytest.mark.parametrize(
    ("value", "state"),
    [
        (2, "band_removed"),
        (3, "band_write_failed"),
        (6, "no_event"),
        (7, "bad_request"),
        (42, "42"),
    ],
)
async def test_failed_write_leaves_the_band_as_it_was(desk, value, state):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9, code=b"0001", tag=TAG))
    await desk.manager.async_write(session, 9, "0042")
    desk.result("08", outcome(9, b"0042", value))
    assert desk.view(session)["write"]["state"] == state
    assert desk.view(session)["scan"]["player_code"] == "0001"


async def test_pdn_without_a_player_is_written_too(desk):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9, pdn=NO_PLAYER))
    scan = desk.view(session)["scan"]
    assert (scan["pdn_state"], scan["pdn_mac"], scan["pdn_code"]) == (
        "no_player",
        "A0B1C2D3E4F5",
        "",
    )
    await desk.manager.async_write(session, 9, "0042")
    assert desk.publish.await_args.kwargs["payload"] == (
        bytes.fromhex("0809" "1204")
        + b"0042"
        + bytes.fromhex("1801" "22")
        + bytes([len(PLAYER)])
        + PLAYER
    )
    assert desk.request.await_args.args[1:] == (
        "master_control_server",
        "GET",
        "/device/players/by-pin/0042",
    )
    assert desk.request.await_args.kwargs["token"] == "token"
    assert desk.request.await_args.kwargs["headers"] == {
        "Accept": "application/protobuf"
    }
    assert desk.view(session)["write"] == {
        "scan_id": 9,
        "player_code": "0042",
        "write_band": True,
        "write_pdn": True,
        "auto": False,
        "clear": False,
        "state": "pending",
        "error": "",
    }


async def test_pdn_with_another_player_is_refused(desk):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9, pdn=HAS_PLAYER, pdn_code=b"0041"))
    with pytest.raises(StationError, match="PDN already registered"):
        await desk.manager.async_write(session, 9, "0042")
    desk.publish.assert_not_awaited()
    assert desk.view(session)["write"] is None


async def test_pdn_that_already_has_the_code_gets_a_band_only_write(desk):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9, pdn=HAS_PLAYER, pdn_code=b"0042"))
    await desk.manager.async_write(session, 9, "0042")
    assert desk.publish.await_args.kwargs["payload"] == (
        bytes.fromhex("0809" "1204") + b"0042"
    )
    assert desk.view(session)["write"]["write_pdn"] is False
    desk.request.assert_not_awaited()


@pytest.mark.parametrize(
    ("value", "state"), [(4, "pdn_removed"), (5, "pdn_write_failed")]
)
async def test_failed_pdn_write_still_wrote_the_band(desk, value, state):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9, code=b"0001", tag=b"\x01" * 6, pdn=NO_PLAYER))
    await desk.manager.async_write(session, 9, "0042")
    desk.result("08", outcome(9, b"0042", value))
    view = desk.view(session)
    assert view["write"]["state"] == state
    assert (view["scan"]["player_code"], view["scan"]["current_event"]) == (
        "0042",
        True,
    )


async def test_pdn_change_during_a_write_updates_the_view_and_keeps_it(desk):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9, pdn=NO_PLAYER))
    await desk.manager.async_write(session, 9, "0042")
    desk.scan("08", band(9))
    view = desk.view(session)
    assert view["scan"]["pdn_state"] == "absent"
    assert (view["write"]["state"], view["write"]["write_pdn"]) == ("pending", True)
    # The outcome also stays when the PDN's new state follows it.
    desk.result("08", outcome(9, b"0042", 1))
    desk.scan("08", band(9, code=b"0042", tag=TAG, pdn=HAS_PLAYER, pdn_code=b"0042"))
    view = desk.view(session)
    assert view["scan"]["pdn_code"] == "0042"
    assert view["write"]["state"] == "done"


async def test_pdn_without_a_band_can_be_written(desk):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9, uid=b""))
    with pytest.raises(StationError, match="no band"):
        await desk.manager.async_write(session, 9, "0042")
    desk.scan("08", band(9, uid=b"", pdn=NO_PLAYER))
    await desk.manager.async_write(session, 9, "0042")
    assert desk.publish.await_args.kwargs["payload"].endswith(PLAYER)
    write = desk.view(session)["write"]
    assert (write["write_band"], write["write_pdn"]) == (False, True)
    desk.result("08", outcome(9, b"0042", 1))
    view = desk.view(session)
    assert view["write"]["state"] == "done"
    assert view["scan"]["player_code"] == ""  # there is no band to hold it
    # The outcome stays with its PDN and goes with the next one.
    desk.scan("08", band(9, uid=b"", pdn=HAS_PLAYER, pdn_code=b"0042"))
    desk.scan("08", band(9, uid=b""))
    assert desk.view(session)["write"]["state"] == "done"
    desk.scan("08", band(9, uid=b"", pdn=NO_PLAYER, mac=b"\x01" * 6))
    assert desk.view(session)["write"] is None


REGISTERED = {"code": b"0042", "tag": TAG}


async def test_clearing_makes_the_band_blank(hass, desk):
    hass.data["game_master"] = {}  # it needs no event
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9, **REGISTERED))
    await desk.manager.async_clear(session, 9)
    assert desk.publish.await_args.args[1:] == (
        "ldn", "cmd", "device", "08", "registration",
    )
    # scan_id and clear_band, and no code.
    assert desk.publish.await_args.kwargs["payload"] == bytes.fromhex("0809" "2801")
    desk.request.assert_not_awaited()
    write = desk.view(session)["write"]
    assert (write["clear"], write["state"]) == (True, "pending")
    with pytest.raises(StationError, match="Still writing"):
        await desk.manager.async_clear(session, 9)
    desk.result("08", outcome(9, b"0042", 1))  # an answer to an older write
    assert desk.view(session)["write"]["state"] == "pending"

    desk.result("08", outcome(9, b"", 1))
    view = desk.view(session)
    assert view["write"]["state"] == "done"
    assert (view["scan"]["player_code"], view["scan"]["current_event"]) == ("", False)
    with pytest.raises(StationError, match="already blank"):
        await desk.manager.async_clear(session, 9)


@pytest.mark.parametrize(
    ("value", "state"), [(2, "band_removed"), (3, "band_write_failed"), (7, "bad_request")]
)
async def test_band_that_was_not_cleared_keeps_its_code(desk, value, state):
    """bad_request is what firmware that cannot clear answers."""
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9, **REGISTERED))
    await desk.manager.async_clear(session, 9)
    desk.result("08", outcome(9, b"", value))
    view = desk.view(session)
    assert view["write"]["state"] == state
    assert view["scan"]["player_code"] == "0042"


@pytest.mark.parametrize(
    ("scan", "message"),
    [
        (band(10, **REGISTERED), "changed"),
        (band(9), "already blank"),
        (band(9, unreadable=1), "cannot be read"),
        (band(9, uid=b""), "no band"),
        (band(9, uid=b"", pdn=NO_PLAYER), "no band"),
        (band(9, pdn=HAS_PLAYER, pdn_code=b"0042", **REGISTERED), "Unplug the PDN"),
    ],
)
async def test_only_a_band_with_a_code_and_no_pdn_can_be_cleared(
    desk, ws, scan, message
):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", scan)
    answer = await ws.call("clear_band", session_id=session, scan_id=9)
    assert message in answer["error"]["message"]
    desk.publish.assert_not_awaited()


async def test_cleared_band_does_not_register_the_next_pdn(hass, desk, ws):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9, **REGISTERED))
    assert (await ws.call("clear_band", session_id=session, scan_id=9))["success"]
    desk.result("08", outcome(9, b"", 1))
    desk.publish.reset_mock()
    desk.scan("08", band(9, pdn=NO_PLAYER))
    await hass.async_block_till_done()
    desk.publish.assert_not_awaited()


async def test_registered_band_gives_the_pdn_its_player(hass, desk):
    """PDN first, then the band. No operator and no desk session."""
    desk.online("08")
    desk.scan("08", band(9, uid=b"", pdn=NO_PLAYER))
    await hass.async_block_till_done()
    desk.publish.assert_not_awaited()
    desk.scan("08", band(10, pdn=NO_PLAYER, **REGISTERED))
    await hass.async_block_till_done()
    desk.publish.assert_awaited_once()
    assert desk.publish.await_args.args[1:] == (
        "ldn", "cmd", "device", "08", "registration",
    )
    payload = desk.publish.await_args.kwargs["payload"]
    assert payload.startswith(bytes.fromhex("080a" "1204") + b"0042")
    assert payload.endswith(PLAYER)
    # A desk that has the station sees it.
    session = await desk.session("08")
    assert desk.view(session)["write"]["auto"] is True
    desk.result("08", outcome(10, b"0042", 1))
    assert desk.view(session)["write"]["state"] == "done"


async def test_setting_the_event_gives_a_waiting_pdn_its_player(hass, desk):
    """The band and PDN were already there when Game Master set the event."""
    desk.online("08")
    hass.data["game_master"] = {}
    desk.scan("08", band(9, pdn=NO_PLAYER, **REGISTERED))
    await hass.async_block_till_done()
    desk.publish.assert_not_awaited()
    hass.data["game_master"] = {"active_event_id": EVENT}
    hass.bus.async_fire(GAME_MASTER_ACTIVE_CHANGED)
    await hass.async_block_till_done()
    desk.publish.assert_awaited_once()


async def test_band_first_then_pdn_also_works(hass, desk):
    desk.scan("08", band(9, **REGISTERED))
    desk.scan("08", band(9, pdn=NO_PLAYER, **REGISTERED))
    await hass.async_block_till_done()
    desk.publish.assert_not_awaited()
    desk.online("08")  # its presence came after its scan
    await hass.async_block_till_done()
    desk.publish.assert_awaited_once()


@pytest.mark.parametrize(
    "scan",
    [
        {"code": b"0042", "tag": b"\x01" * 6},  # another event
        {},  # blank
        {"unreadable": 1, **REGISTERED},
        {"code": b"00x2", "tag": TAG},
        {"uid": b"", **REGISTERED},
    ],
)
async def test_other_bands_wait_for_an_operator(hass, desk, scan):
    desk.online("08")
    desk.scan("08", band(9, pdn=NO_PLAYER, **scan))
    await hass.async_block_till_done()
    desk.request.assert_not_awaited()
    desk.publish.assert_not_awaited()


async def test_no_active_event_or_a_pdn_with_a_player_starts_nothing(hass, desk):
    desk.online("08")
    desk.scan("08", band(9, pdn=HAS_PLAYER, pdn_code=b"0041", **REGISTERED))
    hass.data["game_master"] = {}
    desk.scan("08", band(9, pdn=NO_PLAYER, **REGISTERED))
    desk.scan("08", band(10, pdn=NO_PLAYER, code=b"0042"))
    await hass.async_block_till_done()
    desk.publish.assert_not_awaited()


async def test_failure_is_shown_and_retried_only_by_plugging_in_again(hass, desk):
    desk.online("08")
    session = await desk.session("08")
    desk.server(404, b'{"detail": "No player has the code 0042."}')
    for _ in range(2):  # the station repeats a scan when it reconnects
        desk.scan("08", band(9, pdn=NO_PLAYER, **REGISTERED))
        await hass.async_block_till_done()
    desk.request.assert_awaited_once()
    write = desk.view(session)["write"]
    assert write["state"] == "not_sent"
    assert "No player has the code 0042." in write["error"]
    desk.server(200, PLAYER)
    desk.scan("08", band(9, **REGISTERED))
    desk.scan("08", band(9, pdn=NO_PLAYER, **REGISTERED))
    await hass.async_block_till_done()
    desk.publish.assert_awaited_once()


async def test_station_failure_is_not_repeated(hass, desk):
    desk.online("08")
    desk.scan("08", band(9, pdn=NO_PLAYER, **REGISTERED))
    await hass.async_block_till_done()
    desk.result("08", outcome(9, b"0042", 5))
    desk.scan("08", band(9, pdn=NO_PLAYER, **REGISTERED))
    await hass.async_block_till_done()
    desk.publish.assert_awaited_once()


async def test_band_swapped_while_the_player_loads_gets_its_own(hass, desk):
    desk.online("08")
    session = await desk.session("08")
    response = desk.request.return_value

    async def request(*args, **_kwargs):
        if args[3].endswith("0042"):
            desk.scan("08", band(10, pdn=NO_PLAYER, code=b"0043", tag=TAG))
        return response

    desk.request.side_effect = request
    # After the setup above: Home Assistant may start the write inside this call.
    desk.scan("08", band(9, pdn=NO_PLAYER, **REGISTERED))
    await hass.async_block_till_done()
    desk.publish.assert_awaited_once()
    assert b"0043" in desk.publish.await_args.kwargs["payload"]
    write = desk.view(session)["write"]
    assert (write["player_code"], write["state"]) == ("0043", "pending")


async def test_result_for_something_else_is_ignored(desk):
    desk.online("08", "09")
    session = await desk.session("08")
    desk.scan("08", band(9))
    await desk.manager.async_write(session, 9, "0042")
    desk.result("08", outcome(8, b"0042", 1))
    desk.result("08", outcome(9, b"0041", 1))
    desk.result("09", outcome(9, b"0042", 1))
    desk.result("08", b"\xff")
    assert desk.view(session)["write"]["state"] == "pending"


async def test_no_answer_times_out_and_a_late_one_still_counts(hass, desk):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9))
    await desk.manager.async_write(session, 9, "0042")
    async_fire_time_changed(
        hass, dt_util.utcnow() + timedelta(seconds=WRITE_TIMEOUT_S + 1)
    )
    await hass.async_block_till_done()
    assert desk.view(session)["write"]["state"] == "no_answer"
    desk.result("08", outcome(9, b"0042", 1))
    assert desk.view(session)["write"]["state"] == "done"


async def test_late_answer_is_not_taken_for_a_retry_still_loading(hass, desk):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9, pdn=NO_PLAYER))
    await desk.manager.async_write(session, 9, "0042")
    async_fire_time_changed(
        hass, dt_util.utcnow() + timedelta(seconds=WRITE_TIMEOUT_S + 1)
    )
    await hass.async_block_till_done()
    assert desk.view(session)["write"]["state"] == "no_answer"

    # The retry waits for the player while the first write's answer comes in.
    loading = asyncio.Event()
    read = desk.request.return_value.read

    async def slow_read():
        await loading.wait()
        return await read()

    desk.request.return_value.read = slow_read
    retry = hass.async_create_task(desk.manager.async_write(session, 9, "0042"))
    await asyncio.sleep(0)
    desk.result("08", outcome(9, b"0042", 1))
    assert desk.view(session)["write"]["state"] == "pending"
    loading.set()
    await retry
    desk.result("08", outcome(9, b"0042", 5))
    assert desk.view(session)["write"]["state"] == "pdn_write_failed"


@pytest.mark.parametrize(
    ("status", "body", "message"),
    [
        (404, b'{"detail": "No player has the code 0042."}', "No player has the code"),
        (502, b"<html>", "HTTP 502"),
        (200, b"", "empty player"),
        (200, b"x" * 1025, "too big"),
        (None, b"", "did not answer"),
    ],
)
async def test_without_the_player_nothing_is_written(desk, status, body, message):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9, pdn=NO_PLAYER))
    desk.server(status, body)
    with pytest.raises(StationError, match=message):
        await desk.manager.async_write(session, 9, "0042")
    desk.publish.assert_not_awaited()
    assert desk.view(session)["write"] is None
    # The station is free again, and the largest player still fits.
    desk.server(200, b"x" * 1024)
    await desk.manager.async_write(session, 9, "0042")
    assert desk.publish.await_args.kwargs["payload"].endswith(b"x" * 1024)


async def test_connection_lost_while_the_player_loads(desk):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9, pdn=NO_PLAYER))
    desk.request.return_value.read.side_effect = ClientError
    with pytest.raises(StationError, match="did not load"):
        await desk.manager.async_write(session, 9, "0042")
    desk.publish.assert_not_awaited()
    assert desk.view(session)["write"] is None


@pytest.mark.parametrize(
    ("change", "message"),
    [
        (lambda d: d.scan("08", band(10, pdn=NO_PLAYER)), "band on the reader changed"),
        (lambda d: d.scan("08", band(9)), "PDN changed"),
        (
            lambda d: d.scan("08", band(9, pdn=HAS_PLAYER, pdn_code=b"0041")),
            "PDN already registered",
        ),
        (lambda d: d.feed("status/08", b"offline"), "not online"),
        (lambda d: d.manager.async_stop(), "unavailable"),
    ],
)
async def test_change_while_the_player_loads_stops_the_write(desk, change, message):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9, pdn=NO_PLAYER))
    response = desk.request.return_value

    async def request(*_args, **_kwargs):
        # A second press waits for this one.
        assert desk.view(session)["write"]["state"] == "pending"
        with pytest.raises(StationError, match="Still writing"):
            await desk.manager.async_write(session, 9, "0042")
        change(desk)
        return response

    desk.request.side_effect = request
    with pytest.raises(StationError, match=message):
        await desk.manager.async_write(session, 9, "0042")
    desk.publish.assert_not_awaited()
    assert desk.view(session)["write"] is None


async def test_writes_that_cannot_work_are_refused(desk):
    session = await desk.session()

    async def refused(scan_id=9, code="0042"):
        with pytest.raises(StationError):
            await desk.manager.async_write(session, scan_id, code)

    await refused()  # no station
    desk.online("08")
    await desk.manager.async_assign(session, "08")
    await refused()  # nothing scanned
    desk.scan("08", band(8, uid=b""))
    await refused(scan_id=8)  # no band
    desk.scan("08", band(9))
    await refused(scan_id=8)  # not the band the operator saw
    for code in ("42", "00420", "abcd", ""):
        await refused(code=code)
    desk.scan("08", band(10, unreadable=1))
    await refused(scan_id=10)
    desk.scan("08", band(9))
    desk.feed("status/08", b"offline")
    await refused()
    desk.online("08")
    await desk.manager.async_end_session(session)
    await refused()  # ended session
    desk.publish.assert_not_awaited()


async def test_broker_failure_is_not_left_pending(desk):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9))
    desk.publish.side_effect = HomeAssistantError("broker away")
    with pytest.raises(HomeAssistantError):
        await desk.manager.async_write(session, 9, "0042")
    assert desk.view(session)["write"] is None


async def test_a_station_has_one_session_and_can_be_taken(desk):
    desk.online("08", "09")
    one, two = await desk.session("08"), await desk.session()
    with pytest.raises(StationError, match="in use by Desk 1"):
        await desk.manager.async_assign(two, "08")
    await desk.manager.async_assign(two, "08", take=True)
    assert desk.view(one)["station"] is None
    assert desk.view(two)["station"] == "08"
    with pytest.raises(StationError):
        await desk.manager.async_assign(one, "42")  # never seen


async def test_swapped_station_goes_quiet(desk):
    desk.online("08", "09")
    session = await desk.session("08")
    await desk.manager.async_assign(session, "09")
    desk.scan("08", band(1))
    assert desk.view(session)["scan"] is None
    desk.scan("09", band(2))
    assert desk.view(session)["scan"]["scan_id"] == 2


async def test_sessions_survive_a_restart(hass, desk, hass_storage):
    desk.online("08")
    session = await desk.session("08")
    after = StationManager(hass)
    await after.async_load()
    view = after.describe(session)["session"]
    # Presence is Data Node Nexus's, so a new manager knows it at once.
    assert (view["label"], view["station"], view["presence"]) == (
        "Desk 1",
        "08",
        "online",
    )
    await desk.manager.async_end_session(session)
    assert hass_storage[SESSION_STORE]["data"]["sessions"] == {}


async def test_removed_station_is_released(hass, desk):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(1))
    desk.feed("status/08", b"")  # Last Will: offline, still held
    await hass.async_block_till_done()
    assert desk.view(session)["presence"] == "offline"
    desk.publish.assert_not_awaited()
    desk.forget("08")
    await hass.async_block_till_done()
    assert desk.view(session)["station"] is None
    assert desk.manager.describe(session)["stations"] == []
    assert desk.publish.await_args.args[1:] == ("ldn", "registration", "08", "scan")
    assert desk.publish.await_args.kwargs == {
        "payload": b"",
        "qos": 1,
        "retain": True,
    }


async def test_without_mqtt_registration_still_loads(hass, hass_storage):
    manager = StationManager(hass)
    with patch(
        "custom_components.registration.stations.async_ensure_mqtt",
        side_effect=HomeAssistantError("no mqtt"),
    ):
        await manager.async_start()
    assert manager.describe(None)["ready"] is False


@pytest.fixture
async def ws(hass, desk, hass_ws_client):
    """Registration set up around the desk, and a way to call it."""
    entry = MockConfigEntry(domain=DOMAIN, data={}, unique_id=DOMAIN)
    entry.add_to_hass(hass)
    with (
        patch(
            "custom_components.registration._push_central_config", new=AsyncMock()
        ),
        patch(
            "custom_components.registration.coordinator.get_mcs_token",
            return_value="",
        ),
        patch("custom_components.registration.StationManager", return_value=desk.manager),
        patch.object(desk.manager, "async_start", new=AsyncMock()),
    ):
        assert await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()
    client = await hass_ws_client(hass)

    async def call(kind, **msg):
        await client.send_json_auto_id({"type": f"registration/{kind}", **msg})
        return await client.receive_json()

    yield SimpleNamespace(call=call, client=client, entry=entry)


async def test_websocket_pushes_scans_and_runs_commands(hass, desk, ws):
    call, client, entry = ws.call, ws.client, ws.entry
    desk.online("08")
    session = (await call("start_session"))["result"]["session_id"]
    assert (await call("assign_station", session_id=session, station="08"))["success"]
    assert (await call("subscribe_stations", session_id=session))["success"]
    first = (await client.receive_json())["event"]
    assert first["session"]["scan"] is None
    assert first["stations"] == [
        {"id": "08", "label": "", "presence": "online", "session_id": session}
    ]

    desk.scan("08", band(9))
    assert (await client.receive_json())["event"]["session"]["scan"]["scan_id"] == 9

    failed = await call("write_band", session_id=session, scan_id=8, player_code="0042")
    assert failed["error"]["message"] == "The band on the reader changed. Try again"

    assert await hass.config_entries.async_unload(entry.entry_id)
    # The desk is told, and stays subscribed for the next manager.
    assert (await client.receive_json())["event"]["ready"] is False
    assert not (await call("start_session"))["success"]


async def test_roster_is_pushed_after_every_refresh(hass, ws):
    """A player changed anywhere reaches the panel without a reload."""
    assert (await ws.call("subscribe_roster"))["success"]
    assert (await ws.client.receive_json())["event"]["players"] == []
    coordinator = hass.data[DOMAIN][ws.entry.entry_id]
    coordinator.async_set_updated_data(
        {"players": [{"name": "Nova", "team_name": "Bounty"}], "count": 1}
    )
    pushed = (await ws.client.receive_json())["event"]
    assert pushed == {"players": [{"name": "Nova", "team_name": "Bounty"}], "count": 1}


NEW = {"name": "Alice", "email": "a@example.com"}


@pytest.fixture
def server():
    """Creates players for Registration; the test sets the answer."""
    with patch(
        "custom_components.registration._mcs_request",
        new=AsyncMock(return_value={"id": "p1", "pdn_code": "0043"}),
    ) as request:
        yield request


async def test_create_and_write_puts_the_new_code_on_band_and_pdn(desk, ws, server):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9, pdn=NO_PLAYER))
    answer = await ws.call("create_and_write", session_id=session, scan_id=9, player=NEW)
    assert answer["result"] == {"name": "Alice", "pdn_code": "0043", "error": ""}
    assert server.await_args.args[1:] == ("POST", "/players")
    assert server.await_args.kwargs["json_body"] == NEW
    payload = desk.publish.await_args.kwargs["payload"]
    assert payload.startswith(bytes.fromhex("0809" "1204") + b"0043")
    assert payload.endswith(PLAYER)
    write = desk.view(session)["write"]
    assert (write["write_band"], write["write_pdn"]) == (True, True)


@pytest.mark.parametrize(
    ("scan", "message"),
    [
        (band(8, pdn=NO_PLAYER), "band on the reader changed"),
        (band(9, uid=b"", pdn=NO_PLAYER), "no band"),
        (band(9), "no PDN"),
        (band(9, pdn=HAS_PLAYER, pdn_code=b"0001"), "already registered"),
        (band(9, unreadable=1, pdn=NO_PLAYER), "cannot be read"),
    ],
)
async def test_no_player_is_created_unless_both_are_ready(
    desk, ws, server, scan, message
):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", scan)
    answer = await ws.call("create_and_write", session_id=session, scan_id=9, player=NEW)
    assert message in answer["error"]["message"]
    server.assert_not_awaited()


async def test_create_and_write_for_a_pdn_only(desk, ws, server):
    desk.online("08")
    session = await desk.session("08")
    ask = {"session_id": session, "scan_id": 9, "player": NEW, "write_band": False}
    for scan, message in (
        (band(9, pdn=NO_PLAYER), "Lift the band"),
        (band(9, uid=b""), "no band"),
        (band(9, uid=b"", pdn=HAS_PLAYER, pdn_code=b"0001"), "no band"),
    ):
        desk.scan("08", scan)
        answer = await ws.call("create_and_write", **ask)
        assert message in answer["error"]["message"]
    server.assert_not_awaited()

    desk.scan("08", band(9, uid=b"", pdn=NO_PLAYER))
    answer = await ws.call("create_and_write", **ask)
    assert answer["result"] == {"name": "Alice", "pdn_code": "0043", "error": ""}
    assert desk.publish.await_args.kwargs["payload"].endswith(PLAYER)
    write = desk.view(session)["write"]
    assert (write["write_band"], write["write_pdn"]) == (False, True)


async def test_band_placed_while_creating_for_a_pdn_is_not_written(desk, ws, server):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9, uid=b"", pdn=NO_PLAYER))

    async def create(*_args, **_kwargs):
        desk.scan("08", band(10, pdn=NO_PLAYER))
        return {"pdn_code": "0043"}

    server.side_effect = create
    answer = await ws.call(
        "create_and_write", session_id=session, scan_id=9, player=NEW, write_band=False
    )
    assert "changed" in answer["result"]["error"]
    desk.publish.assert_not_awaited()


async def test_no_player_is_created_without_an_event(hass, desk, ws, server):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9, pdn=NO_PLAYER))
    hass.data["game_master"] = {}
    answer = await ws.call("create_and_write", session_id=session, scan_id=9, player=NEW)
    assert "no active event" in answer["error"]["message"]
    server.assert_not_awaited()


async def test_player_not_created_writes_nothing(desk, ws, server):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9, pdn=NO_PLAYER))
    server.side_effect = HomeAssistantError("name already in use")
    answer = await ws.call("create_and_write", session_id=session, scan_id=9, player=NEW)
    assert answer["error"]["message"] == "name already in use"
    desk.publish.assert_not_awaited()


@pytest.mark.parametrize(
    ("scan", "message"),
    [
        (band(9), "no PDN"),  # not a band-only write
        (band(10, pdn=NO_PLAYER), "changed"),
        (band(9, uid=b"", pdn=NO_PLAYER), "no band"),
    ],
)
async def test_created_player_is_named_when_the_write_cannot_start(
    desk, ws, server, scan, message
):
    desk.online("08")
    session = await desk.session("08")
    desk.scan("08", band(9, pdn=NO_PLAYER))

    async def create(*_args, **_kwargs):
        desk.scan("08", scan)
        return {"pdn_code": "0043"}

    server.side_effect = create
    answer = await ws.call("create_and_write", session_id=session, scan_id=9, player=NEW)
    assert answer["result"]["pdn_code"] == "0043"
    assert message in answer["result"]["error"]
    desk.publish.assert_not_awaited()
