"""DataPet -> MCS, in protobuf (alleycat.mcs.v1). MCS is the authority (D5):
the active event, its schedule and app_settings, and whether a player is registered.
"""
from __future__ import annotations

import logging
import time as _time
from typing import Callable

import httpx

from .event_clock import ActiveEvent, McsUnavailable, schedule_from_rows
from .pb import mcs

_LOGGER = logging.getLogger(__name__)
PROTOBUF = "application/protobuf"
RULESET_SETTING = "data_pet.ruleset"


def active_event_from_pb(state: mcs.ActiveEventState, fallback_tz: str = "UTC") -> ActiveEvent | None:
    if not state.active_event_id:
        return None
    details = state.event.details if state.event.HasField("details") else None
    schedule = None
    settings: dict[str, str] = {}
    if details is not None:
        settings = dict(details.app_settings)
        if details.schedule:
            rows = [(d.date, d.opens_at, d.closes_at) for d in details.schedule]
            schedule = schedule_from_rows(rows, details.timezone or fallback_tz)
    return ActiveEvent(state.active_event_id, schedule, settings)


class McsClient:
    def __init__(
        self,
        base_url: str = "",
        token: str = "",
        *,
        fallback_tz: str = "UTC",
        timeout: float = 3.0,
        registration_ttl: float = 60.0,
        negative_ttl: float = 10.0,
        transport: httpx.AsyncBaseTransport | None = None,
        monotonic: Callable[[], float] = _time.monotonic,
    ) -> None:
        self.base_url = base_url.rstrip("/")
        self.token = token
        self.fallback_tz = fallback_tz
        self.timeout = timeout
        self.registration_ttl = registration_ttl
        self.negative_ttl = negative_ttl
        self._transport = transport
        self._monotonic = monotonic
        self._registered: dict[tuple[str, str], tuple[bool, float]] = {}

    def configure(self, *, base_url: str | None = None, token: str | None = None) -> None:
        if base_url is not None:
            self.base_url = base_url.rstrip("/")
        if token is not None:
            self.token = token
        self._registered.clear()

    async def _get(self, path: str) -> httpx.Response:
        if not self.base_url:
            raise McsUnavailable("MCS URL not configured")
        headers = {"Accept": PROTOBUF}
        if self.token:
            headers["Authorization"] = f"Bearer {self.token}"
        try:
            async with httpx.AsyncClient(timeout=self.timeout, transport=self._transport) as client:
                resp = await client.get(self.base_url + path, headers=headers)
        except httpx.HTTPError as err:
            raise McsUnavailable(f"GET {path}: {err}") from err
        if resp.status_code >= 500 or resp.status_code in (401, 403):
            raise McsUnavailable(f"GET {path}: HTTP {resp.status_code}")
        return resp

    @staticmethod
    def _decode(resp: httpx.Response, message_type):
        if resp.headers.get("content-type", "").split(";")[0].strip() != PROTOBUF:
            raise McsUnavailable(f"MCS answered {resp.headers.get('content-type')!r}, not protobuf")
        try:
            return message_type.FromString(resp.content)
        except Exception as err:  # noqa: BLE001  DecodeError and friends
            raise McsUnavailable(f"bad {message_type.DESCRIPTOR.full_name}: {err}") from err

    async def active_event(self) -> ActiveEvent | None:
        resp = await self._get("/events/active")
        if resp.status_code >= 400:
            raise McsUnavailable(f"GET /events/active: HTTP {resp.status_code}")
        return active_event_from_pb(self._decode(resp, mcs.ActiveEventState), self.fallback_tz)

    async def is_registered(self, player_id: str, event_id: str) -> bool:
        """Registered = MCS knows the player, it is active, and not tied to another event."""
        key = (player_id, event_id)
        now = self._monotonic()
        cached = self._registered.get(key)
        if cached and now < cached[1]:
            return cached[0]
        resp = await self._get(f"/players/{player_id}")
        if resp.status_code == 404:
            ok = False
        elif resp.status_code >= 400:
            raise McsUnavailable(f"GET /players: HTTP {resp.status_code}")
        else:
            player = self._decode(resp, mcs.Player)
            ok = player.active and (not player.HasField("event_id") or player.event_id in ("", event_id))
        self._registered[key] = (ok, now + (self.registration_ttl if ok else self.negative_ttl))
        return ok
