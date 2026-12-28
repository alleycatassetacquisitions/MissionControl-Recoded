"""Neon Grid in Home Assistant: modes, cues, strips, and what GBN and Game Master announce."""
from __future__ import annotations

from datetime import timedelta
from unittest.mock import AsyncMock, MagicMock, patch

import pytest
from homeassistant.core import HomeAssistant
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er
from homeassistant.util import dt as dt_util
from pytest_homeassistant_custom_component.common import (
    MockConfigEntry,
    async_fire_time_changed,
    async_mock_service,
)

from custom_components.gbn import const as gbn_const
from custom_components.game_master import const as gm_const
from custom_components.neon_grid import const, strips

MODE = const.MODE_ENTITY_ID


def add_strip(hass, name, *, segments=1, area=None, presets=("Party",), online=True):
    """Registry entries and states shaped like HA's WLED integration makes them."""
    entry = MockConfigEntry(domain="wled", title=name)
    entry.add_to_hass(hass)
    mac = name.lower()
    device = dr.async_get(hass).async_get_or_create(
        config_entry_id=entry.entry_id, identifiers={("wled", mac)}, name=name
    )
    if area:
        dr.async_get(hass).async_update_device(device.id, area_id=area)

    def entity(domain, unique_id, state, attrs):
        entity_id = er.async_get(hass).async_get_or_create(
            domain, "wled", unique_id, device_id=device.id, config_entry=entry,
            suggested_object_id=unique_id,
        ).entity_id
        hass.states.async_set(entity_id, state if online else "unavailable", attrs)
        return entity_id

    if segments > 1:
        entity("light", mac, "on", {})
    for n in range(segments):
        entity("light", f"{mac}_{n}", "on", {"effect_list": ["Solid", "Breathe", "Rainbow", "Chase"]})
        entity("select", f"{mac}_palette_{n}", "Lava", {"options": ["Default", "Lava"]})
    entity("select", f"{mac}_preset", "unknown", {"options": list(presets)})
    return device.id


@pytest.fixture
def calls(hass):
    return {
        "on": async_mock_service(hass, "light", "turn_on"),
        "off": async_mock_service(hass, "light", "turn_off"),
    }


@pytest.fixture
async def grid(hass: HomeAssistant, calls):
    entry = MockConfigEntry(domain=const.DOMAIN, data={})
    entry.add_to_hass(hass)
    assert await hass.config_entries.async_setup(entry.entry_id)
    await hass.async_block_till_done()
    # Setting up the select platform registers the real service; replace it for WLED calls.
    calls["select"] = async_mock_service(hass, "select", "select_option")
    yield hass.data[const.DOMAIN]["grid"]
    await hass.config_entries.async_unload(entry.entry_id)


async def set_mode(hass, mode):
    await hass.services.async_call("neon_grid", "set_mode", {"mode": mode}, blocking=True)
    await settle(hass)


async def settle(hass):
    await hass.async_block_till_done(wait_background_tasks=False)
    for _ in range(20):
        await hass.async_block_till_done()


async def play(hass, cue, **data):
    result = await hass.services.async_call(
        "neon_grid", "play_cue", {"cue": cue, **data}, blocking=True, return_response=True
    )
    await settle(hass)
    return result["played"]


def test_names_match_the_apps_that_announce():
    assert const.EVENT_POSTER_CREATED == gbn_const.EVENT_POSTER_CREATED
    assert const.POSTERS_UNIQUE_ID == gbn_const.POSTERS_UNIQUE_ID
    assert const.POSTERS_ENTITY_ID == gbn_const.POSTERS_ENTITY_ID
    assert const.EVENT_SCORING_CHANGED == gm_const.EVENT_SCORING_CHANGED
    assert gbn_const.EVENT_ACTIVE_CHANGED == gm_const.EVENT_ACTIVE_CHANGED


async def test_starts_in_manual_and_touches_nothing(hass, calls, grid):
    add_strip(hass, "Bar")
    await settle(hass)
    assert hass.states.get(MODE).state == "manual"
    assert not await play(hass, "poster_created", force=True)
    assert not calls["on"] and not calls["off"]


async def test_mode_drives_every_strip(hass, calls, grid):
    for n in range(30):
        add_strip(hass, f"Strip{n}")
    await set_mode(hass, "normal")
    assert hass.states.get(MODE).state == "normal"
    assert len(calls["on"]) == 30
    data = calls["on"][0].data
    assert data["effect"] == "Rainbow" and data["brightness"] == round(255 * 0.6)
    assert {c.data["option"] for c in calls["select"]} == {"Default"}
    await set_mode(hass, "off")
    assert len(calls["off"]) == 30


async def test_segments_keep_their_balance_and_the_main_light_dims(hass, calls, grid):
    add_strip(hass, "Stage", segments=2)
    await set_mode(hass, "normal")
    segments, main = calls["on"]
    assert segments.data["entity_id"] == ["light.stage_0", "light.stage_1"]
    assert "brightness" not in segments.data
    assert main.data["entity_id"] == "light.stage" and "effect" not in main.data


async def test_offline_strip_is_skipped_and_catches_up_when_it_returns(hass, calls, grid):
    add_strip(hass, "Door", online=False)
    await set_mode(hass, "normal")
    assert not calls["on"]
    with patch("custom_components.neon_grid.grid.SETTLE_S", 0):
        hass.states.async_set("light.door_0", "on", {"effect_list": ["Rainbow"]})
        await settle(hass)
    assert calls["on"][0].data["effect"] == "Rainbow"


async def test_unfollowed_strip_is_left_alone(hass, calls, grid):
    device = add_strip(hass, "Office")
    await grid.async_set_follow(device, False)
    await set_mode(hass, "normal")
    assert not calls["on"]


async def test_preset_wins_where_the_controller_has_it(hass, calls, grid):
    add_strip(hass, "A")
    add_strip(hass, "B", presets=("Other",))
    look = {**grid.data["looks"]["normal"], "preset": "Party"}
    await grid.async_save_look("normal", look)
    await set_mode(hass, "normal")
    assert [c.data["entity_id"] for c in calls["on"]] == [["light.b_0"]]
    assert "Party" in {c.data["option"] for c in calls["select"]}


async def test_cue_plays_then_the_mode_comes_back(hass, calls, grid):
    add_strip(hass, "Bar")
    await set_mode(hass, "poster")
    cue = {**grid.data["cues"]["poster_created"], "seconds": 0.01}
    grid.data["cues"]["poster_created"] = cue
    calls["on"].clear()
    hass.bus.async_fire("gbn_poster_created", {"count": 5})
    await settle(hass)
    import asyncio

    await asyncio.sleep(0.1)
    await settle(hass)
    assert [c.data["effect"] for c in calls["on"]] == ["Chase", "Breathe"]
    assert grid.posters == 5


async def test_cue_respects_mode_area_and_name(hass, calls, grid):
    from homeassistant.helpers import area_registry as ar

    lobby = ar.async_get(hass).async_create("Lobby").id
    add_strip(hass, "Lobby1", area=lobby)
    add_strip(hass, "Bar")
    await set_mode(hass, "normal")
    calls["on"].clear()
    assert not await play(hass, "poster_created")
    assert not calls["on"]
    assert await play(hass, "poster_created", area_id=lobby, force=True)
    assert [c.data["entity_id"] for c in calls["on"]] == [["light.lobby1_0"]]
    with pytest.raises(ServiceValidationError):
        await play(hass, "nope")


async def test_scoring_plays_game_cues_only_in_game_mode(hass, calls, grid):
    with patch.object(grid, "play_cue", wraps=grid.play_cue) as spy:
        await set_mode(hass, "game")
        for enabled in (True, False):
            hass.bus.async_fire("game_master_scoring_changed", {"enabled": enabled})
            await settle(hass)
    assert [c.args[0] for c in spy.call_args_list] == ["game_live", "game_over"]


async def test_curtain_grows_and_bursts_on_a_poster(hass, calls, grid):
    with patch("custom_components.neon_grid.grid.Curtain") as device:
        await grid.async_save_curtain({**grid.data["curtain"], "ip": "10.0.0.9", "enabled": True})
        await set_mode(hass, "poster")
        device.assert_called_once_with("10.0.0.9")
        hass.bus.async_fire("gbn_poster_created", {"count": 7})
        await settle(hass)
        assert grid.curtain.posters == 7 and grid.curtain._cue == (255, 255, 255)
        await grid.async_save_curtain({**grid.data["curtain"], "enabled": False})
        assert grid.curtain is None
        device.return_value.close.assert_called_once()


async def test_settings_survive_a_restart(hass, calls, grid):
    await set_mode(hass, "poster")
    await grid.async_set_brightness(40)
    entry = hass.config_entries.async_entries(const.DOMAIN)[0]
    await hass.config_entries.async_reload(entry.entry_id)
    await hass.async_block_till_done()
    data = hass.data[const.DOMAIN]["grid"].data
    assert (data["mode"], data["brightness"]) == ("poster", 40)


async def test_panel_commands(hass, calls, grid, hass_ws_client):
    add_strip(hass, "Bar", segments=2)
    ws = await hass_ws_client(hass)

    async def ask(command, **data):
        await ws.send_json_auto_id({"type": f"neon_grid/{command}", **data})
        return await ws.receive_json()

    state = (await ask("get_state"))["result"]
    assert state["strips"][0]["online"] and "Rainbow" in state["effects"]
    assert "Party" in state["presets"] and "Default" in state["palettes"]

    cue = {**const.DEFAULTS["cues"]["poster_created"], "name": "Match won"}
    state = (await ask("save_cue", cue_id="match_won", cue=cue))["result"]
    assert "match_won" in {c["id"] for c in state["cues"]}
    await ask("delete_cue", cue_id="match_won")
    state = (await ask("delete_cue", cue_id="poster_created"))["result"]
    ids = {c["id"] for c in state["cues"]}
    assert "match_won" not in ids and "poster_created" in ids

    bad = {**const.DEFAULTS["curtain"], "ip": "not an ip"}
    assert not (await ask("save_curtain", curtain=bad))["success"]
    assert not (await ask("set_brightness", brightness=0))["success"]


# --- The whole way from the poster server -----------------------------------------


def poster(n, event="E1"):
    return {"id": f"p{n}", "player_id": f"p{n}", "name": f"P{n}", "role": "hunter", "event_id": event}


async def test_poster_on_the_gbn_server_reaches_the_lights(hass, calls, grid):
    posters = [poster(1), poster(2)]

    async def request(*_args, **_kwargs):
        return MagicMock(status=200, json=AsyncMock(return_value=list(posters)))

    entry = MockConfigEntry(domain="gbn", data={})
    entry.add_to_hass(hass)
    with patch("custom_components.gbn.posters.async_request", request), patch(
        "custom_components.gbn.register_http_views"
    ), patch.object(grid, "play_cue", wraps=grid.play_cue) as cue:
        assert await hass.config_entries.async_setup(entry.entry_id)
        await settle(hass)
        await hass.async_block_till_done(wait_background_tasks=True)
        assert hass.states.get("sensor.gbn_posters").state == "2"
        assert grid.posters == 2 and not cue.called  # posters that were already there
        posters.append(poster(3))
        async_fire_time_changed(hass, dt_util.utcnow() + timedelta(seconds=31))
        await hass.async_block_till_done(wait_background_tasks=True)
        assert hass.states.get("sensor.gbn_posters").state == "3"
        cue.assert_called_once_with("poster_created")
        assert grid.posters == 3
        assert await hass.config_entries.async_unload(entry.entry_id)


def test_strip_lookup_ignores_other_lights(hass):
    er.async_get(hass).async_get_or_create("light", "hue", "x_1")
    assert strips.find_strips(hass) == []
