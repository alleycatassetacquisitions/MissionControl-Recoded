"""The Neon Grid mode as an entity, for dashboards and automations."""
from __future__ import annotations

from homeassistant.components.select import SelectEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.dispatcher import async_dispatcher_connect
from homeassistant.helpers.entity_platform import AddEntitiesCallback

from .const import DOMAIN, MODE_ENTITY_ID, MODE_UNIQUE_ID, MODES, SIGNAL_UPDATED
from .grid import NeonGrid


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    async_add_entities([NeonGridMode(hass.data[DOMAIN]["grid"])])


class NeonGridMode(SelectEntity):
    _attr_name = "Neon Grid Mode"
    _attr_unique_id = MODE_UNIQUE_ID
    _attr_options = MODES
    _attr_icon = "mdi:led-strip-variant"
    _attr_should_poll = False

    def __init__(self, grid: NeonGrid) -> None:
        self._grid = grid
        self.entity_id = MODE_ENTITY_ID

    @property
    def current_option(self) -> str:
        return self._grid.data["mode"]

    async def async_select_option(self, option: str) -> None:
        await self._grid.async_set_mode(option)

    async def async_added_to_hass(self) -> None:
        self.async_on_remove(
            async_dispatcher_connect(self.hass, SIGNAL_UPDATED, self.async_write_ha_state)
        )
