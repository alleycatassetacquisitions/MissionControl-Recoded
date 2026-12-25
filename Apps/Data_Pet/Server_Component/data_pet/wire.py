"""Plain protobuf over HTTP (D6): bare proto3 bodies, application/protobuf both ways.

Matches pdn's alleycat-server <-> Central convention: no prefix, no envelope,
HTTP status for success/failure, plain-text error bodies.
"""
from __future__ import annotations

from typing import Callable, TypeVar

from fastapi import HTTPException, Request, status
from fastapi.responses import PlainTextResponse, Response
from google.protobuf.message import DecodeError, Message
from starlette.exceptions import HTTPException as StarletteHTTPException

PROTOBUF = "application/protobuf"

M = TypeVar("M", bound=Message)


class ProtobufResponse(Response):
    media_type = PROTOBUF

    def __init__(self, message: Message, status_code: int = 200) -> None:
        super().__init__(
            content=message.SerializeToString(deterministic=True),
            status_code=status_code,
        )


def body(message_type: type[M]) -> Callable[[Request], M]:
    """FastAPI dependency that decodes the request body as `message_type`."""

    async def _decode(request: Request) -> M:
        content_type = request.headers.get("content-type", "").split(";")[0].strip()
        if content_type != PROTOBUF:
            raise HTTPException(
                status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                f"Content-Type must be {PROTOBUF}.",
            )
        msg = message_type()
        try:
            msg.ParseFromString(await request.body())
        except DecodeError as err:
            raise HTTPException(
                status.HTTP_400_BAD_REQUEST,
                f"Body is not a valid {message_type.DESCRIPTOR.full_name}: {err}",
            ) from err
        return msg

    return _decode


async def plain_text_http_error(_: Request, exc: StarletteHTTPException) -> PlainTextResponse:
    return PlainTextResponse(
        str(exc.detail), status_code=exc.status_code, headers=exc.headers
    )
