"""Protobuf decoding for the MQTT spy.

Most fabric protobuf carries no type marker, so the topic says which message a
payload is. Topics: Docs/MQTT Communication Principles.md. Schemas:
shared_libraries.mc_codec.
"""
from __future__ import annotations

import json
import re
from typing import Any

from custom_components.shared_libraries.mc_codec import (
    _SCHEMAS,
    ACTION_TO_MESSAGE,
    WIRE_MAGIC,
    _decode_varint,
    _read_length_delimited,
    decode_message,
)

# Topics whose payload is protobuf, with or without the MC\x01 prefix.
_PROTOBUF_TOPICS = (
    (re.compile(r"mc/(?:rdn|ldn)/status/[^/]+/pb"), "RdnStatus"),
    (re.compile(r"mc/(?:rdn|ldn)/desired/device/[^/]+/config"), "RdnConfig"),
    (re.compile(r"mc/ldn/registration/[^/]+/scan"), "BandScan"),
    (re.compile(r"mc/ldn/registration/[^/]+/result"), "RegistrationResult"),
    (re.compile(r"mc/ldn/cmd/device/[^/]+/registration"), "RegistrationApply"),
)
# Commands that are JSON unless the payload starts with the MC\x01 prefix.
_COMMAND_TOPIC = re.compile(r"mc/(?:dnn|tv)/cmd/(?:all|(?:device|broadcast)/[^/]+)/([^/]+)")

# Longer bytes fields are cut in the decoded view; the raw hex has them whole.
_BYTES_SHOWN = 32


def is_status_report(topic: str) -> bool:
    """True for the reports every RDN and LDN repeats every few seconds."""
    return _PROTOBUF_TOPICS[0][0].fullmatch(topic) is not None


def message_for(topic: str, raw: bytes) -> str | None:
    """The protobuf message ``raw`` should be, or None if it is not protobuf."""
    if not raw:
        return None
    if raw.startswith(WIRE_MAGIC):
        command = _COMMAND_TOPIC.fullmatch(topic)
        if command:
            return ACTION_TO_MESSAGE.get(command[1])
    for pattern, message in _PROTOBUF_TOPICS:
        if pattern.fullmatch(topic):
            # No message here can start with "{": it would be a protobuf group.
            return None if raw.startswith(b"{") else message
    return None


def decode_protobuf(raw: bytes, message: str) -> dict[str, Any]:
    """Decode ``raw`` for display. Raises ValueError if it is not ``message``."""
    body = raw.removeprefix(WIRE_MAGIC)
    # First, because it also rejects wire types that the codec stops at silently.
    unknown = _unknown_fields(body, message)
    fields = decode_message(WIRE_MAGIC + body, message, fill_defaults=True)
    for key, wire_type in _SCHEMAS[message].values():
        if wire_type == "bytes" and len(fields[key]) > _BYTES_SHOWN * 2:
            size = len(fields[key]) // 2
            fields[key] = f"{fields[key][: _BYTES_SHOWN * 2]}… ({size} bytes)"
    return {
        "message": message,
        "text": json.dumps(fields, indent=2, ensure_ascii=False),
        "unknown": unknown,
    }


def _unknown_fields(buf: bytes, message: str, path: str = "") -> list[str]:
    """Describe the fields in ``buf`` that our copy of the schema does not have."""
    schema = _SCHEMAS[message]
    found: list[str] = []
    idx = 0
    while idx < len(buf):
        key, idx = _decode_varint(buf, idx)
        number, wire_type = key >> 3, key & 0x07
        if wire_type == 0:
            value, idx = _decode_varint(buf, idx)
        elif wire_type == 2:
            value, idx = _read_length_delimited(buf, idx)
        elif wire_type in (1, 5):
            end = idx + (8 if wire_type == 1 else 4)
            if end > len(buf):
                raise ValueError("truncated fixed-size field")
            value, idx = buf[idx:end], end
        else:
            raise ValueError(f"unsupported wire type {wire_type}")
        if number not in schema:
            if isinstance(value, bytes):
                shown = value[:_BYTES_SHOWN].hex() + ("…" if len(value) > _BYTES_SHOWN else "")
                value = f"{len(value)} bytes {shown}".rstrip()
            found.append(f"{path}{number} = {value}")
            continue
        name, field_type = schema[number]
        if field_type.startswith("message:") and wire_type == 2:
            found += _unknown_fields(value, field_type[8:], f"{path}{name}.")
    return found
