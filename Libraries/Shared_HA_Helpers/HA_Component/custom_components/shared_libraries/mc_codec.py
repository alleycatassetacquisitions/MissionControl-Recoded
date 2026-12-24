"""Mission Control MQTT payload codec — protobuf schema + dual-read wire.

Field numbers match Apps/*/docs/*.proto (SoR). Wire formats:

* JSON (default publish): UTF-8 object, first byte ``{``
* Protobuf v1: ``b\"MC\\x01\"`` + proto3 binary (empty messages allowed)

Decode accepts either. Encode defaults to JSON so FDN firmware that still
expects JSON keeps working; set ``wire=\"protobuf\"`` for binary publish.
"""
from __future__ import annotations

import json
import struct
from typing import Any, Literal

WireFormat = Literal["json", "protobuf"]

WIRE_MAGIC = b"MC\x01"

# name -> {field_number: (json_key, wire_type)}
# wire_type: string | int32 | int64 | sint32 | bool | uint32 | uint64 |
#   bytes (hex string in the dict) | enum:<name>
# Decode-only (device → HA reports): repeated_uint32 | message:<name>
_SCHEMAS: dict[str, dict[int, tuple[str, str]]] = {
    "PageCmd": {
        1: ("text", "string"),
        2: ("duration", "int32"),
        3: ("scroll", "bool"),
        4: ("player_id", "string"),
        5: ("role", "string"),
        6: ("neocorp", "string"),
        7: ("id", "string"),
    },
    "LedCmd": {
        1: ("state", "bool"),
        2: ("brightness", "int32"),
        3: ("r", "int32"),
        4: ("g", "int32"),
        5: ("b", "int32"),
        6: ("effect", "string"),
    },
    "HapticCmd": {
        1: ("pattern", "string"),
        2: ("intensity", "int32"),
        3: ("duration_ms", "int32"),
        4: ("repeat", "int32"),
    },
    "PlayCmd": {},
    "StopCmd": {},
    "ReloadPlaylistCmd": {},
    "InterruptCmd": {1: ("file_url", "string")},
    "SetVolumeCmd": {1: ("volume", "int32")},
    # RDN → HA. SoR is the firmware repo's rdn-status.proto; see the copy in
    # Apps/Data_Node_Nexus/docs/rdn_status.proto.
    "RdnStatus": {
        1: ("node_id", "uint32"),
        2: ("mac", "bytes"),
        3: ("firmware", "string"),
        4: ("uptime_s", "uint32"),
        5: ("boot_count", "uint32"),
        10: ("role", "enum:RdnStatus.Role"),
        11: ("wired", "bool"),
        12: ("has_route", "bool"),
        13: ("depth", "uint32"),
        14: ("parent_id", "uint32"),
        15: ("parent_rssi", "sint32"),
        16: ("child_count", "uint32"),
        17: ("path", "repeated_uint32"),
        18: ("frozen", "bool"),
        19: ("pinned_parent", "uint32"),
        30: ("route_epoch", "uint32"),
        31: ("parent_losses", "uint32"),
        32: ("loss_causes", "message:RdnStatus.LossCauses"),
        33: ("join_failures", "uint32"),
        34: ("beats_sent", "uint32"),
        35: ("beats_refused", "uint32"),
        36: ("broker_sessions", "uint32"),
        40: ("free_heap", "uint32"),
        41: ("parent_gap_ms", "uint32"),
        42: ("loop_stall_ms", "uint32"),
        50: ("registry_size", "uint32"),
        51: ("records", "message:RdnStatus.RecordCounters"),
        60: ("load", "message:RdnStatus.Load"),
        70: ("config_version", "uint32"),
        80: ("time_synced", "bool"),
        81: ("time_sync_age_s", "uint32"),
        82: ("utc_ms", "uint64"),
    },
    "RdnStatus.LossCauses": {
        1: ("link", "uint32"),
        2: ("silence", "uint32"),
        3: ("route", "uint32"),
        4: ("loop", "uint32"),
    },
    "RdnStatus.RecordCounters": {
        1: ("forwarded", "uint32"),
        2: ("dropped_unknown_sender", "uint32"),
        3: ("dropped_offline", "uint32"),
    },
    "RdnStatus.Load": {
        1: ("devices_heard", "uint32"),
        2: ("devices_by_signal", "repeated_uint32"),
        10: ("field_frames_rx", "uint32"),
        11: ("field_frames_tx", "uint32"),
        12: ("field_bytes_rx", "uint64"),
        13: ("field_bytes_tx", "uint64"),
        14: ("field_tx_failed", "uint32"),
        15: ("relay_bytes_up", "uint64"),
        16: ("relay_bytes_down", "uint64"),
        17: ("uplink_dropped", "uint32"),
        20: ("uplink_queue_peak", "uint32"),
    },
    # HA → RDN. SoR is the firmware repo's rdn-config.proto; see the copy in
    # Apps/Data_Node_Nexus/docs/rdn_config.proto.
    "RdnConfig": {
        1: ("version", "uint32"),
        10: ("event_id", "bytes"),
        11: ("game_rules_version", "uint32"),
        20: ("time_server", "string"),
        30: ("hello_interval_ms", "uint32"),
        31: ("status_interval_s", "uint32"),
        40: ("frozen", "bool"),
        41: ("max_children", "uint32"),
        42: ("pinned_parent", "uint32"),
        43: ("max_depth", "uint32"),
        50: ("record_rate_limit", "uint32"),
        70: ("log_level", "enum:RdnConfig.LogLevel"),
    },
}

# Messages whose fields are proto3 ``optional``: a zero or false is a real value
# and is sent, and a missing field means "leave this as it is".
_EXPLICIT_PRESENCE = frozenset({"RdnConfig"})

_ENUMS: dict[str, dict[int, str]] = {
    "RdnStatus.Role": {
        0: "unspecified",
        1: "boot",
        2: "root",
        3: "seeking",
        4: "joining",
        5: "child",
    },
    "RdnConfig.LogLevel": {
        0: "unspecified",
        1: "error",
        2: "warn",
        3: "info",
        4: "debug",
    },
}

_ENCODABLE = frozenset(
    {"string", "bool", "int32", "int64", "sint32", "uint32", "uint64", "bytes"}
)


def _is_encodable(wire_name: str) -> bool:
    return wire_name in _ENCODABLE or wire_name.startswith("enum:")

ACTION_TO_MESSAGE: dict[str, str] = {
    "page": "PageCmd",
    "led": "LedCmd",
    "haptic": "HapticCmd",
    "play": "PlayCmd",
    "stop": "StopCmd",
    "reload": "ReloadPlaylistCmd",
    "interrupt": "InterruptCmd",
    "volume": "SetVolumeCmd",
}


def _encode_varint(value: int) -> bytes:
    if value < 0:
        value &= (1 << 64) - 1
    out = bytearray()
    while value > 0x7F:
        out.append((value & 0x7F) | 0x80)
        value >>= 7
    out.append(value & 0x7F)
    return bytes(out)


def _decode_varint(buf: bytes, idx: int) -> tuple[int, int]:
    shift = 0
    result = 0
    while True:
        if idx >= len(buf):
            raise ValueError("truncated varint")
        b = buf[idx]
        idx += 1
        result |= (b & 0x7F) << shift
        if not (b & 0x80):
            return result, idx
        shift += 7
        if shift > 70:
            raise ValueError("varint too long")


def _zigzag_encode(n: int) -> int:
    return (n << 1) ^ (n >> 63)


def _zigzag_decode(n: int) -> int:
    return (n >> 1) ^ (-(n & 1))


def _encode_key(field_number: int, wire_type: int) -> bytes:
    return _encode_varint((field_number << 3) | wire_type)


def _encode_field(field_number: int, wire_name: str, value: Any) -> bytes:
    if wire_name == "string":
        raw = str(value).encode("utf-8")
        return _encode_key(field_number, 2) + _encode_varint(len(raw)) + raw
    if wire_name == "bool":
        return _encode_key(field_number, 0) + _encode_varint(1 if value else 0)
    if wire_name == "int32":
        return _encode_key(field_number, 0) + _encode_varint(int(value) & 0xFFFFFFFF)
    if wire_name == "int64":
        return _encode_key(field_number, 0) + _encode_varint(int(value) & ((1 << 64) - 1))
    if wire_name == "sint32":
        return _encode_key(field_number, 0) + _encode_varint(
            _zigzag_encode(int(value)) & 0xFFFFFFFF
        )
    if wire_name in ("uint32", "uint64"):
        return _encode_key(field_number, 0) + _encode_varint(int(value))
    if wire_name == "bytes":
        raw = bytes.fromhex(value)
        return _encode_key(field_number, 2) + _encode_varint(len(raw)) + raw
    if wire_name.startswith("enum:"):
        numbers = {name: num for num, name in _ENUMS[wire_name[5:]].items()}
        return _encode_key(field_number, 0) + _encode_varint(numbers[value])
    raise ValueError(f"unsupported wire type {wire_name}")


def _default_for(wire_name: str) -> Any:
    if wire_name in ("string", "bytes"):
        return ""
    if wire_name == "bool":
        return False
    if wire_name == "repeated_uint32":
        return []
    if wire_name.startswith("enum:"):
        return _ENUMS[wire_name[5:]][0]
    if wire_name.startswith("message:"):
        # Unlike a scalar, a missing message was not sent at all: not zero.
        return None
    return 0


def _with_defaults(
    body: dict[str, Any], schema: dict[int, tuple[str, str]]
) -> dict[str, Any]:
    """Restore the zero-valued fields proto3 leaves off the wire."""
    out = {key: _default_for(wtype) for key, wtype in schema.values()}
    for key, wtype in schema.values():
        if key not in body:
            continue
        if wtype.startswith("message:"):
            out[key] = _with_defaults(body[key], _SCHEMAS[wtype[8:]])
        else:
            out[key] = body[key]
    return out


def _coerce(wtype: str, val: Any) -> Any:
    if wtype == "bool":
        return bool(val)
    if wtype in ("int32", "int64", "sint32"):
        return int(val)
    if wtype in ("uint32", "uint64"):
        number = int(val)
        if not 0 <= number < 1 << int(wtype[4:]):
            raise ValueError(f"{number} does not fit {wtype}")
        return number
    if wtype == "bytes":
        return bytes.fromhex(val).hex()
    if wtype.startswith("enum:"):
        if val not in _ENUMS[wtype[5:]].values():
            raise ValueError(f"unknown {wtype[5:]} {val!r}")
        return val
    return "" if val is None else str(val)


def encode_message(
    message_name: str,
    fields: dict[str, Any] | None = None,
    *,
    wire: WireFormat = "json",
    fill_defaults: bool = True,
) -> bytes:
    """Encode a proto-named message to JSON or magic+protobuf bytes.

    ``fill_defaults`` matches historical HA JSON encoders that always emit
    every schema key (empty messages still encode as ``{}``). It does not apply
    to messages with ``optional`` fields, where a missing field has a meaning.
    """
    if message_name not in _SCHEMAS:
        raise KeyError(f"unknown message {message_name}")
    schema = _SCHEMAS[message_name]
    if any(not _is_encodable(wtype) for _key, wtype in schema.values()):
        raise ValueError(f"{message_name} is decode-only")
    explicit = message_name in _EXPLICIT_PRESENCE
    src = fields or {}
    body: dict[str, Any] = {}
    for _num, (key, wtype) in sorted(schema.items()):
        if key in src and src[key] is not None:
            body[key] = _coerce(wtype, src[key])
        elif fill_defaults and not explicit:
            body[key] = _default_for(wtype)

    if wire == "json":
        return json.dumps(body, separators=(",", ":")).encode("utf-8")

    out = bytearray()
    for num, (key, wtype) in sorted(schema.items()):
        if key not in body:
            continue
        val = body[key]
        if not explicit and val == _default_for(wtype):
            continue
        out.extend(_encode_field(num, wtype, val))
    return WIRE_MAGIC + bytes(out)


def decode_message(
    raw: bytes | str | None, message_name: str, *, fill_defaults: bool = False
) -> dict[str, Any]:
    """Dual-read JSON or magic+protobuf into a dict of proto field names.

    ``fill_defaults`` restores zero-valued fields in a protobuf payload, where
    proto3 omits them. JSON is left alone: a missing key there is just missing.
    """
    if message_name not in _SCHEMAS:
        raise KeyError(f"unknown message {message_name}")
    schema = _SCHEMAS[message_name]
    if raw is None:
        return {}
    if isinstance(raw, str):
        raw = raw.encode("utf-8")
    if not raw:
        return {}

    if raw.startswith(WIRE_MAGIC):
        body = _decode_protobuf(raw[len(WIRE_MAGIC) :], schema)
        return _with_defaults(body, schema) if fill_defaults else body

    # Legacy / default JSON
    try:
        text = raw.decode("utf-8")
        if not text.strip():
            return {}
        data = json.loads(text)
    except Exception:
        return {}
    if not isinstance(data, dict):
        return {}
    out: dict[str, Any] = {}
    for _num, (key, wtype) in schema.items():
        if key not in data:
            continue
        val = data[key]
        if wtype == "bool":
            out[key] = bool(val)
        elif wtype in ("int32", "int64", "sint32", "uint32", "uint64"):
            out[key] = int(val)
        elif wtype.startswith("message:") or wtype == "repeated_uint32":
            out[key] = val
        else:
            out[key] = str(val)
    # Preserve unknown JSON keys for forward-compat (desired/cache not in schema).
    for key, val in data.items():
        if key not in out:
            out[key] = val
    return out


def decode_action_payload(raw: bytes | str | None, action: str) -> dict[str, Any]:
    """Decode by MQTT action segment when registered; else JSON dual-read."""
    message_name = ACTION_TO_MESSAGE.get(action)
    if message_name is None:
        if raw is None:
            return {}
        if isinstance(raw, str):
            raw = raw.encode("utf-8")
        if not raw or raw.startswith(WIRE_MAGIC):
            return {}
        try:
            data = json.loads(raw.decode("utf-8") or "{}")
            return data if isinstance(data, dict) else {}
        except Exception:
            return {}
    return decode_message(raw, message_name)


def _read_length_delimited(buf: bytes, idx: int) -> tuple[bytes, int]:
    length, idx = _decode_varint(buf, idx)
    end = idx + length
    if end > len(buf):
        raise ValueError("truncated length-delimited field")
    return buf[idx:end], end


def _decode_protobuf(
    buf: bytes, schema: dict[int, tuple[str, str]]
) -> dict[str, Any]:
    out: dict[str, Any] = {}
    idx = 0
    by_num = schema
    while idx < len(buf):
        key, idx = _decode_varint(buf, idx)
        field_number = key >> 3
        wire_type = key & 0x07
        if field_number not in by_num:
            # Skip unknown field
            if wire_type == 0:
                _, idx = _decode_varint(buf, idx)
            elif wire_type == 1:
                idx += 8
            elif wire_type == 2:
                length, idx = _decode_varint(buf, idx)
                idx += length
            elif wire_type == 5:
                idx += 4
            else:
                break
            continue
        key_name, wtype = by_num[field_number]
        if wtype == "string":
            if wire_type != 2:
                raise ValueError("string field wrong wire type")
            chunk, idx = _read_length_delimited(buf, idx)
            out[key_name] = chunk.decode("utf-8")
        elif wtype == "bytes":
            if wire_type != 2:
                raise ValueError("bytes field wrong wire type")
            chunk, idx = _read_length_delimited(buf, idx)
            out[key_name] = chunk.hex()
        elif wtype.startswith("message:"):
            if wire_type != 2:
                raise ValueError("message field wrong wire type")
            chunk, idx = _read_length_delimited(buf, idx)
            out[key_name] = _decode_protobuf(chunk, _SCHEMAS[wtype[8:]])
        elif wtype == "repeated_uint32":
            values = out.setdefault(key_name, [])
            if wire_type == 2:  # packed, the proto3 default
                chunk, idx = _read_length_delimited(buf, idx)
                pos = 0
                while pos < len(chunk):
                    val, pos = _decode_varint(chunk, pos)
                    values.append(val)
            elif wire_type == 0:
                val, idx = _decode_varint(buf, idx)
                values.append(val)
            else:
                raise ValueError("repeated field wrong wire type")
        elif wtype in ("uint32", "uint64") or wtype.startswith("enum:"):
            if wire_type != 0:
                raise ValueError("varint field wrong wire type")
            val, idx = _decode_varint(buf, idx)
            if wtype.startswith("enum:"):
                # Keep a value newer firmware may add readable, not fatal.
                out[key_name] = _ENUMS[wtype[5:]].get(val, str(val))
            else:
                out[key_name] = val
        elif wtype == "bool":
            val, idx = _decode_varint(buf, idx)
            out[key_name] = bool(val)
        elif wtype in ("int32", "int64"):
            val, idx = _decode_varint(buf, idx)
            if wtype == "int32":
                if val >= 0x80000000:
                    val -= 0x100000000
            out[key_name] = int(val)
        elif wtype == "sint32":
            val, idx = _decode_varint(buf, idx)
            out[key_name] = int(_zigzag_decode(val))
        else:
            raise ValueError(f"unsupported decode type {wtype}")
    return out


# Silence unused import if struct is reserved for future fixed64 — keep lean.
del struct
