"""Active-Event poster count, and the announcement when a poster is created.

GBN owns this fact. Other apps read ``sensor.gbn_posters`` or listen for
``gbn_poster_created``; they do not call the poster server themselves.
"""
from __future__ import annotations

import logging
from datetime import timedelta
from typing import Any

from aiohttp import ClientError, ClientTimeout

from homeassistant.core import HomeAssistant
from homeassistant.helpers.debounce import Debouncer
from homeassistant.helpers.update_coordinator import DataUpdateCoordinator, UpdateFailed

from custom_components.shared_libraries.http import async_request

from .const import DOMAIN, EVENT_POSTER_CREATED, KEY_GBN

_LOGGER = logging.getLogger(__name__)

# The panel's own creates refresh at once; this catches everything else.
POLL = timedelta(seconds=30)
# GBN answers [] when it can't resolve the active Event, so one low reading proves nothing.
LOW_READS = 3


class PosterTracker:
    """Turns successive poster lists into a steady count plus what is new."""

    def __init__(self) -> None:
        self.reset()

    def reset(self) -> None:
        """Forget everything: the next reading is a new starting point."""
        self.ids: set[str] | None = None
        self.event_id = ""
        self._lows = 0

    def read(self, posters: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Take a reading and return the posters created since the last one."""
        ids = {str(p.get("id")) for p in posters}
        event_id = str(posters[0].get("event_id") or "") if posters else ""
        same_event = not (event_id and self.event_id and event_id != self.event_id)

        if self.ids is not None and same_event and len(ids) < len(self.ids):
            self._lows += 1
            if self._lows < LOW_READS:
                return []
        self._lows = 0

        known, known_event = self.ids, self.event_id
        self.ids, self.event_id = ids, event_id
        if known is None or not same_event:
            return []
        new = [p for p in posters if str(p.get("id")) not in known]
        # Several at once after an empty list is GBN coming back, not a rush of posters.
        if not known_event and len(new) > 1:
            return []
        return new


class PosterCoordinator(DataUpdateCoordinator[dict[str, Any]]):
    """Polls GBN and announces new posters."""

    def __init__(self, hass: HomeAssistant, entry) -> None:
        super().__init__(
            hass,
            _LOGGER,
            config_entry=entry,
            name="GBN posters",
            update_interval=POLL,
            request_refresh_debouncer=Debouncer(
                hass, _LOGGER, cooldown=1.0, immediate=True
            ),
        )
        self.tracker = PosterTracker()

    async def async_event_changed(self) -> None:
        self.tracker.reset()
        await self.async_request_refresh()

    async def _async_update_data(self) -> dict[str, Any]:
        response = await async_request(
            self.hass, KEY_GBN, "GET", "/api/posters", timeout=ClientTimeout(total=20)
        )
        if response is None:
            raise UpdateFailed("GBN is not configured or not reachable")
        try:
            if response.status >= 400:
                raise UpdateFailed(f"GBN returned HTTP {response.status}")
            posters = await response.json()
        except (ClientError, TimeoutError, ValueError) as err:
            raise UpdateFailed(f"Bad poster list from GBN: {err}") from err
        finally:
            response.release()
        if not isinstance(posters, list):
            raise UpdateFailed("Bad poster list from GBN")

        created = self.tracker.read([p for p in posters if isinstance(p, dict)])
        data = {"count": len(self.tracker.ids or ()), "event_id": self.tracker.event_id}
        if created:
            self.hass.bus.async_fire(
                EVENT_POSTER_CREATED,
                {
                    **data,
                    "posters": [
                        {k: p.get(k) or "" for k in ("id", "player_id", "name", "role")}
                        for p in created
                    ],
                },
            )
        return data


async def async_refresh_posters(hass: HomeAssistant) -> None:
    """Look for new posters now instead of at the next poll."""
    coordinator: PosterCoordinator | None = hass.data.get(DOMAIN, {}).get("posters")
    if coordinator is not None:
        await coordinator.async_request_refresh()
