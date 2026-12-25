"""Plain protobuf over HTTP for HA integrations talking to Mission Control servers.

Bare proto3 bodies with Content-Type/Accept application/protobuf, through the
same Core Configurator-resolved session as `http.async_request`. Error bodies
are plain text. The integration converts to/from its websocket (JSON) shape.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import TypeVar

from google.protobuf.message import DecodeError, Message
from homeassistant.core import HomeAssistant

from .http import async_request

PROTOBUF = "application/protobuf"
M = TypeVar("M", bound=Message)


@dataclass(frozen=True)
class PbResponse:
    status: int     # 0 = no URL configured or transport failure
    body: bytes
    content_type: str = ""

    @property
    def ok(self) -> bool:
        return 200 <= self.status < 300

    def text(self) -> str:
        return self.body.decode("utf-8", errors="replace").strip()

    def decode(self, message_type: type[M]) -> M:
        """Decode a 2xx protobuf body. Raises ValueError on a non-protobuf or bad body."""
        if self.content_type.split(";")[0].strip() != PROTOBUF:
            raise ValueError(f"expected {PROTOBUF}, got {self.content_type or 'no content type'}")
        msg = message_type()
        try:
            msg.ParseFromString(self.body)
        except DecodeError as err:
            raise ValueError(f"bad {message_type.DESCRIPTOR.full_name}: {err}") from err
        return msg

    def error_detail(self) -> str:
        """Plain-text detail from an error body; FastAPI JSON `detail` is unwrapped."""
        text = self.text()
        if text.startswith("{") and '"detail"' in text:
            import json

            try:
                detail = json.loads(text).get("detail")
                if isinstance(detail, str):
                    return detail
            except ValueError:
                pass
        return text


async def async_request_pb(
    hass: HomeAssistant,
    service_key: str,
    method: str,
    path: str,
    *,
    token: str | None = None,
    message: Message | None = None,
) -> PbResponse:
    headers = {"Accept": PROTOBUF}
    data = None
    if message is not None:
        headers["Content-Type"] = PROTOBUF
        data = message.SerializeToString()
    response = await async_request(
        hass, service_key, method, path, token=token, headers=headers, data=data
    )
    if response is None:
        return PbResponse(0, b"")
    try:
        body = await response.read()
        return PbResponse(response.status, body, response.headers.get("Content-Type", ""))
    finally:
        response.release()
