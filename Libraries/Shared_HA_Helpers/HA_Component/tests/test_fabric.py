"""Tests for shared_libraries.fabric presence tracking."""
from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from homeassistant.helpers import device_registry as dr
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.shared_libraries.fabric import (
    PRESENCE_OFFLINE,
    PRESENCE_ONLINE,
    PRESENCE_UNKNOWN,
    async_listen_presence,
    async_start_presence_tracking,
    async_stop_presence_tracking,
    device_id_from_status_topic,
    get_presence_tracker,
    parse_presence_payload,
    presence_entity_id,
)

DOMAIN = "data_node_nexus"


# ---------------------------------------------------------------------------
# Pure helpers
# ---------------------------------------------------------------------------


class TestParsePresencePayload:
    def test_online_string(self):
        assert parse_presence_payload("online") == PRESENCE_ONLINE

    def test_offline_string_case_insensitive(self):
        assert parse_presence_payload("OFFLINE") == PRESENCE_OFFLINE

    def test_empty_bytes_are_offline(self):
        assert parse_presence_payload(b"") == PRESENCE_OFFLINE

    def test_none_is_offline(self):
        assert parse_presence_payload(None) == PRESENCE_OFFLINE

    def test_json_online_bool(self):
        assert parse_presence_payload('{"online": true}') == PRESENCE_ONLINE
        assert parse_presence_payload('{"online": false}') == PRESENCE_OFFLINE

    def test_json_state_string(self):
        assert parse_presence_payload('{"state": "unknown"}') == PRESENCE_UNKNOWN

    def test_garbage_is_unknown(self):
        assert parse_presence_payload("not-a-status") == PRESENCE_UNKNOWN


class TestTopicHelpers:
    def test_device_id_from_status_topic(self):
        assert device_id_from_status_topic("dnn", "mc/dnn/status/fdn-01") == "fdn-01"

    def test_rejects_nested_device_path(self):
        assert device_id_from_status_topic("dnn", "mc/dnn/status/a/b") is None

    def test_rejects_wrong_kind(self):
        assert device_id_from_status_topic("dnn", "mc/tv/status/fdn-01") is None

    def test_presence_entity_id_slugs(self):
        assert (
            presence_entity_id("data_node_nexus", "FDN-01")
            == "sensor.data_node_nexus_fdn_01_presence"
        )


# ---------------------------------------------------------------------------
# Integration-style presence tracking
# ---------------------------------------------------------------------------


@pytest.fixture
def mock_mqtt_subscribe():
    with (
        patch(
            "custom_components.shared_libraries.mqtt.async_ensure_mqtt",
            new_callable=AsyncMock,
        ),
        patch(
            "custom_components.shared_libraries.fabric.async_subscribe",
            new_callable=AsyncMock,
        ) as mocked,
    ):
        mocked.return_value = MagicMock(name="unsub")
        yield mocked


@pytest.fixture
def config_entry(hass):
    """Register a config entry so device_registry can link devices to it."""
    entry = MockConfigEntry(domain=DOMAIN, data={}, unique_id=DOMAIN)
    entry.add_to_hass(hass)
    return entry


async def test_start_presence_subscribes_status_wildcard(
    hass, mock_mqtt_subscribe, config_entry
):
    tracker = await async_start_presence_tracking(
        hass,
        "dnn",
        config_entry_id=config_entry.entry_id,
        domain=DOMAIN,
        name_prefix="FDN",
    )

    mock_mqtt_subscribe.assert_awaited_once()
    args, kwargs = mock_mqtt_subscribe.await_args
    assert args[0] is hass
    assert args[1] == "dnn"
    assert args[2:] == ("status", "#")
    assert kwargs["qos"] == 1
    assert get_presence_tracker(hass, "dnn") is tracker

    async_stop_presence_tracking(hass, "dnn")
    assert get_presence_tracker(hass, "dnn") is None


async def test_status_message_creates_device_and_presence_entity(
    hass, mock_mqtt_subscribe, config_entry
):
    tracker = await async_start_presence_tracking(
        hass,
        "dnn",
        config_entry_id=config_entry.entry_id,
        domain=DOMAIN,
        name_prefix="FDN",
        model="FDN",
    )

    callback = mock_mqtt_subscribe.await_args.kwargs["callback"]
    callback(
        SimpleNamespace(
            topic="mc/dnn/status/node-42",
            payload=b"online",
        )
    )

    entity_id = "sensor.data_node_nexus_node_42_presence"
    state = hass.states.get(entity_id)
    assert state is not None
    assert state.state == PRESENCE_ONLINE
    assert state.attributes["device_id"] == "node-42"
    assert state.attributes["kind"] == "dnn"

    registry = dr.async_get(hass)
    device = registry.async_get_device({(DOMAIN, "node-42")})
    assert device is not None
    assert device.name == "FDN node-42"
    assert device.manufacturer == "Alleycat"

    devices = tracker.list_devices()
    assert len(devices) == 1
    assert devices[0]["device_id"] == "node-42"
    assert devices[0]["presence"] == PRESENCE_ONLINE


async def test_lwt_empty_payload_marks_offline(
    hass, mock_mqtt_subscribe, config_entry
):
    await async_start_presence_tracking(
        hass,
        "dnn",
        config_entry_id=config_entry.entry_id,
        domain=DOMAIN,
    )
    callback = mock_mqtt_subscribe.await_args.kwargs["callback"]
    callback(SimpleNamespace(topic="mc/dnn/status/node-7", payload=b"online"))
    callback(SimpleNamespace(topic="mc/dnn/status/node-7", payload=b""))

    state = hass.states.get("sensor.data_node_nexus_node_7_presence")
    assert state is not None
    assert state.state == PRESENCE_OFFLINE


async def test_json_status_copies_telemetry_attributes(
    hass, mock_mqtt_subscribe, config_entry
):
    await async_start_presence_tracking(
        hass,
        "dnn",
        config_entry_id=config_entry.entry_id,
        domain=DOMAIN,
    )
    callback = mock_mqtt_subscribe.await_args.kwargs["callback"]
    callback(
        SimpleNamespace(
            topic="mc/dnn/status/node-9",
            payload=b'{"online": true, "rssi": -62, "firmware": "1.2.3"}',
        )
    )

    state = hass.states.get("sensor.data_node_nexus_node_9_presence")
    assert state is not None
    assert state.state == PRESENCE_ONLINE
    assert state.attributes["rssi"] == -62
    assert state.attributes["firmware"] == "1.2.3"


async def test_forget_device_clears_registry_and_ignores_offline_echo(
    hass, mock_mqtt_subscribe, config_entry
):
    tracker = await async_start_presence_tracking(
        hass,
        "dnn",
        config_entry_id=config_entry.entry_id,
        domain=DOMAIN,
        name_prefix="FDN",
    )
    callback = mock_mqtt_subscribe.await_args.kwargs["callback"]
    callback(SimpleNamespace(topic="mc/dnn/status/old-pi", payload=b"online"))
    callback(SimpleNamespace(topic="mc/dnn/status/old-pi", payload=b"offline"))

    with patch(
        "custom_components.shared_libraries.mqtt.async_publish",
        new_callable=AsyncMock,
    ) as mock_publish:
        assert await tracker.async_forget_device("old-pi") is True
        mock_publish.assert_awaited_once()
        assert mock_publish.await_args.args[1:] == ("dnn", "status", "old-pi")
        assert mock_publish.await_args.kwargs["retain"] is True
        assert mock_publish.await_args.kwargs["payload"] == b""

    assert tracker.list_devices() == []
    assert hass.states.get("sensor.data_node_nexus_old_pi_presence") is None
    registry = dr.async_get(hass)
    assert registry.async_get_device({(DOMAIN, "old-pi")}) is None

    # Retain-clear / LWT echo must not revive the device.
    callback(SimpleNamespace(topic="mc/dnn/status/old-pi", payload=b""))
    callback(SimpleNamespace(topic="mc/dnn/status/old-pi", payload=b"offline"))
    assert tracker.list_devices() == []

    # A real online publish reuses the id.
    callback(SimpleNamespace(topic="mc/dnn/status/old-pi", payload=b"online"))
    assert len(tracker.list_devices()) == 1
    assert tracker.list_devices()[0]["device_id"] == "old-pi"


async def test_other_apps_follow_presence_across_a_new_tracker(
    hass, mock_mqtt_subscribe, config_entry
):
    heard = []
    stop = async_listen_presence(hass, "ldn", lambda *args: heard.append(args))
    for _ in range(2):  # the owner reloads: a new tracker, same listener
        tracker = await async_start_presence_tracking(
            hass, "ldn", config_entry_id=config_entry.entry_id, domain=DOMAIN
        )
        callback = mock_mqtt_subscribe.await_args.kwargs["callback"]
        callback(SimpleNamespace(topic="mc/ldn/status/08", payload=b"online"))
        async_stop_presence_tracking(hass, "ldn")
    assert heard == [("08", PRESENCE_ONLINE), ("08", PRESENCE_UNKNOWN)] * 2

    with patch(
        "custom_components.shared_libraries.mqtt.async_publish",
        new_callable=AsyncMock,
    ):
        await tracker.async_forget_device("08")
    assert heard[-1] == ("08", None)

    stop()
    callback(SimpleNamespace(topic="mc/ldn/status/08", payload=b"online"))
    assert len(heard) == 5


async def test_followers_hear_when_tracking_stops_and_survive_each_other(
    hass, mock_mqtt_subscribe, config_entry
):
    heard = []

    def broken(*_args):
        raise RuntimeError("follower bug")

    async_listen_presence(hass, "ldn", broken)
    async_listen_presence(hass, "ldn", lambda *args: heard.append(args))
    owner = []
    await async_start_presence_tracking(
        hass,
        "ldn",
        config_entry_id=config_entry.entry_id,
        domain=DOMAIN,
        on_presence=lambda *args: owner.append(args),
    )
    callback = mock_mqtt_subscribe.await_args.kwargs["callback"]
    callback(SimpleNamespace(topic="mc/ldn/status/08", payload=b"online"))
    assert owner == heard == [("08", PRESENCE_ONLINE)]

    async_stop_presence_tracking(hass, "ldn")
    assert heard[-1] == ("08", PRESENCE_UNKNOWN)
    assert len(owner) == 1  # the owner stopped it, and knows
