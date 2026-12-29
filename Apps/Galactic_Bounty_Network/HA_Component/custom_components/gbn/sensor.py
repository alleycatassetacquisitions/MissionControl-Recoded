"""Poster count for the active Event."""
from __future__ import annotations

from typing import Any

from homeassistant.components.sensor import SensorEntity, SensorStateClass
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN, POSTERS_ENTITY_ID, POSTERS_UNIQUE_ID
from .posters import PosterCoordinator


async def async_setup_entry(
    hass: HomeAssistant, entry: ConfigEntry, async_add_entities: AddEntitiesCallback
) -> None:
    async_add_entities([PosterCountSensor(hass.data[DOMAIN]["posters"])])


class PosterCountSensor(CoordinatorEntity[PosterCoordinator], SensorEntity):
    _attr_name = "GBN Posters"
    _attr_unique_id = POSTERS_UNIQUE_ID
    _attr_native_unit_of_measurement = "posters"
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_icon = "mdi:image-multiple"

    def __init__(self, coordinator: PosterCoordinator) -> None:
        super().__init__(coordinator)
        self.entity_id = POSTERS_ENTITY_ID

    @property
    def native_value(self) -> int | None:
        return (self.coordinator.data or {}).get("count")

    @property
    def extra_state_attributes(self) -> dict[str, Any]:
        return {"event_id": (self.coordinator.data or {}).get("event_id", "")}
