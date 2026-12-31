"""The one task that draws on the Govee curtain.

An H70B1 froze and left Wi-Fi after being driven hard, so everything goes through this
task, which spaces the pictures out and merges whatever arrives in between.
"""
from __future__ import annotations

import asyncio
import logging
import time
from collections.abc import Awaitable, Callable
from datetime import datetime
from typing import Any

from .const import MODE_MANUAL, MODE_OFF, MODE_STANDBY, POSTER_COUNT_MODES
from .govee import RGB, Picture
from .midnight import FINALE_S, next_new_year, play
from .pictures import burst, picture, twinkle

_LOGGER = logging.getLogger(__name__)

BURST_GAP_S = 0.6
BURST_REPEATS = 3  # one pass is easy to miss
MIN_GAP_S = 6.0  # cues that land closer together share one burst
HOLD_S = 30  # no other pictures this long before midnight, so none can delay the countdown
REFRESH_S = 300  # turns the rainbow, and repairs the picture if an upload got lost
REHEARSAL_LEAD_S, REHEARSAL_FINALE_S = 15, 30


class _ShowStopped(Exception):
    """The mode changed during the midnight show."""


class CurtainRunner:
    def __init__(
        self,
        device: Any,
        run_blocking: Callable[..., Awaitable[Any]],
        local_now: Callable[[], datetime],
        on_health: Callable[[], None] = lambda: None,
        clock: Callable[[], float] = time.monotonic,
        sleep: Callable[[float], Awaitable[None]] = asyncio.sleep,
    ) -> None:
        self._device, self._run_blocking, self._on_health = device, run_blocking, on_health
        self._local_now, self._clock, self._sleep = local_now, clock, sleep
        self.mode = MODE_MANUAL
        self.posters = 0
        self.full_at = 15
        self.brightness = 100
        self.midnight_show = False
        self.answering: bool | None = None

        self._shown_posters = 0
        self._step = 0
        self._cue: RGB | None = None
        self._dirty = self._settings_changed = False
        self._drawn_at = float("-inf")
        self._rehearse_at: float | None = None
        self._midnight = next_new_year(local_now())
        self._wake, self._stop_show = asyncio.Event(), asyncio.Event()

    # --- Requests (never block) ----------------------------------------------

    def update(self, **settings: Any) -> None:
        """Change mode, posters, full_at, brightness or midnight_show."""
        changed = {k for k, v in settings.items() if getattr(self, k) != v}
        for key in changed:
            setattr(self, key, settings[key])
        if "mode" in changed:
            self._stop_show.set()
            self._cue = None
        if changed & {"mode", "brightness"}:
            self._settings_changed = self._dirty = True
        if changed & {"posters", "full_at"} and self.mode in POSTER_COUNT_MODES:
            self._dirty = True
        if changed:
            self._wake.set()

    def cue(self, colour: RGB) -> None:
        self._cue = colour
        self._wake.set()

    def rehearse(self) -> None:
        self._rehearse_at = self._wall() + REHEARSAL_LEAD_S
        self._wake.set()

    # --- Task ------------------------------------------------------------------

    async def run(self) -> None:
        while True:
            self._wake.clear()
            wait = await self.step()
            try:
                async with asyncio.timeout(max(0.0, wait)):
                    await self._wake.wait()
            except TimeoutError:
                pass

    async def step(self) -> float:
        """Do whatever is due and return the seconds until something else is."""
        until_show = await self._show_if_due()
        if self.mode == MODE_MANUAL:
            self._dirty, self._cue = False, None
            return until_show
        if self.mode == MODE_OFF:
            if self._dirty:
                self._dirty = False
                await self._send(self._device.turn, False)
            self._cue = None
            return until_show

        since = self._clock() - self._drawn_at
        if self._dirty or self._cue is not None:
            if since < MIN_GAP_S:
                return min(MIN_GAP_S - since, until_show)
            await self._draw()
        elif since >= REFRESH_S:
            self._step += 1
            await self._draw()
            await self._check_health()
        return min(REFRESH_S - (self._clock() - self._drawn_at), until_show)

    def _wall(self) -> float:
        return self._local_now().timestamp()

    async def _send(self, func: Callable[..., None], *args: Any) -> bool:
        try:
            await self._run_blocking(func, *args)
        except (OSError, ValueError) as err:
            _LOGGER.warning("Curtain: skipped a picture: %s", err)
            return False
        return True

    async def _show(self, *frames: Picture) -> None:
        await self._send(self._device.show, *frames)

    async def _apply_settings(self) -> None:
        self._settings_changed = False
        await self._send(self._device.turn, True)
        await self._send(self._device.set_brightness, self.brightness)

    def _still(self, posters: int) -> Picture:
        if self.mode == MODE_STANDBY:
            return picture(0, self.full_at, self._step)
        if self.mode in POSTER_COUNT_MODES:
            return picture(posters, self.full_at, self._step)
        return picture(1, 1, self._step)

    async def _draw(self) -> None:
        cue, self._cue, self._dirty = self._cue, None, False
        if self._settings_changed:
            await self._apply_settings()
        if cue is not None:
            mode, frames = self.mode, burst(self._still(self._shown_posters), cue)
            for frame in frames * BURST_REPEATS:
                await self._show(frame)
                await self._sleep(BURST_GAP_S)
                if self.mode != mode:
                    return  # still dirty, so the next step draws the new mode right away
            self._step += 1
        posters = self.posters
        if self.mode == MODE_STANDBY:
            await self._show(self._still(posters))
        elif self.mode in POSTER_COUNT_MODES:
            await self._show(*twinkle(posters, self.full_at, self._step))
        else:
            await self._show(*twinkle(1, 1, self._step))
        self._shown_posters = posters
        self._drawn_at = self._clock()

    async def _check_health(self) -> None:
        answering = await self._run_blocking(self._device.answers)
        if answering == self.answering:
            return
        if answering is False:
            _LOGGER.warning(
                "Curtain stopped answering. If it looks frozen, unplug it for 10 seconds"
            )
        elif self.answering is False and answering:
            _LOGGER.info("Curtain is answering again")
        self.answering = answering
        self._on_health()

    # --- Midnight ----------------------------------------------------------------

    async def _show_if_due(self) -> float:
        """Play a rehearsal or the real show if it is time. Returns seconds until the next one."""
        now = self._wall()
        if self._rehearse_at is not None:
            at, self._rehearse_at = self._rehearse_at, None
            await self._play(at, REHEARSAL_FINALE_S)
            now = self._wall()
        wanted = self.midnight_show and self.mode not in (MODE_MANUAL, MODE_OFF)
        if now >= self._midnight - HOLD_S:
            midnight, self._midnight = self._midnight, next_new_year(
                datetime.fromtimestamp(self._midnight, self._local_now().tzinfo)
            )
            if wanted and now < midnight + FINALE_S:
                await self._play(midnight, FINALE_S)
        # An hour at most, so a clock change can't make it miss midnight.
        return min(3600.0, max(0.0, self._midnight - HOLD_S - self._wall()))

    async def _play(self, midnight: float, finale_s: float) -> None:
        async def sleep(seconds: float) -> None:
            stopped = asyncio.ensure_future(self._stop_show.wait())
            timer = asyncio.ensure_future(self._sleep(seconds))
            try:
                await asyncio.wait({stopped, timer}, return_when=asyncio.FIRST_COMPLETED)
            finally:
                stopped.cancel()
                timer.cancel()
            if self._stop_show.is_set():
                raise _ShowStopped

        self._stop_show.clear()
        _LOGGER.info("Curtain: midnight show starting")
        try:
            await self._apply_settings()
            await play(self._show, midnight, finale_s, self._wall, sleep)
        except _ShowStopped:
            _LOGGER.info("Curtain: midnight show stopped by a mode change")
        self._dirty, self._cue = True, None
        self._drawn_at = float("-inf")
