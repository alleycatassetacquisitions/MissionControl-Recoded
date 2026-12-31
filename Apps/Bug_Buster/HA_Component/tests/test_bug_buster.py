"""Tests for Bug Buster — Proxmox client, MQTT spy, health, websocket gates."""
from __future__ import annotations

import json
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import MockConfigEntry

from custom_components.bug_buster.const import DOMAIN
from custom_components.bug_buster.mqtt_spy import preview_payload
from custom_components.bug_buster.proxmox import (
    ProxmoxClient,
    normalize_proxmox_url,
    error_kind,
)
from custom_components.shared_libraries.mc_codec import (
    _SCHEMAS,
    WIRE_MAGIC,
    _encode_field,
    encode_message,
)


class TestProxmoxHelpers:
    # Async so pytest 9 can apply HA's async autouse fixtures (enable_event_loop_debug).
    async def test_normalize_adds_https_and_port(self):
        assert normalize_proxmox_url("192.168.1.1") == "https://192.168.1.1:8006"

    async def test_normalize_preserves_full_url(self):
        assert normalize_proxmox_url("https://pve.local:8006") == "https://pve.local:8006"

    async def test_error_kind_auth(self):
        assert error_kind("HTTP 401") == "auth"
        assert error_kind("API token missing") == "auth"

    async def test_error_kind_connect(self):
        assert error_kind("Connection timeout") == "connect"

    async def test_token_ready_requires_bang(self):
        client = ProxmoxClient(
            MagicMock(), "https://192.168.1.1:8006", "hass", "secret", verify_ssl=False
        )
        assert client.token_ready is False
        client.set_token("hass@pve!mc", "uuid-secret")
        assert client.token_ready is True

    async def test_snapshot_from_resource(self):
        client = ProxmoxClient(
            MagicMock(),
            "https://192.168.1.1:8006",
            "hass@pve!mc",
            "uuid",
            default_node="pve",
        )
        snap = client.snapshot_from_resource(
            {"vmid": 101, "type": "lxc", "name": "mcs", "status": "running", "node": "pve"}
        )
        assert snap["vmid"] == 101
        assert snap["kind"] == "lxc"
        assert snap["online"] is True
        assert "cpu_percent" not in snap


class TestMqttPreview:
    async def test_json_payload(self):
        raw = b'{"a": 1}'
        preview = preview_payload(raw)
        assert preview["kind"] == "json"
        assert '"a"' in preview["text"]

    async def test_binary_payload(self):
        preview = preview_payload(bytes(range(32)))
        assert preview["kind"] == "binary"


STATUS_TOPIC = "mc/rdn/status/07/pb"


def _status(**fields) -> bytes:
    """An RdnStatus as firmware sends it: plain protobuf, scalars only here."""
    names = {name: num for num, (name, _type) in _SCHEMAS["RdnStatus"].items()}
    return b"".join(_encode_field(names[k], "uint32", v) for k, v in fields.items())


class TestProtobufPreview:
    @pytest.mark.parametrize("prefix", [b"", WIRE_MAGIC])
    async def test_status_report(self, prefix):
        raw = prefix + _status(node_id=7, role=5)
        preview = preview_payload(raw, STATUS_TOPIC)
        assert (preview["kind"], preview["message"]) == ("protobuf", "RdnStatus")
        fields = json.loads(preview["text"])
        assert (fields["node_id"], fields["role"], fields["depth"]) == (7, "child", 0)
        assert preview["hex"] == raw.hex()
        assert preview["unknown"] == []

    @pytest.mark.parametrize(
        ("topic", "message", "fields"),
        [
            ("mc/rdn/desired/device/07/config", "RdnConfig", {"time_server": "192.168.1.20"}),
            ("mc/ldn/desired/device/08/config", "RdnConfig", {"pinned_parent": 7}),
            ("mc/ldn/cmd/device/08/registration", "RegistrationApply", {"player_code": "1234"}),
        ],
    )
    async def test_topic_picks_message(self, topic, message, fields):
        raw = encode_message(message, fields, wire="protobuf").removeprefix(WIRE_MAGIC)
        preview = preview_payload(raw, topic)
        assert preview["message"] == message
        assert json.loads(preview["text"]).items() >= fields.items()

    async def test_registration_from_station(self):
        scan = preview_payload(b"\x08\x03\x28\x02", "mc/ldn/registration/08/scan")
        assert json.loads(scan["text"])["pdn_state"] == "has_player"
        result = preview_payload(b"\x08\x03\x10\x01", "mc/ldn/registration/08/result")
        assert json.loads(result["text"])["outcome"] == "done"

    async def test_command_is_protobuf_only_with_prefix(self):
        topic = "mc/dnn/cmd/broadcast/lobby/page"
        binary = encode_message("PageCmd", {"text": "Hello"}, wire="protobuf")
        assert json.loads(preview_payload(binary, topic)["text"])["text"] == "Hello"
        as_json = encode_message("PageCmd", {"text": "Hello"})
        assert preview_payload(as_json, topic)["kind"] == "json"

    async def test_unknown_fields_are_listed(self):
        nested = _encode_field(9, "uint32", 4)
        raw = (
            _status(node_id=7)
            + _encode_field(99, "string", "hi")
            + _encode_field(51, "bytes", nested.hex())
        )
        preview = preview_payload(raw, STATUS_TOPIC)
        assert preview["kind"] == "protobuf"
        assert preview["unknown"] == ["99 = 2 bytes 6869", "records.9 = 4"]

    @pytest.mark.parametrize("raw", [b"\x08", b"\x1a\x05ab", b"\x1a\x01\xff", b"\x0b\x01"])
    async def test_undecodable_shows_error_and_hex(self, raw):
        preview = preview_payload(raw, STATUS_TOPIC)
        assert preview["kind"] == "binary"
        assert preview["message"] == "RdnStatus"
        assert preview["error"]
        assert preview["hex"] == raw.hex()

    async def test_long_bytes_field_is_cut(self):
        raw = encode_message("RegistrationApply", {"player": "ab" * 500}, wire="protobuf")
        preview = preview_payload(raw, "mc/ldn/cmd/device/08/registration")
        assert "(500 bytes)" in json.loads(preview["text"])["player"]
        assert preview["hex"] == raw.hex()

    async def test_other_payloads_on_protobuf_topics(self):
        assert preview_payload(b"", STATUS_TOPIC)["kind"] == "empty"
        assert preview_payload(b'{"node_id": 7}', STATUS_TOPIC)["kind"] == "json"
        assert preview_payload(b"online", "mc/rdn/status/07")["kind"] == "text"


async def test_spy_streams_to_admins_and_keeps_reports_apart(hass: HomeAssistant):
    from custom_components import bug_buster as bb
    from custom_components.bug_buster import mqtt_spy

    with patch.object(mqtt_spy.mqtt, "async_subscribe", new_callable=AsyncMock) as subscribe:
        spy = mqtt_spy.MqttSpy(hass, "mc/#")
        await spy.start()
    on_message = subscribe.await_args.args[2]

    admin = MagicMock(user=MagicMock(is_admin=True), subscriptions={})
    guest = MagicMock(user=MagicMock(is_admin=False), subscriptions={})
    msg = {"id": 5, "type": f"{DOMAIN}/mqtt_subscribe"}
    bb.ws_mqtt_subscribe(hass, admin, msg)
    bb.ws_mqtt_subscribe(hass, guest, msg)
    assert guest.send_error.call_args[0][1] == "unauthorized"
    assert not guest.subscriptions

    on_message(MagicMock(topic="mc/rdn/status/07", payload=b"online", qos=1, retain=True))
    for _ in range(300):
        on_message(MagicMock(topic=STATUS_TOPIC, payload=_status(node_id=7), qos=0, retain=True))
    await hass.async_block_till_done()

    assert admin.send_message.call_count == 301
    assert admin.send_message.call_args[0][0]["event"]["message"] == "RdnStatus"
    guest.send_message.assert_not_called()
    snapshot = spy.snapshot()
    assert snapshot[0]["text"] == "online"
    assert len(snapshot) == 101

    admin.subscriptions[5]()
    on_message(MagicMock(topic="mc/rdn/status/07", payload=b"offline", qos=1, retain=True))
    await hass.async_block_till_done()
    assert admin.send_message.call_count == 301


@pytest.mark.asyncio
async def test_health_probe_uses_async_request(hass: HomeAssistant):
    from custom_components.bug_buster import health as health_mod
    from custom_components.bug_buster.const import HEALTH_KEYS

    mock_resp = MagicMock()
    mock_resp.status = 200
    mock_resp.release = MagicMock()

    with (
        patch.object(health_mod, "get_url", side_effect=lambda h, k: f"http://{k}.local"),
        patch.object(health_mod, "get_mcs_token", return_value="tok"),
        patch.object(health_mod, "async_request", new_callable=AsyncMock, return_value=mock_resp) as req,
    ):
        rows = await health_mod.probe_companions(hass)

    assert len(rows) == len(HEALTH_KEYS)
    assert all(r["ok"] for r in rows)
    assert req.await_count == len(HEALTH_KEYS)


@pytest.mark.asyncio
async def test_health_not_configured(hass: HomeAssistant):
    from custom_components.bug_buster import health as health_mod

    with (
        patch.object(health_mod, "get_url", return_value=""),
        patch.object(health_mod, "get_mcs_token", return_value=""),
        patch.object(health_mod, "async_request", new_callable=AsyncMock) as req,
    ):
        rows = await health_mod.probe_companions(hass)

    assert all(r["error"] == "not configured" for r in rows)
    req.assert_not_awaited()


@pytest.mark.asyncio
async def test_list_hosts_requires_admin(hass: HomeAssistant):
    from custom_components import bug_buster as bb

    connection = MagicMock()
    connection.user = MagicMock(is_admin=False)
    connection.send_error = MagicMock()
    msg = {"id": 1, "type": f"{DOMAIN}/list_hosts"}

    # Unwrap @async_response so we await the handler instead of scheduling a task.
    await bb.ws_list_hosts.__wrapped__(hass, connection, msg)
    connection.send_error.assert_called_once()
    assert connection.send_error.call_args[0][1] == "unauthorized"


@pytest.mark.asyncio
async def test_device_logs_requires_admin(hass: HomeAssistant):
    from custom_components import bug_buster as bb

    connection = MagicMock()
    connection.user = MagicMock(is_admin=False)
    connection.send_error = MagicMock()
    msg = {"id": 2, "type": f"{DOMAIN}/device_logs", "page": 1, "per_page": 20}

    await bb.ws_device_logs.__wrapped__(hass, connection, msg)
    connection.send_error.assert_called_once()
    assert connection.send_error.call_args[0][1] == "unauthorized"


@pytest.mark.asyncio
async def test_device_logs_ws_proxies_mcs(hass: HomeAssistant):
    from custom_components import bug_buster as bb

    sample = {
        "device_logs": [
            {
                "id": "d1",
                "device_mac": "aa:bb:cc:dd:ee:ff",
                "crash_number": 1,
                "uptime_ms": 1000,
                "received_at": "2026-01-01T00:00:00Z",
                "reset_reason": 3,
                "software_version": "1.0.0",
                "task_name": "main",
            }
        ],
        "pagination": {"page": 2, "per_page": 10},
    }
    connection = MagicMock()
    connection.user = MagicMock(is_admin=True)
    connection.send_result = MagicMock()
    msg = {"id": 3, "type": f"{DOMAIN}/device_logs", "page": 2, "per_page": 10}

    with patch(
        "custom_components.bug_buster.fetch_device_logs",
        new_callable=AsyncMock,
        return_value=sample,
    ) as fetch:
        await bb.ws_device_logs.__wrapped__(hass, connection, msg)

    fetch.assert_awaited_once_with(hass, page=2, per_page=10)
    connection.send_result.assert_called_once_with(3, sample)


@pytest.mark.asyncio
async def test_fetch_device_logs_uses_async_request(hass: HomeAssistant):
    from custom_components.bug_buster import device_logs as logs_mod

    mock_resp = MagicMock()
    mock_resp.status = 200
    mock_resp.json = AsyncMock(
        return_value={
            "device_logs": [{"id": "d1", "device_mac": "aa:bb:cc:dd:ee:ff"}],
            "pagination": {"page": 1, "per_page": 20},
        }
    )
    mock_resp.release = MagicMock()

    with (
        patch.object(logs_mod, "get_mcs_token", return_value="tok"),
        patch.object(
            logs_mod, "async_request", new_callable=AsyncMock, return_value=mock_resp
        ) as req,
    ):
        result = await logs_mod.fetch_device_logs(hass, page=1, per_page=20)

    assert result["device_logs"][0]["device_mac"] == "aa:bb:cc:dd:ee:ff"
    assert result["pagination"] == {"page": 1, "per_page": 20}
    assert "error" not in result
    req.assert_awaited_once()
    assert req.await_args.args[2] == "GET"
    assert req.await_args.args[3] == "/device-logs?page=1&per_page=20"
    assert req.await_args.kwargs["token"] == "tok"


@pytest.mark.asyncio
async def test_fetch_device_logs_missing_token(hass: HomeAssistant):
    from custom_components.bug_buster import device_logs as logs_mod

    with (
        patch.object(logs_mod, "get_mcs_token", return_value=""),
        patch.object(logs_mod, "async_request", new_callable=AsyncMock) as req,
    ):
        result = await logs_mod.fetch_device_logs(hass)

    assert result["device_logs"] == []
    assert "MCS token" in result["error"]
    req.assert_not_awaited()


@pytest.mark.asyncio
async def test_setup_entry_registers_client(hass: HomeAssistant):
    entry = MockConfigEntry(
        domain=DOMAIN,
        data={"verify_ssl": False, "mqtt_topic": "mc/#"},
        title="Bug Buster",
    )
    entry.add_to_hass(hass)

    with (
        patch(
            "custom_components.bug_buster._cc_proxmox",
            return_value=("https://192.168.1.1:8006", "pve", "hass@pve!mc", "uuid"),
        ),
        patch("custom_components.bug_buster.MqttSpy.start", new_callable=AsyncMock),
        patch(
            "custom_components.bug_buster.ProxmoxClient.list_guests",
            new_callable=AsyncMock,
            return_value=(
                [{"vmid": 100, "type": "lxc", "name": "mcs", "status": "running", "node": "pve"}],
                {"lxc": 1},
            ),
        ),
        patch(
            "custom_components.bug_buster.probe_companions",
            new_callable=AsyncMock,
            return_value=[],
        ),
    ):
        assert await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()

    data = hass.data[DOMAIN]
    assert data["client"] is not None
    assert 100 in data["hosts"]
    assert data["hosts"][100]["name"] == "mcs"
