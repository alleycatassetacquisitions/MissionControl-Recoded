"""Neon Grid state: the mode, its looks, and the cues that play over it."""
from __future__ import annotations

import asyncio
import copy
import logging
from ipaddress import IPv4Address
from typing import Any

import voluptuous as vol

from homeassistant.const import EVENT_STATE_CHANGED
from homeassistant.core import Event, HomeAssistant, callback
from homeassistant.helpers import area_registry as ar
from homeassistant.helpers import config_validation as cv
from homeassistant.helpers import entity_registry as er
from homeassistant.helpers.dispatcher import async_dispatcher_send
from homeassistant.helpers.storage import Store
from homeassistant.util import dt as dt_util

from . import strips
from .const import (
    BUILTIN_CUES,
    CUE_GAME_LIVE,
    CUE_GAME_OVER,
    CUE_POSTER,
    DEFAULTS,
    DOMAIN,
    EVENT_POSTER_CREATED,
    EVENT_SCORING_CHANGED,
    GBN_DOMAIN,
    LOOK_MODES,
    MODE_ENTITY_ID,
    MODE_MANUAL,
    MODE_OFF,
    MODE_UNIQUE_ID,
    MODES,
    POSTERS_ENTITY_ID,
    POSTERS_UNIQUE_ID,
    SIGNAL_UPDATED,
    STORAGE_KEY,
    STORAGE_VERSION,
)
from .curtain import CurtainRunner
from .govee import Curtain

_LOGGER = logging.getLogger(__name__)

# A controller that just came back adds its entities one by one.
SETTLE_S = 1.0

PERCENT = vol.All(vol.Coerce(int), vol.Range(min=1, max=100))
COLOR = vol.All([vol.All(vol.Coerce(int), vol.Range(min=0, max=255))], vol.Length(min=3, max=3))
LOOK_SCHEMA = vol.Schema(
    {
        vol.Required("preset"): cv.string,
        vol.Required("effect"): cv.string,
        vol.Required("palette"): cv.string,
        vol.Required("color"): COLOR,
        vol.Required("brightness"): PERCENT,
    }
)
CUE_SCHEMA = vol.Schema(
    {
        vol.Required("name"): vol.All(cv.string, vol.Strip, vol.Length(min=1, max=60)),
        vol.Required("modes"): [vol.In(LOOK_MODES)],
        vol.Required("seconds"): vol.All(vol.Coerce(float), vol.Range(min=1, max=120)),
        vol.Required("curtain"): cv.boolean,
        vol.Required("look"): LOOK_SCHEMA,
    }
)


def _ip_or_empty(value: str) -> str:
    return str(IPv4Address(value.strip())) if value.strip() else ""


CURTAIN_SCHEMA = vol.Schema(
    {
        vol.Required("ip"): vol.All(cv.string, _ip_or_empty),
        vol.Required("enabled"): cv.boolean,
        vol.Required("full_at"): vol.All(vol.Coerce(int), vol.Range(min=1, max=10000)),
        vol.Required("brightness"): PERCENT,
        vol.Required("midnight_show"): cv.boolean,
    }
)


class NeonGrid:
    def __init__(self, hass: HomeAssistant, entry) -> None:
        self.hass, self._entry = hass, entry
        self._store: Store = Store(hass, STORAGE_VERSION, STORAGE_KEY)
        self.data: dict[str, Any] = copy.deepcopy(DEFAULTS)
        self.posters = 0
        self._posters_entity = POSTERS_ENTITY_ID
        self._strips = strips.StripRunner(hass, entry)
        self.curtain: CurtainRunner | None = None
        self._curtain_device: Curtain | None = None
        self._curtain_task: asyncio.Task | None = None

    # --- Lifecycle ----------------------------------------------------------

    async def async_start(self) -> None:
        saved = await self._store.async_load() or {}
        for key, value in saved.items():
            if key in ("curtain", "looks", "cues"):
                self.data[key].update(value)
            else:
                self.data[key] = value

        self._posters_entity = (
            er.async_get(self.hass).async_get_entity_id("sensor", GBN_DOMAIN, POSTERS_UNIQUE_ID)
            or POSTERS_ENTITY_ID
        )
        self._read_posters(self.hass.states.get(self._posters_entity))

        listen = self.hass.bus.async_listen
        self._entry.async_on_unload(listen(EVENT_POSTER_CREATED, self._on_poster))
        self._entry.async_on_unload(listen(EVENT_SCORING_CHANGED, self._on_scoring))
        self._entry.async_on_unload(
            listen(EVENT_STATE_CHANGED, self._on_state, event_filter=self._state_matters)
        )
        self._start_curtain()

    async def async_stop(self) -> None:
        self._strips.cancel()
        await self._stop_curtain()

    async def _changed(self) -> None:
        await self._store.async_save(self.data)
        async_dispatcher_send(self.hass, SIGNAL_UPDATED)

    # --- Curtain --------------------------------------------------------------

    def _start_curtain(self) -> None:
        settings = self.data["curtain"]
        if not (settings["enabled"] and settings["ip"]):
            return
        self._curtain_device = Curtain(settings["ip"])
        self.curtain = CurtainRunner(
            self._curtain_device,
            self.hass.async_add_executor_job,
            dt_util.now,
            on_health=lambda: async_dispatcher_send(self.hass, SIGNAL_UPDATED),
        )
        self._update_curtain()
        self._curtain_task = self._entry.async_create_background_task(
            self.hass, self.curtain.run(), "neon_grid curtain"
        )

    async def _stop_curtain(self) -> None:
        task, device = self._curtain_task, self._curtain_device
        self.curtain = self._curtain_task = self._curtain_device = None
        if task is not None:
            task.cancel()
            await asyncio.gather(task, return_exceptions=True)
        if device is not None:
            device.close()

    def _update_curtain(self) -> None:
        if self.curtain is None:
            return
        settings = self.data["curtain"]
        self.curtain.update(
            mode=self.data["mode"],
            posters=self.posters,
            full_at=settings["full_at"],
            brightness=max(1, round(settings["brightness"] * self.data["brightness"] / 100)),
            midnight_show=settings["midnight_show"],
        )

    # --- Strips -----------------------------------------------------------------

    def _following(self) -> list[strips.Strip]:
        unfollowed = self.data["unfollowed"]
        return [s for s in strips.find_strips(self.hass) if s.device_id not in unfollowed]

    async def _show_mode(self, strip: strips.Strip) -> None:
        mode = self.data["mode"]
        if mode == MODE_OFF:
            if strips.online(self.hass, strip):
                await strips.turn_off(self.hass, strip)
        elif mode != MODE_MANUAL:
            await strips.apply_look(
                self.hass, strip, self.data["looks"][mode], self.data["brightness"]
            )

    def _refresh_strips(self) -> None:
        if self.data["mode"] == MODE_MANUAL:
            self._strips.cancel()
            return
        for strip in self._following():
            self._strips.drive(strip, self._show_mode)

    # --- What apps and operators ask for ------------------------------------------

    async def async_set_mode(self, mode: str) -> None:
        if mode == self.data["mode"]:
            return
        self.data["mode"] = mode
        self._refresh_strips()
        self._update_curtain()
        await self._changed()

    @callback
    def play_cue(self, cue_id: str, area_id: str = "", force: bool = False) -> bool:
        """Play a cue over the current mode, which comes back afterwards.

        Returns False when the current mode does not use the cue. `force` skips that check,
        but never in manual mode, where there would be nothing to go back to.
        """
        cue = self.data["cues"][cue_id]
        mode = self.data["mode"]
        if mode == MODE_MANUAL or not (force or mode in cue["modes"]):
            return False

        async def plan(strip: strips.Strip) -> None:
            await strips.apply_look(self.hass, strip, cue["look"], self.data["brightness"])
            await asyncio.sleep(cue["seconds"])
            await self._show_mode(strip)

        for strip in self._following():
            if not area_id or strip.area_id == area_id:
                self._strips.drive(strip, plan)
        if cue["curtain"] and not area_id and self.curtain is not None:
            self.curtain.cue(tuple(cue["look"]["color"]))
        return True

    async def async_save_look(self, mode: str, look: dict[str, Any]) -> None:
        self.data["looks"][mode] = look
        if mode == self.data["mode"]:
            self._refresh_strips()
        await self._changed()

    async def async_save_cue(self, cue_id: str, cue: dict[str, Any]) -> None:
        self.data["cues"][cue_id] = cue
        await self._changed()

    async def async_delete_cue(self, cue_id: str) -> None:
        if cue_id not in BUILTIN_CUES and self.data["cues"].pop(cue_id, None):
            await self._changed()

    async def async_set_brightness(self, percent: int) -> None:
        self.data["brightness"] = percent
        if self.data["mode"] != MODE_OFF:
            self._refresh_strips()
        self._update_curtain()
        await self._changed()

    async def async_set_follow(self, device_id: str, follow: bool) -> None:
        unfollowed = set(self.data["unfollowed"]) - {device_id}
        if not follow:
            unfollowed.add(device_id)  # a cue that is playing still ends normally
        self.data["unfollowed"] = sorted(unfollowed)
        if follow and self.data["mode"] != MODE_MANUAL:
            for strip in self._following():
                if strip.device_id == device_id:
                    self._strips.drive(strip, self._show_mode)
        await self._changed()

    async def async_save_curtain(self, settings: dict[str, Any]) -> None:
        old, self.data["curtain"] = self.data["curtain"], settings
        if any(old[k] != settings[k] for k in ("ip", "enabled")):
            await self._stop_curtain()
            self._start_curtain()
        else:
            self._update_curtain()
        await self._changed()

    # --- What other apps announce ---------------------------------------------------

    @callback
    def _on_poster(self, event: Event) -> None:
        self.posters = int(event.data.get("count") or self.posters)
        self._update_curtain()
        self.play_cue(CUE_POSTER)

    @callback
    def _on_scoring(self, event: Event) -> None:
        self.play_cue(CUE_GAME_LIVE if event.data.get("enabled") else CUE_GAME_OVER)

    @callback
    def _state_matters(self, data: dict[str, Any]) -> bool:
        entity_id = data["entity_id"]
        if entity_id == self._posters_entity:
            return True
        # A WLED light that just became reachable.
        return (
            entity_id.startswith("light.")
            and strips.usable(data["new_state"])
            and not strips.usable(data["old_state"])
        )

    @callback
    def _on_state(self, event: Event) -> None:
        entity_id = event.data["entity_id"]
        if entity_id == self._posters_entity:
            self._read_posters(event.data["new_state"])
            self._update_curtain()
            return
        entity = er.async_get(self.hass).async_get(entity_id)
        if (
            entity is None
            or entity.platform != strips.WLED_DOMAIN
            or self.data["mode"] == MODE_MANUAL
        ):
            return

        async def plan(strip: strips.Strip) -> None:
            await asyncio.sleep(SETTLE_S)
            current = [s for s in self._following() if s.device_id == strip.device_id]
            for found in current:
                await self._show_mode(found)

        for strip in self._following():
            if strip.device_id == entity.device_id:
                self._strips.drive(strip, plan)

    @callback
    def _read_posters(self, state) -> None:
        if strips.usable(state):
            try:
                self.posters = int(float(state.state))
            except ValueError:
                pass

    # --- Panel ------------------------------------------------------------------------

    def snapshot(self) -> dict[str, Any]:
        found = strips.find_strips(self.hass)
        registry = er.async_get(self.hass)
        return {
            "mode": self.data["mode"],
            "mode_entity": registry.async_get_entity_id("select", DOMAIN, MODE_UNIQUE_ID)
            or MODE_ENTITY_ID,
            "brightness": self.data["brightness"],
            "posters": self.posters,
            "posters_entity": self._posters_entity,
            "posters_known": strips.usable(self.hass.states.get(self._posters_entity)),
            "curtain": {
                **self.data["curtain"],
                "answering": self.curtain.answering if self.curtain else None,
            },
            "looks": self.data["looks"],
            "cues": [
                {"id": cue_id, "builtin": cue_id in BUILTIN_CUES, **cue}
                for cue_id, cue in self.data["cues"].items()
            ],
            "strips": [
                strips.describe(self.hass, s, s.device_id not in self.data["unfollowed"])
                for s in found
            ],
            "areas": [
                {"area_id": a.id, "name": a.name}
                for a in ar.async_get(self.hass).async_list_areas()
            ],
            "modes": MODES,
            **strips.choices(self.hass, found),
        }
