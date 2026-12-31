"""In-memory MQTT spy for Bug Buster (debug-only — not a command path)."""
from __future__ import annotations

import json
import logging
import time
from collections import deque
from typing import Any, Callable

from homeassistant.components import mqtt
from homeassistant.core import HomeAssistant, callback
from homeassistant.helpers.dispatcher import async_dispatcher_send

from custom_components.shared_libraries.mc_codec import WIRE_MAGIC

from .const import (
    DEFAULT_MQTT_TOPIC,
    MQTT_BUFFER_SIZE,
    MQTT_HEX_BYTES,
    MQTT_PREVIEW_CHARS,
    MQTT_REPORT_BUFFER_SIZE,
    SIGNAL_MQTT_MESSAGE,
)
from .mqtt_decode import decode_protobuf, is_status_report, message_for

_LOGGER = logging.getLogger(__name__)


def _to_bytes(payload: Any) -> bytes:
    if payload is None:
        return b""
    if isinstance(payload, (bytes, bytearray)):
        return bytes(payload)
    if isinstance(payload, str):
        return payload.encode("latin-1")
    return bytes(payload)


def preview_payload(raw: bytes, topic: str = "") -> dict[str, Any]:
    size = len(raw)
    hexpart = raw[:MQTT_HEX_BYTES].hex()
    binary = {"kind": "binary", "size": size, "text": f"<binary {size} bytes>", "hex": hexpart}
    message = message_for(topic, raw)
    if message:
        try:
            decoded = decode_protobuf(raw, message)
        except ValueError as err:  # UnicodeDecodeError included
            return {**binary, "message": message, "error": str(err)}
        return {"kind": "protobuf", "size": size, "hex": hexpart, **decoded}
    if raw.startswith(WIRE_MAGIC):
        return binary
    try:
        text = raw.decode("utf-8")
    except UnicodeDecodeError:
        return binary
    if not text:
        return {"kind": "empty", "size": 0, "text": "", "hex": ""}
    try:
        parsed = json.loads(text)
        pretty = json.dumps(parsed, indent=2)[:MQTT_PREVIEW_CHARS]
        return {"kind": "json", "size": size, "text": pretty, "hex": ""}
    except (json.JSONDecodeError, TypeError, ValueError):
        pass
    printable = sum(1 for ch in text if ch.isprintable() or ch in "\r\n\t")
    if printable / max(len(text), 1) < 0.85:
        return binary
    return {"kind": "text", "size": size, "text": text[:MQTT_PREVIEW_CHARS], "hex": ""}


class MqttSpy:
    def __init__(self, hass: HomeAssistant, topic: str) -> None:
        self.hass = hass
        self.topic = topic or DEFAULT_MQTT_TOPIC
        self.buffer: deque[dict[str, Any]] = deque(maxlen=MQTT_BUFFER_SIZE)
        self.reports: deque[dict[str, Any]] = deque(maxlen=MQTT_REPORT_BUFFER_SIZE)
        self._unsub: Callable[[], None] | None = None
        self.received = 0

    async def start(self) -> None:
        if self._unsub is not None:
            return

        @callback
        def _on_message(msg) -> None:
            preview = preview_payload(_to_bytes(msg.payload), msg.topic)
            report = is_status_report(msg.topic)
            item = {
                "ts": time.time(),
                "topic": msg.topic,
                "qos": getattr(msg, "qos", 0),
                "retain": bool(getattr(msg, "retain", False)),
                "report": report,
                **preview,
            }
            (self.reports if report else self.buffer).append(item)
            self.received += 1
            async_dispatcher_send(self.hass, SIGNAL_MQTT_MESSAGE, item)

        try:
            self._unsub = await mqtt.async_subscribe(
                self.hass, self.topic, _on_message, encoding=None
            )
            _LOGGER.info("Bug Buster MQTT spy subscribed to %s", self.topic)
        except Exception as err:  # noqa: BLE001
            _LOGGER.error("Bug Buster MQTT spy failed to subscribe: %s", err)

    def stop(self) -> None:
        if self._unsub:
            self._unsub()
            self._unsub = None

    def snapshot(self) -> list[dict[str, Any]]:
        return sorted([*self.buffer, *self.reports], key=lambda item: item["ts"])
