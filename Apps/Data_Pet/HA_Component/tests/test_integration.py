"""DataPet HA integration: protobuf calls (via aioclient_mock), websocket, entities, config push."""
from __future__ import annotations

from unittest.mock import patch

import pytest
from homeassistant.core import HomeAssistant
from pytest_homeassistant_custom_component.common import MockConfigEntry, MockModule, mock_integration

from custom_components.data_pet import data_pet_pb2 as pb
from custom_components.data_pet.const import DOMAIN
from custom_components.shared_libraries import mcs_pb2

URL = "http://datapet.test:8730"
MCS = "http://mcs.test:8700"
PB = {"Content-Type": "application/protobuf"}
PLAYER = "0f8e2b9a-1c3d-4e5f-8a7b-6c5d4e3f2a1b"
import uuid as _uuid

EVENT = _uuid.UUID("6f1c2a7e-0000-4000-8000-000000000001")


def _pb(aioclient_mock, method, url, message, status=200):
    getattr(aioclient_mock, method)(url, content=message.SerializeToString(), headers=PB, status=status)


@pytest.fixture
def server(aioclient_mock):
    health = pb.Health(ok=True, ruleset=pb.RulesetInfo(name="neo-2027", version=1, active=True),
                       ruleset_reason="event", mcs_reachable=True, active_event_id=EVENT.bytes, event_open=True)
    _pb(aioclient_mock, "get", f"{URL}/health", health)
    _pb(aioclient_mock, "get", f"{URL}/admin/summary",
        pb.AdminSummary(creatures=3, hatched_today=1, by_stage={"baby": 2, "teen": 1}))
    aioclient_mock.post(f"{URL}/admin/config", status=204)
    return aioclient_mock


@pytest.fixture
async def loaded(hass: HomeAssistant, server):
    mock_integration(hass, MockModule("frontend"), built_in=True)
    hass.data["core_configurator"] = {"services": {
        "master_control_server": {"url": MCS, "extra": {"token": "mcs-token"}},
    }}
    entry = MockConfigEntry(domain=DOMAIN, unique_id=DOMAIN, data={"url": URL, "token": "admin-token"})
    entry.add_to_hass(hass)
    with patch("custom_components.data_pet._register_card") as card:
        assert await hass.config_entries.async_setup(entry.entry_id)
        await hass.async_block_till_done()
    card.assert_awaited_once()
    return entry


async def test_card_is_served_from_package_once():
    from pathlib import Path
    from unittest.mock import AsyncMock, MagicMock

    from custom_components.data_pet import _register_card

    hass = MagicMock()
    hass.data = {}
    hass.http.async_register_static_paths = AsyncMock()
    with patch("custom_components.data_pet.add_extra_js_url") as js:
        await _register_card(hass)
        await _register_card(hass)
    cfg = hass.http.async_register_static_paths.await_args.args[0][0]
    assert cfg.url_path == "/data_pet_static" and (Path(cfg.path) / "data-pet-card.js").is_file()
    js.assert_called_once_with(hass, "/data_pet_static/data-pet-card.js")


def _calls(aioclient_mock, path):
    return [c for c in aioclient_mock.mock_calls if str(c[1]).endswith(path)]


async def test_setup_entities_and_protobuf_headers(hass, loaded, server):
    online = hass.states.get("binary_sensor.data_pet_online")
    assert online.state == "on" and online.attributes["ruleset"] == "neo-2027"
    creatures = hass.states.get("sensor.data_pet_creatures")
    assert creatures.state == "3" and creatures.attributes["by_stage"] == {"baby": 2, "teen": 1}
    method, url, data, headers = _calls(server, "/admin/summary")[0][:4]
    assert headers["Accept"] == "application/protobuf" and headers["Authorization"] == "Bearer admin-token"


async def test_mcs_config_pushed_on_setup(hass, loaded, server):
    calls = _calls(server, "/admin/config")
    assert calls, "config push not sent"
    sent = pb.ServerConfig.FromString(calls[0][2])
    assert sent.mcs_url == MCS and sent.mcs_token == "mcs-token"


async def test_ws_health_and_offline(hass, loaded, server, hass_ws_client):
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "data_pet/health"})
    res = (await ws.receive_json())["result"]
    assert res["online"] and res["health"]["ruleset"]["name"] == "neo-2027"
    assert res["health"]["active_event_id"] == str(EVENT)

    server.clear_requests()
    server.get(f"{URL}/health", exc=TimeoutError())
    await ws.send_json({"id": 2, "type": "data_pet/health"})
    res = (await ws.receive_json())["result"]
    assert res["online"] is False and "unreachable" in res["detail"]


async def test_ws_lookup(hass, loaded, server, hass_ws_client):
    creature = pb.AdminCreature(
        creature=pb.CreatureView(player_id=_uuid.UUID(PLAYER).bytes, stage_id="teen", stage_label="TEEN",
                                 mood_key="happy", stats=[pb.StatView(id="fullness", label="FOOD", value=70, max=100)]),
        visits=4,
    )
    _pb(server, "get", f"{URL}/admin/creatures/{PLAYER}", creature)
    server.get(f"{URL}/admin/creatures/nobody", status=404, text="no creature")
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "data_pet/lookup", "player_id": PLAYER})
    res = (await ws.receive_json())["result"]
    assert res["has_pet"] and res["pet"]["visits"] == 4
    assert res["pet"]["creature"]["player_id"] == PLAYER
    assert res["pet"]["creature"]["stats"][0]["label"] == "FOOD"
    await ws.send_json({"id": 2, "type": "data_pet/lookup", "player_id": "nobody"})
    res = (await ws.receive_json())["result"]
    assert res == {"has_pet": False, "pet": None}


async def test_ws_players_from_mcs_roster(hass, loaded, server, hass_ws_client):
    roster = mcs_pb2.Roster(players=[
        mcs_pb2.Player(id="b", name="Zed", active=True),
        mcs_pb2.Player(id="a", name="ada", pdn_code="P1", active=True),
        mcs_pb2.Player(id="c", name="Gone", active=False),
    ])
    _pb(server, "get", f"{MCS}/players", roster)
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "data_pet/players"})
    res = (await ws.receive_json())["result"]
    assert [p["name"] for p in res["players"]] == ["ada", "Zed"]
    headers = _calls(server, "/players")[0][3]
    assert headers["Accept"] == "application/protobuf" and headers["Authorization"] == "Bearer mcs-token"


async def test_ws_ruleset_tools_and_report(hass, loaded, server, hass_ws_client):
    _pb(server, "get", f"{URL}/admin/rulesets", pb.RulesetList(rulesets=[
        pb.RulesetInfo(name="default", version=1), pb.RulesetInfo(name="neo-2027", version=1, active=True)]))
    _pb(server, "post", f"{URL}/admin/rulesets/copy", pb.RulesetInfo(name="neo-2028", version=1), status=201)
    _pb(server, "post", f"{URL}/admin/ruleset/reload",
        pb.RulesetInfo(name="neo-2027", version=2, active=True, errors=["stats.0.label: too long"]))
    _pb(server, "get", f"{URL}/admin/reports/actions",
        pb.ActionReport(total_actions=9, players=2, actions=[pb.ActionStat(action_id="feed", uses=5, refused=1)]))
    ws = await hass_ws_client(hass)

    await ws.send_json({"id": 1, "type": "data_pet/rulesets"})
    assert [r["active"] for r in (await ws.receive_json())["result"]["rulesets"]] == [False, True]

    await ws.send_json({"id": 2, "type": "data_pet/ruleset_copy", "from_name": "neo-2027", "to_name": " neo-2028 "})
    assert (await ws.receive_json())["result"]["name"] == "neo-2028"
    sent = pb.RulesetCopyRequest.FromString(_calls(server, "/admin/rulesets/copy")[0][2])
    assert (sent.from_name, sent.to_name) == ("neo-2027", "neo-2028")

    await ws.send_json({"id": 3, "type": "data_pet/ruleset_reload"})
    assert (await ws.receive_json())["result"]["errors"] == ["stats.0.label: too long"]

    await ws.send_json({"id": 4, "type": "data_pet/report"})
    res = (await ws.receive_json())["result"]
    assert res["total_actions"] == 9 and res["actions"][0]["refused"] == 1

    await ws.send_json({"id": 5, "type": "data_pet/report", "since": "not-a-date"})
    assert (await ws.receive_json())["error"]["code"] == "bad_since"


async def test_server_error_text_reaches_card(hass, loaded, server, hass_ws_client):
    server.post(f"{URL}/admin/rulesets/copy", status=409, text="ruleset 'neo-2028' already exists")
    ws = await hass_ws_client(hass)
    await ws.send_json({"id": 1, "type": "data_pet/ruleset_copy", "from_name": "a", "to_name": "neo-2028"})
    err = (await ws.receive_json())["error"]
    assert err["code"] == "data_pet_error" and "already exists" in err["message"]


async def test_core_configurator_key_wins_over_entry(hass, loaded, server):
    from custom_components.data_pet.api import DataPetApi

    hass.data["core_configurator"]["services"]["data_pet"] = {"url": "http://cc-url:1", "extra": {"token": "cc"}}
    api = DataPetApi(hass, loaded)
    assert api.base_url == "http://cc-url:1" and api.token == "cc"
