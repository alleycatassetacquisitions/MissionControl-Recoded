"""DataPet server calls — protobuf only (alleycat.data_pet.v1).

URL and admin token come from Core Configurator's `data_pet` key when it exists,
otherwise from this integration's config entry.
"""
from __future__ import annotations

import logging
from typing import Any

from aiohttp import ClientError, ClientTimeout
from google.protobuf import json_format
from google.protobuf.message import Message
from homeassistant.config_entries import ConfigEntry
from homeassistant.core import HomeAssistant
from homeassistant.helpers.aiohttp_client import async_get_clientsession

from custom_components.core_configurator.helpers import get_extra, get_url
from custom_components.shared_libraries.protobuf import PROTOBUF, PbResponse

from . import data_pet_pb2 as pb
from .const import CONF_TOKEN, CONF_URL, EXTRA_TOKEN, KEY_DATA_PET

_LOGGER = logging.getLogger(__name__)
_TIMEOUT = ClientTimeout(total=8)


class DataPetError(Exception):
    """A failed DataPet call; `code` is the websocket error code."""

    def __init__(self, code: str, message: str) -> None:
        super().__init__(message)
        self.code = code


def to_dict(message: Message) -> dict[str, Any]:
    return json_format.MessageToDict(
        message, preserving_proto_field_name=True, always_print_fields_with_no_presence=True
    )


def uuid_text(raw: bytes) -> str:
    import uuid

    return str(uuid.UUID(bytes=raw)) if len(raw) == 16 else raw.decode("utf-8", "replace")


class DataPetApi:
    def __init__(self, hass: HomeAssistant, entry: ConfigEntry) -> None:
        self.hass = hass
        self.entry = entry

    @property
    def base_url(self) -> str:
        return get_url(self.hass, KEY_DATA_PET) or str(self.entry.data.get(CONF_URL) or "").rstrip("/")

    @property
    def token(self) -> str:
        return get_extra(self.hass, KEY_DATA_PET, EXTRA_TOKEN, "") or str(self.entry.data.get(CONF_TOKEN) or "")

    async def call(self, method: str, path: str, message: Message | None = None, *, admin: bool = True) -> PbResponse:
        if not self.base_url:
            raise DataPetError("data_pet_unconfigured", "DataPet URL not set (Core Configurator or integration options)")
        headers = {"Accept": PROTOBUF}
        if admin:
            if not self.token:
                raise DataPetError("data_pet_token", "DataPet admin token not set")
            headers["Authorization"] = f"Bearer {self.token}"
        data = None
        if message is not None:
            headers["Content-Type"] = PROTOBUF
            data = message.SerializeToString()
        session = async_get_clientsession(self.hass)
        try:
            async with session.request(method, self.base_url + path, headers=headers, data=data,
                                       timeout=_TIMEOUT) as resp:
                return PbResponse(resp.status, await resp.read(), resp.headers.get("Content-Type", ""))
        except (ClientError, TimeoutError) as err:
            raise DataPetError("data_pet_unreachable", f"DataPet unreachable: {err}") from err

    async def call_pb(self, method: str, path: str, response_type, message: Message | None = None,
                      *, admin: bool = True):
        resp = await self.call(method, path, message, admin=admin)
        if not resp.ok:
            raise DataPetError("data_pet_error", resp.error_detail() or f"DataPet returned HTTP {resp.status}")
        try:
            return resp.decode(response_type)
        except ValueError as err:
            raise DataPetError("bad_response", str(err)) from err

    # ---- typed calls ----

    async def health(self) -> pb.Health:
        return await self.call_pb("GET", "/health", pb.Health, admin=False)

    async def summary(self) -> pb.AdminSummary:
        return await self.call_pb("GET", "/admin/summary", pb.AdminSummary)

    async def creature(self, player_id: str) -> pb.AdminCreature | None:
        resp = await self.call("GET", f"/admin/creatures/{player_id}")
        if resp.status == 404:
            return None
        if not resp.ok:
            raise DataPetError("data_pet_error", resp.error_detail() or f"DataPet returned HTTP {resp.status}")
        return resp.decode(pb.AdminCreature)

    async def delete_creature(self, player_id: str) -> bool:
        resp = await self.call("DELETE", f"/admin/creatures/{player_id}")
        if resp.status == 404:
            return False
        if not resp.ok:
            raise DataPetError("data_pet_error", resp.error_detail() or f"DataPet returned HTTP {resp.status}")
        return True

    async def rulesets(self) -> pb.RulesetList:
        return await self.call_pb("GET", "/admin/rulesets", pb.RulesetList)

    async def ruleset_copy(self, from_name: str, to_name: str) -> pb.RulesetInfo:
        return await self.call_pb("POST", "/admin/rulesets/copy", pb.RulesetInfo,
                                  pb.RulesetCopyRequest(from_name=from_name, to_name=to_name))

    async def ruleset_reload(self) -> pb.RulesetInfo:
        return await self.call_pb("POST", "/admin/ruleset/reload", pb.RulesetInfo)

    async def report(self, since_unix_ms: int = 0) -> pb.ActionReport:
        path = "/admin/reports/actions" + (f"?since_unix_ms={since_unix_ms}" if since_unix_ms else "")
        return await self.call_pb("GET", path, pb.ActionReport)

    async def push_config(self, mcs_url: str, mcs_token: str) -> None:
        resp = await self.call("POST", "/admin/config", pb.ServerConfig(mcs_url=mcs_url, mcs_token=mcs_token))
        if not resp.ok:
            raise DataPetError("data_pet_error", resp.error_detail() or f"DataPet returned HTTP {resp.status}")
