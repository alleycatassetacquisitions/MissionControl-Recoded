"""RdnConfig: settings → retained mc/{kind}/desired/device/{id}/config."""
from __future__ import annotations

from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from homeassistant.exceptions import HomeAssistantError
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.data_node_nexus.const import (
    DOMAIN,
    RDN_CONFIG_STORE,
    WS_GET_DEVICES,
    WS_SET_RDN_CONFIG,
)
from custom_components.data_node_nexus.rdn_config import (
    RdnConfigManager,
    get_rdn_config_manager,
)
from custom_components.shared_libraries.active_event import GAME_MASTER_ACTIVE_CHANGED
from custom_components.shared_libraries.fabric import get_presence_tracker
from custom_components.shared_libraries.mc_codec import (
    WIRE_MAGIC,
    decode_message,
    encode_message,
)

EVENT = "0123abcd-4567-89ab-cdef-0123456789ab"
NET_TIME = {"net_time": {"url": "http://10.10.50.203:8720"}}


def test_encoding():
    wire = encode_message(
        "RdnConfig",
        {
            "version": 5,
            "event_id": "00" * 15 + "ff",
            "time_server": "10.0.0.2",
            "frozen": True,
            "pinned_parent": 8,
        },
        wire="protobuf",
    )
    assert wire == WIRE_MAGIC + bytes.fromhex(
        "0805" "5210" + "00" * 15 + "ff" "a20108" + b"10.0.0.2".hex() + "c00201" "d00208"
    )
    off = {"version": 5, "frozen": False, "pinned_parent": 0}
    assert encode_message("RdnConfig", off, wire="protobuf") == WIRE_MAGIC + b"\x08\x05"


@pytest.fixture
async def rdn(hass, hass_storage):
    """Set up DNN with a fake broker; ``sent`` holds (device id, config)."""
    hass.data["core_configurator"] = {"services": NET_TIME}
    hass.data["game_master"] = {"active_event_id": EVENT}
    sent = {"rdn": [], "ldn": []}

    async def _publish(_hass, *topic, payload, **kwargs):
        assert topic[1:3] == ("desired", "device") and topic[4] == "config"
        assert kwargs == {"qos": 1, "retain": True}
        config = decode_message(WIRE_MAGIC + payload, "RdnConfig") if payload else None
        sent[topic[0]].append((topic[3], config))

    entry = MockConfigEntry(domain=DOMAIN, data={}, unique_id=DOMAIN)
    entry.add_to_hass(hass)
    with (
        patch("custom_components.data_node_nexus.async_ensure_mqtt", new=AsyncMock()),
        patch(
            "custom_components.shared_libraries.mqtt.async_ensure_mqtt", new=AsyncMock()
        ),
        patch("custom_components.shared_libraries.mqtt.async_publish", new=AsyncMock()),
        patch(
            "custom_components.shared_libraries.fabric.async_subscribe",
            new=AsyncMock(return_value=MagicMock()),
        ) as subscribe,
        patch(
            "custom_components.data_node_nexus.rdn_config.async_publish",
            side_effect=_publish,
        ) as publish,
    ):
        assert await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()
        calls = {c.args[1]: c for c in subscribe.await_args_list}

        async def presence(device_id, state, kind="rdn"):
            calls[kind].kwargs["callback"](
                SimpleNamespace(
                    topic=f"mc/{kind}/status/{device_id}", payload=state, retain=False
                )
            )
            await hass.async_block_till_done()

        yield SimpleNamespace(
            sent=sent["rdn"],
            sent_ldn=sent["ldn"],
            presence=presence,
            publish=publish,
            manager=get_rdn_config_manager(hass),
        )


async def test_node_gets_time_server_and_event_when_it_appears(rdn):
    await rdn.presence("07", b"online")
    ((device_id, config),) = rdn.sent
    assert device_id == "07"
    assert config.pop("version") > 1_700_000_000
    assert config == {
        "time_server": "10.10.50.203",
        "event_id": EVENT.replace("-", ""),
    }


async def test_reconnect_resends_the_same_version_and_offline_does_not(rdn):
    await rdn.presence("07", b"online")
    await rdn.presence("07", b"offline")
    assert len(rdn.sent) == 1
    await rdn.presence("07", b"online")
    assert rdn.sent[1] == rdn.sent[0]


async def test_node_settings_override_the_fleet_and_can_be_cleared(rdn):
    await rdn.presence("07", b"online")
    await rdn.presence("08", b"online")
    rdn.sent.clear()

    await rdn.manager.async_update(None, {"frozen": True})
    assert [(i, c["frozen"]) for i, c in rdn.sent] == [("07", True), ("08", True)]
    versions = [rdn.sent[0][1]["version"]]

    rdn.sent.clear()
    await rdn.manager.async_update("07", {"frozen": False, "pinned_parent": 8})
    ((device_id, config),) = rdn.sent
    assert device_id == "07"
    assert "frozen" not in config  # false is off, so it is not on the wire
    assert config["pinned_parent"] == 8
    versions.append(config["version"])

    await rdn.manager.async_update("07", {"frozen": None, "pinned_parent": None})
    config = rdn.sent[-1][1]
    assert config["frozen"] is True
    assert "pinned_parent" not in config
    versions.append(config["version"])
    assert versions == sorted(set(versions))


async def test_stored_settings_that_no_longer_exist_are_dropped(hass, hass_storage):
    hass_storage[RDN_CONFIG_STORE] = {
        "version": 1,
        "key": RDN_CONFIG_STORE,
        "data": {
            "fleet": {"frozen": True, "max_depth": 3},
            "nodes": {"07": {"label": "Gate A", "settings": {"log_level": "debug"}}},
        },
    }
    manager = RdnConfigManager(hass)
    await manager.async_load()
    assert manager.describe_fleet()["settings"] == {"frozen": True}
    node = manager.describe_node("07")
    assert (node["label"], node["settings"]) == ("Gate A", {})


async def test_label_is_not_sent_to_the_node(rdn):
    await rdn.presence("07", b"online")
    rdn.sent.clear()
    await rdn.manager.async_update("07", {}, label=" Gate A ")
    assert rdn.sent == []
    assert rdn.manager.describe_node("07")["label"] == "Gate A"


async def test_active_event_and_net_time_changes_are_published(hass, rdn):
    await rdn.presence("07", b"online")
    hass.data["game_master"]["active_event_id"] = None
    hass.bus.async_fire(GAME_MASTER_ACTIVE_CHANGED)
    await hass.async_block_till_done()
    assert "event_id" not in rdn.sent[-1][1]

    # A name would need DNS, which nodes cannot rely on.
    hass.data["core_configurator"]["services"] = {
        "net_time": {"url": "http://nettime.local:8720"}
    }
    hass.bus.async_fire("core_configurator_updated")
    await hass.async_block_till_done()
    assert "time_server" not in rdn.sent[-1][1]
    assert len(rdn.sent) == 3


async def test_forget_clears_the_topic_and_the_settings(hass, rdn, hass_storage):
    await rdn.presence("07", b"offline")
    await rdn.manager.async_update("07", {"frozen": True}, label="Gate A")
    await get_presence_tracker(hass, "rdn").async_forget_device("07")
    await hass.async_block_till_done()
    assert rdn.sent[-1] == ("07", None)
    assert rdn.manager.describe_node("07")["label"] == ""
    assert hass_storage[RDN_CONFIG_STORE]["data"]["nodes"] == {}


async def test_failed_publish_is_retried_on_reconnect(rdn):
    good = rdn.publish.side_effect
    rdn.publish.side_effect = HomeAssistantError("broker away")
    await rdn.presence("07", b"offline")
    assert rdn.manager.describe_node("07")["version"] is None
    rdn.publish.side_effect = good
    await rdn.presence("07", b"offline")
    assert len(rdn.sent) == 1


async def test_ids_that_are_not_nodes_are_ignored(rdn):
    for device_id in ("7", "00", "01", "100", "abc"):
        await rdn.presence(device_id, b"online")
    assert rdn.sent == []


async def test_websocket_round_trip(hass, rdn, hass_ws_client):
    await rdn.presence("07", b"online")
    client = await hass_ws_client(hass)

    async def call(**msg):
        await client.send_json_auto_id(msg)
        return await client.receive_json()

    set_cmd = {"type": WS_SET_RDN_CONFIG}
    assert (await call(**set_cmd, settings={"frozen": True}))["success"]
    assert (await call(**set_cmd, device_id="07", label="Gate A"))["success"]
    for bad in (
        {"settings": {"frozen": "yes"}},
        {"settings": {"max_children": 4}},
        {"settings": {"pinned_parent": 8}},  # per node only
        {"device_id": "07", "settings": {"pinned_parent": 7}},  # itself
        {"device_id": "42", "settings": {}},  # never seen
    ):
        assert not (await call(**set_cmd, **bad))["success"], bad

    result = (await call(type=WS_GET_DEVICES))["result"]
    assert result["rdn_config"] == {
        "settings": {"frozen": True},
        "time_server": "10.10.50.203",
        "event_id": EVENT.replace("-", ""),
    }
    config = result["rdns"][0]["config"]
    assert config["label"] == "Gate A"
    assert config["version"] == rdn.sent[-1][1]["version"]


async def test_ldn_gets_its_own_config_and_is_never_frozen(
    hass, rdn, hass_ws_client
):
    await rdn.presence("07", b"online")
    await rdn.presence("08", b"online", kind="ldn")
    ((device_id, config),) = rdn.sent_ldn
    assert device_id == "08"
    assert config.pop("version")
    # Without the event a station refuses to write a band.
    assert config == {
        "time_server": "10.10.50.203",
        "event_id": EVENT.replace("-", ""),
    }

    client = await hass_ws_client(hass)

    async def call(**msg):
        await client.send_json_auto_id(msg)
        return await client.receive_json()

    set_cmd = {"type": WS_SET_RDN_CONFIG}
    assert (await call(**set_cmd, settings={"frozen": True}))["success"]
    assert len(rdn.sent_ldn) == 1  # freezing the RDNs leaves LDNs alone
    ldn = {**set_cmd, "kind": "ldn", "device_id": "08"}
    assert not (await call(**ldn, settings={"frozen": True}))["success"]
    assert (await call(**ldn, label="Desk 1", settings={"pinned_parent": 7}))["success"]
    assert rdn.sent_ldn[-1][1]["pinned_parent"] == 7

    result = (await call(type=WS_GET_DEVICES))["result"]
    assert result["ldns"][0]["config"]["label"] == "Desk 1"
    assert result["rdns"][0]["config"]["label"] == ""


async def test_active_event_change_reaches_ldns(hass, rdn):
    await rdn.presence("08", b"online", kind="ldn")
    hass.data["game_master"]["active_event_id"] = None
    hass.bus.async_fire(GAME_MASTER_ACTIVE_CHANGED)
    await hass.async_block_till_done()
    assert "event_id" not in rdn.sent_ldn[-1][1]


async def test_only_admins_can_change_settings(hass, rdn, hass_ws_client, hass_read_only_access_token):
    client = await hass_ws_client(hass, hass_read_only_access_token)
    await client.send_json_auto_id(
        {"type": WS_SET_RDN_CONFIG, "settings": {"frozen": True}}
    )
    assert (await client.receive_json())["error"]["code"] == "unauthorized"
    assert rdn.manager.describe_fleet()["settings"] == {}
