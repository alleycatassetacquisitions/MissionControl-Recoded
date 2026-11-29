"""binary_sensor.data_pet_online — the DataPet server answers /health."""
from __future__ import annotations

from homeassistant.components.binary_sensor import BinarySensorDeviceClass, BinarySensorEntity
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.entity_platform import AddEntitiesCallback
from homeassistant.helpers.update_coordinator import CoordinatorEntity

from .const import DOMAIN


async def async_setup_entry(hass: HomeAssistant, entry: ConfigEntry, add: AddEntitiesCallback) -> None:
    add([DataPetOnline(hass.data[DOMAIN]["coordinator"], entry)])


class DataPetOnline(CoordinatorEntity, BinarySensorEntity):
    _attr_device_class = BinarySensorDeviceClass.CONNECTIVITY
    _attr_name = "DataPet online"
    _attr_has_entity_name = False

    def __init__(self, coordinator, entry: ConfigEntry) -> None:
        super().__init__(coordinator)
        self._attr_unique_id = f"{entry.entry_id}_online"
        self.entity_id = "binary_sensor.data_pet_online"

    @property
    def available(self) -> bool:
        return True  # offline is a state, not "unavailable"

    @property
    def is_on(self) -> bool:
        return bool(self.coordinator.last_update_success and self.coordinator.data)

    @property
    def extra_state_attributes(self) -> dict:
        health = (self.coordinator.data or {}).get("health") or {}
        return {
            "ruleset": (health.get("ruleset") or {}).get("name", ""),
            "ruleset_reason": health.get("ruleset_reason", ""),
            "mcs_reachable": health.get("mcs_reachable", False),
            "event_open": health.get("event_open", False),
        }
