"""WLED light strips, driven through Home Assistant's own WLED integration.

Home Assistant finds the controllers and talks to them. This module only knows which
entities belong to a controller and which calls make up a look.
"""
from __future__ import annotations

import asyncio
import logging
from collections.abc import Iterable
from dataclasses import dataclass, field
from typing import Any

from homeassistant.const import STATE_ON, STATE_UNAVAILABLE, STATE_UNKNOWN
from homeassistant.core import HomeAssistant, State
from homeassistant.exceptions import HomeAssistantError
from homeassistant.helpers import device_registry as dr
from homeassistant.helpers import entity_registry as er

_LOGGER = logging.getLogger(__name__)

WLED_DOMAIN = "wled"
TRANSITION_S = 0.7
DEFAULT_PALETTE = "Default"


def usable(state: State | None) -> bool:
    return state is not None and state.state not in (STATE_UNAVAILABLE, STATE_UNKNOWN)


@dataclass
class Strip:
    """One WLED controller."""

    device_id: str
    name: str
    area_id: str
    main: str | None = None  # whole-controller light; only there with 2 or more segments
    segments: list[str] = field(default_factory=list)
    palettes: list[str] = field(default_factory=list)
    preset: str | None = None


def find_strips(hass: HomeAssistant) -> list[Strip]:
    """Every WLED controller Home Assistant knows, by name."""
    devices = dr.async_get(hass)
    strips: dict[str, Strip] = {}
    for entity in er.async_get(hass).entities.values():
        if entity.platform != WLED_DOMAIN or entity.disabled_by or not entity.device_id:
            continue
        device = devices.async_get(entity.device_id)
        if device is None:
            continue
        strip = strips.setdefault(
            device.id,
            Strip(device.id, device.name_by_user or device.name or "WLED", device.area_id or ""),
        )
        # WLED unique ids: <mac>, <mac>_<segment>, <mac>_preset, <mac>_palette_<segment>
        if entity.domain == "light":
            if "_" in entity.unique_id:
                strip.segments.append(entity.entity_id)
            else:
                strip.main = entity.entity_id
        elif entity.domain == "select" and entity.unique_id.endswith("_preset"):
            strip.preset = entity.entity_id
        elif entity.domain == "select" and "_palette_" in entity.unique_id:
            strip.palettes.append(entity.entity_id)
    for strip in strips.values():
        strip.segments.sort()
        strip.palettes.sort()
    return sorted(
        (s for s in strips.values() if s.main or s.segments), key=lambda s: s.name.lower()
    )


def online(hass: HomeAssistant, strip: Strip) -> bool:
    return any(usable(hass.states.get(e)) for e in strip.segments)


def _options(hass: HomeAssistant, entity_ids: Iterable[str | None], attribute: str) -> list[str]:
    found: set[str] = set()
    for entity_id in entity_ids:
        state = hass.states.get(entity_id) if entity_id else None
        found.update((state.attributes.get(attribute) or []) if state else [])
    return sorted(found)


def choices(hass: HomeAssistant, strips: list[Strip]) -> dict[str, list[str]]:
    """Effects, palettes and presets that at least one of these controllers offers."""
    return {
        "effects": _options(hass, (e for s in strips for e in s.segments), "effect_list"),
        "palettes": _options(hass, (e for s in strips for e in s.palettes), "options"),
        "presets": _options(hass, (s.preset for s in strips), "options"),
    }


async def turn_off(hass: HomeAssistant, strip: Strip) -> None:
    whole = strip.main if usable(hass.states.get(strip.main or "")) else None
    await hass.services.async_call(
        "light",
        "turn_off",
        {"entity_id": whole or strip.segments, "transition": TRANSITION_S},
        blocking=True,
    )


async def apply_look(
    hass: HomeAssistant, strip: Strip, look: dict[str, Any], master: int
) -> None:
    """Show a look. A preset carries its own brightness, so nothing else is sent with it."""
    segments = [e for e in strip.segments if usable(hass.states.get(e))]
    if not segments:
        return

    async def select(entity_id: str, option: str) -> None:
        await hass.services.async_call(
            "select", "select_option", {"entity_id": entity_id, "option": option}, blocking=True
        )

    if look["preset"] and look["preset"] in _options(hass, [strip.preset], "options"):
        await select(strip.preset, look["preset"])
        return

    brightness = max(1, round(255 * look["brightness"] / 100 * master / 100))
    whole = strip.main if usable(hass.states.get(strip.main or "")) else None
    light: dict[str, Any] = {"rgb_color": look["color"], "transition": TRANSITION_S}
    if look["effect"] and look["effect"] in _options(hass, segments, "effect_list"):
        light["effect"] = look["effect"]
    if whole is None:
        light["brightness"] = brightness
    palette = look["palette"] or DEFAULT_PALETTE
    for entity_id in strip.palettes:
        state = hass.states.get(entity_id)
        if usable(state) and state.state != palette and palette in state.attributes["options"]:
            await select(entity_id, palette)
    await hass.services.async_call(
        "light", "turn_on", {"entity_id": segments, **light}, blocking=True
    )
    if whole:
        await hass.services.async_call(
            "light",
            "turn_on",
            {"entity_id": whole, "brightness": brightness, "transition": TRANSITION_S},
            blocking=True,
        )


class StripRunner:
    """One task per controller, so a slow or dead one never holds up the rest."""

    def __init__(self, hass: HomeAssistant, entry) -> None:
        self._hass, self._entry = hass, entry
        self._tasks: dict[str, asyncio.Task] = {}

    def drive(self, strip: Strip, plan) -> None:
        """Run `plan(strip)`, replacing whatever this controller was doing."""
        if old := self._tasks.get(strip.device_id):
            old.cancel()
        self._tasks[strip.device_id] = self._entry.async_create_background_task(
            self._hass, self._guard(strip, plan), f"neon_grid {strip.name}"
        )

    async def _guard(self, strip: Strip, plan) -> None:
        try:
            await plan(strip)
        except HomeAssistantError as err:
            _LOGGER.warning("%s did not take the look: %s", strip.name, err)

    def cancel(self) -> None:
        for task in self._tasks.values():
            task.cancel()
        self._tasks.clear()


def describe(hass: HomeAssistant, strip: Strip, follow: bool) -> dict[str, Any]:
    """What the panel needs to show and control one controller."""
    lights = [e for e in [strip.main, *strip.segments] if usable(hass.states.get(e or ""))]
    return {
        "device_id": strip.device_id,
        "name": strip.name,
        "area_id": strip.area_id,
        "online": online(hass, strip),
        "on": any(hass.states.get(e).state == STATE_ON for e in lights),
        "follow": follow,
        "main": strip.main,
        "segments": strip.segments,
        "palettes": strip.palettes,
        "preset": strip.preset,
    }
