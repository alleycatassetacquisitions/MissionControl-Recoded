"""Neon Grid — LED strips and the curtain light.

Design contracts:
  - WLED controllers belong to Home Assistant's WLED integration; Neon Grid only calls its entities.
  - Neon Grid is the only thing that draws on the Govee curtain.
  - Other apps announce facts (new poster, scoring live). What the lights do about it is decided here.
  - Other apps can also ask directly: neon_grid.set_mode and neon_grid.play_cue.
"""
from __future__ import annotations

import voluptuous as vol

from homeassistant.config_entries import SOURCE_IMPORT, ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import (
    HomeAssistant,
    ServiceCall,
    ServiceResponse,
    SupportsResponse,
)
from homeassistant.exceptions import ServiceValidationError
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType

from .const import (
    DOMAIN,
    MODES,
    SERVICE_PLAY_CUE,
    SERVICE_REHEARSE,
    SERVICE_SET_MODE,
)
from .grid import NeonGrid
from .websocket import async_register as async_register_ws

PLATFORMS = [Platform.SELECT]

CONFIG_SCHEMA = cv.empty_config_schema(DOMAIN)


def _grid(hass: HomeAssistant) -> NeonGrid:
    grid = hass.data.get(DOMAIN, {}).get("grid")
    if grid is None:
        raise ServiceValidationError("Neon Grid is not set up")
    return grid


def _register_services(hass: HomeAssistant) -> None:
    async def _set_mode(call: ServiceCall) -> None:
        await _grid(hass).async_set_mode(call.data["mode"])

    async def _play_cue(call: ServiceCall) -> ServiceResponse:
        grid, cue = _grid(hass), call.data["cue"]
        if cue not in grid.data["cues"]:
            raise ServiceValidationError(f"Neon Grid has no cue called {cue}")
        return {"played": grid.play_cue(cue, call.data["area_id"], call.data["force"])}

    async def _rehearse(call: ServiceCall) -> None:
        grid = _grid(hass)
        if grid.curtain is None:
            raise ServiceValidationError("Turn the curtain on in Neon Grid first")
        grid.curtain.rehearse()

    hass.services.async_register(
        DOMAIN, SERVICE_SET_MODE, _set_mode, vol.Schema({vol.Required("mode"): vol.In(MODES)})
    )
    hass.services.async_register(
        DOMAIN,
        SERVICE_PLAY_CUE,
        _play_cue,
        vol.Schema(
            {
                vol.Required("cue"): cv.slug,
                vol.Optional("area_id", default=""): cv.string,
                vol.Optional("force", default=False): cv.boolean,
            }
        ),
        supports_response=SupportsResponse.OPTIONAL,
    )
    hass.services.async_register(DOMAIN, SERVICE_REHEARSE, _rehearse, vol.Schema({}))


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    _register_services(hass)
    async_register_ws(hass)
    if DOMAIN in config and not hass.config_entries.async_entries(DOMAIN):
        hass.async_create_task(
            hass.config_entries.flow.async_init(DOMAIN, context={"source": SOURCE_IMPORT}, data={})
        )
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    grid = NeonGrid(hass, entry)
    await grid.async_start()
    hass.data.setdefault(DOMAIN, {})["grid"] = grid
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    unloaded = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unloaded:
        await hass.data[DOMAIN].pop("grid").async_stop()
    return unloaded
