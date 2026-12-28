"""Galactic Bounty Network — HA bridge for poster capture.

Design contracts:
  - Poster server URL from Core Configurator key ``gbn`` only.
  - Panel talks through ``/api/gbn/proxy`` — no LAN fetch.
  - Player roster comes from Registration / MCS, not GBN.
  - Poster count and new-poster event are published here for other apps (posters.py).
"""
from __future__ import annotations

import logging

from homeassistant.config_entries import SOURCE_IMPORT, ConfigEntry
from homeassistant.const import Platform
from homeassistant.core import Event, HomeAssistant
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers.typing import ConfigType

from .const import DOMAIN, EVENT_ACTIVE_CHANGED
from .http import register_http_views
from .posters import PosterCoordinator

_LOGGER = logging.getLogger(__name__)

PLATFORMS = [Platform.SENSOR]

CONFIG_SCHEMA = cv.empty_config_schema(DOMAIN)


async def async_setup(hass: HomeAssistant, config: ConfigType) -> bool:
    _LOGGER.info("Galactic Bounty Network: async_setup")
    register_http_views(hass)
    if DOMAIN in config and not hass.config_entries.async_entries(DOMAIN):
        hass.async_create_task(
            hass.config_entries.flow.async_init(
                DOMAIN, context={"source": SOURCE_IMPORT}, data={}
            )
        )
    return True


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    hass.data.setdefault(DOMAIN, {})
    hass.data[DOMAIN]["entry_id"] = entry.entry_id
    register_http_views(hass)

    coordinator = PosterCoordinator(hass, entry)
    hass.data[DOMAIN]["posters"] = coordinator

    async def _event_changed(_event: Event) -> None:
        await coordinator.async_event_changed()

    entry.async_on_unload(hass.bus.async_listen(EVENT_ACTIVE_CHANGED, _event_changed))
    await hass.config_entries.async_forward_entry_setups(entry, PLATFORMS)
    # In the background, so a slow poster server does not hold up startup.
    entry.async_create_background_task(hass, coordinator.async_refresh(), "gbn posters")
    _LOGGER.info("Galactic Bounty Network: entry loaded")
    return True


async def async_unload_entry(hass: HomeAssistant, entry: ConfigEntry) -> bool:
    unloaded = await hass.config_entries.async_unload_platforms(entry, PLATFORMS)
    if unloaded:
        hass.data.pop(DOMAIN, None)
    return unloaded
