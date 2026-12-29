"""Websocket commands for the Neon Grid panel."""
from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.components import network, websocket_api
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers import config_validation as cv

from .const import (
    DOMAIN,
    LOOK_MODES,
    WS_DELETE_CUE,
    WS_FIND_CURTAIN,
    WS_GET_STATE,
    WS_SAVE_CUE,
    WS_SAVE_CURTAIN,
    WS_SAVE_LOOK,
    WS_SET_BRIGHTNESS,
    WS_SET_FOLLOW,
)
from .govee import SCAN_ADDR, discover
from .grid import CUE_SCHEMA, CURTAIN_SCHEMA, LOOK_SCHEMA, PERCENT, NeonGrid


def _grid(hass: HomeAssistant, connection, msg) -> NeonGrid | None:
    grid = hass.data.get(DOMAIN, {}).get("grid")
    if grid is None:
        connection.send_error(msg["id"], "not_loaded", "Neon Grid is not set up")
    return grid


@websocket_api.websocket_command({vol.Required("type"): WS_GET_STATE})
@callback
def ws_get_state(hass: HomeAssistant, connection, msg) -> None:
    if grid := _grid(hass, connection, msg):
        connection.send_result(msg["id"], grid.snapshot())


def _save_command(schema: dict, save):
    """A command that changes something and answers with the new state."""

    @websocket_api.websocket_command(schema)
    @websocket_api.async_response
    async def handler(hass: HomeAssistant, connection, msg: dict[str, Any]) -> None:
        if grid := _grid(hass, connection, msg):
            await save(grid, msg)
            connection.send_result(msg["id"], grid.snapshot())

    return handler


@websocket_api.websocket_command({vol.Required("type"): WS_FIND_CURTAIN})
@websocket_api.async_response
async def ws_find_curtain(hass: HomeAssistant, connection, msg) -> None:
    """Look for an H70B1 on the network."""
    local_ip = await network.async_get_source_ip(hass, target_ip=SCAN_ADDR[0])
    try:
        found = await hass.async_add_executor_job(discover, local_ip)
    except OSError as err:
        connection.send_error(
            msg["id"],
            "search_failed",
            f"Can't search, probably because another Govee integration is running ({err}). "
            "Enter the IP address instead.",
        )
        return
    connection.send_result(msg["id"], {"ip": found or ""})


COMMANDS = (
    ws_get_state,
    ws_find_curtain,
    _save_command(
        {
            vol.Required("type"): WS_SAVE_LOOK,
            vol.Required("mode"): vol.In(LOOK_MODES),
            vol.Required("look"): LOOK_SCHEMA,
        },
        lambda grid, msg: grid.async_save_look(msg["mode"], msg["look"]),
    ),
    _save_command(
        {
            vol.Required("type"): WS_SAVE_CUE,
            vol.Required("cue_id"): cv.slug,
            vol.Required("cue"): CUE_SCHEMA,
        },
        lambda grid, msg: grid.async_save_cue(msg["cue_id"], msg["cue"]),
    ),
    _save_command(
        {vol.Required("type"): WS_DELETE_CUE, vol.Required("cue_id"): cv.slug},
        lambda grid, msg: grid.async_delete_cue(msg["cue_id"]),
    ),
    _save_command(
        {vol.Required("type"): WS_SAVE_CURTAIN, vol.Required("curtain"): CURTAIN_SCHEMA},
        lambda grid, msg: grid.async_save_curtain(msg["curtain"]),
    ),
    _save_command(
        {vol.Required("type"): WS_SET_BRIGHTNESS, vol.Required("brightness"): PERCENT},
        lambda grid, msg: grid.async_set_brightness(msg["brightness"]),
    ),
    _save_command(
        {
            vol.Required("type"): WS_SET_FOLLOW,
            vol.Required("device_id"): cv.string,
            vol.Required("follow"): cv.boolean,
        },
        lambda grid, msg: grid.async_set_follow(msg["device_id"], msg["follow"]),
    ),
)


@callback
def async_register(hass: HomeAssistant) -> None:
    for command in COMMANDS:
        websocket_api.async_register_command(hass, command)
