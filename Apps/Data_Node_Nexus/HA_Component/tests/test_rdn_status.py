"""RDN onboarding: RdnStatus decoding and mc/rdn/status/# → HA devices."""
from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from homeassistant.helpers import device_registry as dr
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.data_node_nexus.const import DOMAIN, WS_GET_DEVICES
from custom_components.data_node_nexus.rdn_status import parse_rdn_status
from custom_components.shared_libraries.fabric import get_presence_tracker

# Encoded by Google's protobuf from the firmware repo's rdn-status.proto.
CHILD = b"MC\x01" + bytes.fromhex(
    "08071206aabbccddeeff1a08633931373035383420901c28035005600168027003787980"
    "01018a0103020307f00104f801028202021002900280d0acf30ec002c0c40790030c9a03"
    "020809e2030e0805120303020060808080808020"
)
ROOT = b"MC\x01" + bytes.fromhex("08025002580160018a010102")

def test_parse_protobuf():
    report = parse_rdn_status(CHILD)
    assert report["node_id"] == 7
    assert report["mac"] == "aabbccddeeff"
    assert report["firmware"] == "c9170584"
    assert report["role"] == "child"
    assert report["parent_rssi"] == -61
    assert report["path"] == [2, 3, 7]
    assert report["beats_sent"] == 4_000_000_000
    assert report["loss_causes"] == {"link": 0, "silence": 2, "route": 0, "loop": 0}
    assert report["records"]["forwarded"] == 9
    # The sample still carries the dropped load block (60); it is skipped.
    assert "load" not in report


def test_parse_protobuf_restores_omitted_zeroes():
    report = parse_rdn_status(ROOT)
    assert report["role"] == "root"
    assert report["depth"] == 0
    assert report["frozen"] is False
    assert report["config_version"] == 0


def test_parse_keeps_an_unsent_block_apart_from_zeroes():
    assert parse_rdn_status(ROOT)["records"] is None


def test_parse_config_version():
    assert parse_rdn_status(ROOT + bytes.fromhex("b004ac02"))["config_version"] == 300


def test_parse_time_fields():
    # time_synced, age 12 s, utc_ms 1798070400000
    report = parse_rdn_status(ROOT + bytes.fromhex("800501" "88050c" "900580e8e3aaaa34"))
    assert report["time_synced"] is True
    assert report["time_sync_age_s"] == 12
    assert report["utc_ms"] == 1_798_070_400_000
    never = parse_rdn_status(ROOT)
    assert (never["time_synced"], never["utc_ms"]) == (False, 0)


def test_parse_without_fabric_prefix():
    assert parse_rdn_status(CHILD[3:]) == parse_rdn_status(CHILD)


@pytest.mark.parametrize(
    "payload",
    [
        b"garbage",
        b"online",
        CHILD[:-4],
        CHILD[3:-4],
        b"\xff\xfe",
        b'{"node": 7, "role": "child"}',  # JSON is not accepted
    ],
)
def test_parse_unreadable(payload):
    assert parse_rdn_status(payload) is None


@pytest.fixture
async def feed(hass):
    """Set up DNN and return a function that delivers mc/rdn messages."""
    entry = MockConfigEntry(domain=DOMAIN, data={}, unique_id=DOMAIN)
    entry.add_to_hass(hass)
    with (
        patch("custom_components.data_node_nexus.async_ensure_mqtt", new=AsyncMock()),
        patch(
            "custom_components.shared_libraries.mqtt.async_ensure_mqtt", new=AsyncMock()
        ),
        patch(
            "custom_components.shared_libraries.fabric.async_subscribe",
            new=AsyncMock(return_value=MagicMock()),
        ) as subscribe,
    ):
        assert await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()
    calls = {c.args[1]: c for c in subscribe.await_args_list}
    assert set(calls) == {"dnn", "rdn", "ldn"}
    assert calls["rdn"].args[2:] == ("status", "#")
    # HA would drop binary reports if it tried to decode them as UTF-8.
    assert calls["rdn"].kwargs["encoding"] is None
    assert calls["ldn"].kwargs["encoding"] is None

    def _feed(suffix, payload, *, retain=False, kind="rdn"):
        calls[kind].kwargs["callback"](
            SimpleNamespace(
                topic=f"mc/{kind}/status/{suffix}", payload=payload, retain=retain
            )
        )

    return _feed


def _rdns(hass):
    return get_presence_tracker(hass, "rdn").list_devices()


ENTITY = "sensor.data_node_nexus_rdn_07_presence"


async def test_rdn_onboards_from_presence_and_report(hass, feed):
    feed("07", b"online")
    assert hass.states.get(ENTITY).state == "online"
    assert _rdns(hass)[0]["telemetry"] is None

    feed("07/pb", CHILD)
    state = hass.states.get(ENTITY)
    assert state.state == "online"
    assert state.attributes["role"] == "child"
    assert "uptime_s" not in state.attributes  # counters stay off the recorder
    device = dr.async_get(hass).async_get_device(identifiers={(DOMAIN, "rdn_07")})
    assert (device.name, device.model, device.sw_version) == (
        "RDN 07",
        "RDN",
        "c9170584",
    )
    row = _rdns(hass)[0]
    assert row["telemetry"]["uptime_s"] == 3600
    assert row["last_report_at"]

    feed("07", b"offline")
    assert hass.states.get(ENTITY).state == "offline"
    assert _rdns(hass)[0]["telemetry"]["role"] == "child"  # last known


async def test_report_alone_does_not_create_a_device(hass, feed):
    feed("07/pb", CHILD, retain=True)
    assert _rdns(hass) == []
    feed("07", b"online", retain=True)
    row = _rdns(hass)[0]
    assert row["telemetry"]["role"] == "child"
    assert row["last_report_at"] is None  # replayed: arrival time unknown


async def test_replay_and_garbage_keep_the_live_report(hass, feed):
    feed("07", b"online")
    feed("07/pb", CHILD)
    live = _rdns(hass)[0]
    feed("07/pb", ROOT, retain=True)
    feed("07/pb", b"garbage")
    assert _rdns(hass)[0] == live


async def test_fdn_with_the_same_id_stays_separate(hass, feed):
    feed("07", b"online")
    feed("07", "offline", kind="dnn")
    assert hass.states.get(ENTITY).state == "online"
    assert hass.states.get("sensor.data_node_nexus_07_presence").state == "offline"
    registry = dr.async_get(hass)
    assert (
        registry.async_get_device(identifiers={(DOMAIN, "rdn_07")}).id
        != registry.async_get_device(identifiers={(DOMAIN, "07")}).id
    )


async def test_forget_clears_both_retained_topics(hass, feed):
    feed("07", b"offline")
    feed("07/pb", CHILD)
    with patch(
        "custom_components.shared_libraries.mqtt.async_publish", new=AsyncMock()
    ) as publish:
        await get_presence_tracker(hass, "rdn").async_forget_device("07")
    assert [c.args[1:] for c in publish.await_args_list] == [
        ("rdn", "status", "07"),
        ("rdn", "status", "07", "pb"),
    ]
    assert all(
        c.kwargs["payload"] == b"" and c.kwargs["retain"]
        for c in publish.await_args_list
    )
    feed("07", b"")
    feed("07/pb", b"")
    assert _rdns(hass) == []
    assert hass.states.get(ENTITY) is None
    assert (
        dr.async_get(hass).async_get_device(identifiers={(DOMAIN, "rdn_07")}) is None
    )


async def test_websocket_lists_rdns_apart_from_fdns(hass, feed, hass_ws_client):
    feed("07", b"online")
    feed("07/pb", CHILD)
    feed("fdn-1", "online", kind="dnn")
    client = await hass_ws_client(hass)
    await client.send_json({"id": 1, "type": WS_GET_DEVICES})
    result = (await client.receive_json())["result"]
    assert [d["device_id"] for d in result["devices"]] == ["fdn-1"]
    assert "telemetry" not in result["devices"][0]
    assert result["rdns"][0]["telemetry"]["records"]["forwarded"] == 9


async def test_ldn_onboards_as_its_own_device(hass, feed, hass_ws_client):
    feed("07", b"online")
    feed("07", b"offline", kind="ldn")
    feed("07/pb", CHILD, kind="ldn")
    entity = hass.states.get("sensor.data_node_nexus_ldn_07_presence")
    assert (entity.state, entity.attributes["role"]) == ("offline", "child")
    assert hass.states.get(ENTITY).state == "online"
    device = dr.async_get(hass).async_get_device(identifiers={(DOMAIN, "ldn_07")})
    assert (device.name, device.model) == ("LDN 07", "LDN")

    client = await hass_ws_client(hass)
    await client.send_json({"id": 1, "type": WS_GET_DEVICES})
    result = (await client.receive_json())["result"]
    assert result["rdns"][0]["telemetry"] is None
    assert result["ldns"][0]["telemetry"]["node_id"] == 7


async def test_unload_stops_every_tracker(hass, feed):
    entry = hass.config_entries.async_entries(DOMAIN)[0]
    assert await hass.config_entries.async_unload(entry.entry_id)
    assert get_presence_tracker(hass, "dnn") is None
    assert get_presence_tracker(hass, "rdn") is None
    assert get_presence_tracker(hass, "ldn") is None
