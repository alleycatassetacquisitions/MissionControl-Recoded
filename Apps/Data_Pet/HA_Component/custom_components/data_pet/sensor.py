"""sensor.data_pet_creatures — creatures hatched so far (from /admin/summary)."""
from __future__ import annotations

from homeassistant.components.sensor import SensorEntity, SensorStateClass
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, add: AddEntitiesCallback) -> None:
    add([DataPetCreatures(hass.data[DOMAIN]["coordinator"], entry)])


class DataPetCreatures(CoordinatorEntity, SensorEntity):
    _attr_name = "DataPet creatures"
    _attr_has_entity_name = False
    _attr_state_class = SensorStateClass.MEASUREMENT
    _attr_icon = "mdi:egg-easter"

    def __init__(self, coordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{entry.entry_id}_creatures"
        self.entity_id = "sensor.data_pet_creatures"

    @property
    def _summary(self) -> dict | None:
        return (self.coordinator.data or {}).get("summary")

    @property
    def available(self) -> bool:
        return super().available and self._summary is not None

    @property
    def native_value(self) -> int | None:
        return int(self._summary["creatures"]) if self._summary else None

    @property
    def extra_state_attributes(self) -> dict:
        s = self._summary or {}
        return {"hatched_today": s.get("hatched_today", 0), "by_stage": s.get("by_stage", {})}
