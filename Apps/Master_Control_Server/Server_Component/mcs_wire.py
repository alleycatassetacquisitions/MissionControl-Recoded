"""Protobuf on the MCS HTTP surface (alleycat.mcs.v1, docs/mcs.proto).

Endpoints answer protobuf when the caller sends `Accept: application/protobuf`
and read protobuf bodies sent with `Content-Type: application/protobuf`.
Otherwise they keep their JSON shape, so callers can move over one at a time.
Conversions go through json_format, so JSON and protobuf field names match.
"""
from __future__ import annotations

from typing import Any, TypeVar

from fastapi import HTTPException, Request, status
from fastapi.responses import Response
from google.protobuf import json_format
from google.protobuf.message import DecodeError, Message

from mcs_pb import pb

PROTOBUF = "application/protobuf"
M = TypeVar("M", bound=Message)


def wants_protobuf(request: Request) -> bool:
    return PROTOBUF in request.headers.get("accept", "")


def sends_protobuf(request: Request) -> bool:
    return request.headers.get("content-type", "").split(";")[0].strip() == PROTOBUF


def protobuf_response(message: Message, status_code: int = 200) -> Response:
    return Response(
        message.SerializeToString(deterministic=True), status_code=status_code, media_type=PROTOBUF
    )


async def read_protobuf(request: Request, message_type: type[M]) -> M:
    msg = message_type()
    try:
        msg.ParseFromString(await request.body())
    except DecodeError as err:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            f"Body is not a valid {message_type.DESCRIPTOR.full_name}: {err}",
        ) from err
    return msg


def from_dict(data: dict[str, Any] | None, message_type: type[M]) -> M:
    msg = message_type()
    if data:
        try:
            json_format.ParseDict(data, msg, ignore_unknown_fields=True)
        except json_format.ParseError as err:
            raise HTTPException(422, str(err)) from err
    return msg


def to_dict(message: Message) -> dict[str, Any]:
    return json_format.MessageToDict(
        message, preserving_proto_field_name=True, always_print_fields_with_no_presence=True
    )


def details_patch_from_json(data: dict[str, Any] | None) -> pb.EventDetailsPatch:
    """JSON patches may send `schedule` as a plain list; wrap it for the proto shape."""
    if data and isinstance(data.get("schedule"), list):
        data = {**data, "schedule": {"days": data["schedule"]}}
    return from_dict(data, pb.EventDetailsPatch)


def event_pb(event: dict[str, Any], details: pb.EventDetails | None) -> pb.Event:
    msg = from_dict({k: v for k, v in event.items() if k != "details"}, pb.Event)
    if details is not None:
        msg.details.CopyFrom(details)
    return msg


def player_pb(player: dict[str, Any]) -> pb.Player:
    return from_dict(player, pb.Player)
