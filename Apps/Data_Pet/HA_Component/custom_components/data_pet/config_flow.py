"""Config flow for DataPet — single instance; URL/token optional (Core Configurator wins)."""
from __future__ import annotations

from typing import Any

import voluptuous as vol

from homeassistant.config_entries import ConfigFlow, ConfigFlowResult

from .const import CONF_TOKEN, CONF_URL, DOMAIN


class DataPetConfigFlow(ConfigFlow, domain=DOMAIN):
    VERSION = 1

    async def async_step_user(self, user_input: dict[str, Any] | None = None) -> ConfigFlowResult:
        if self._async_current_entries():
            return self.async_abort(reason="single_instance_allowed")
        if user_input is not None:
            await self.async_set_unique_id(DOMAIN)
            self._abort_if_unique_id_configured()
            data = {
                CONF_URL: str(user_input.get(CONF_URL) or "").strip().rstrip("/"),
                CONF_TOKEN: str(user_input.get(CONF_TOKEN) or "").strip(),
            }
            return self.async_create_entry(title="DataPet", data=data)
        return self.async_show_form(
            step_id="user",
            data_schema=vol.Schema({vol.Optional(CONF_URL, default=""): str, vol.Optional(CONF_TOKEN, default=""): str}),
        )
