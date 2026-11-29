"""Event time (D2): count only the event's open hours, from the MCS schedule.

`Schedule` is pure arithmetic. `EventClock` caches the active event from MCS,
refreshes every few minutes, and keeps the last good value if MCS is down.
"""
from __future__ import annotations

import logging
import time as _time
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta, timezone
from typing import Callable, Protocol
from zoneinfo import ZoneInfo

_LOGGER = logging.getLogger(__name__)


@dataclass(frozen=True)
class Day:
    date: date
    opens_at: time
    closes_at: time   # <= opens_at means it closes after midnight


@dataclass(frozen=True)
class Schedule:
    days: tuple[Day, ...]
    tz: ZoneInfo

    def windows(self) -> list[tuple[datetime, datetime]]:
        out = []
        for d in self.days:
            start = datetime.combine(d.date, d.opens_at, self.tz)
            end_day = d.date if d.closes_at > d.opens_at else d.date + timedelta(days=1)
            end = datetime.combine(end_day, d.closes_at, self.tz)
            out.append((start.astimezone(timezone.utc), end.astimezone(timezone.utc)))
        return out

    def open_minutes(self, t0: datetime, t1: datetime) -> float:
        if t1 <= t0:
            return 0.0
        total = 0.0
        for start, end in self.windows():
            lo, hi = max(start, t0), min(end, t1)
            if hi > lo:
                total += (hi - lo).total_seconds() / 60
        return total

    def is_open(self, at: datetime) -> bool:
        return any(start <= at < end for start, end in self.windows())


def parse_hhmm(text: str) -> time:
    return time.fromisoformat(text.strip())


def schedule_from_rows(rows, tz_name: str) -> Schedule:
    """rows: iterables of (date 'YYYY-MM-DD', opens_at 'HH:MM', closes_at 'HH:MM')."""
    days = tuple(
        Day(date.fromisoformat(d), parse_hhmm(o), parse_hhmm(c)) for d, o, c in rows
    )
    return Schedule(days, ZoneInfo(tz_name or "UTC"))


@dataclass(frozen=True)
class ActiveEvent:
    event_id: str
    schedule: Schedule | None               # None when the event has no details yet
    app_settings: dict[str, str] = field(default_factory=dict)

    @property
    def tz(self) -> ZoneInfo:
        return self.schedule.tz if self.schedule else ZoneInfo("UTC")


class McsUnavailable(Exception):
    pass


class EventSource(Protocol):
    async def active_event(self) -> ActiveEvent | None: ...


@dataclass
class ClockState:
    event: ActiveEvent | None = None
    mcs_reachable: bool = False
    fetched_at: float | None = None


class EventClock:
    """Measures game minutes between instants for the active event.

    no_schedule: what to do when the active event has no schedule —
      "wall_clock" (count all time) or "closed" (treat the event as closed).
    """

    def __init__(
        self,
        source: EventSource,
        *,
        refresh_seconds: float = 180,
        no_schedule: str = "wall_clock",
        monotonic: Callable[[], float] = _time.monotonic,
    ) -> None:
        if no_schedule not in ("wall_clock", "closed"):
            raise ValueError("no_schedule must be 'wall_clock' or 'closed'")
        self.source = source
        self.refresh_seconds = refresh_seconds
        self.no_schedule = no_schedule
        self._monotonic = monotonic
        self.state = ClockState()

    async def refresh(self, *, force: bool = False) -> ClockState:
        now = self._monotonic()
        fresh = self.state.fetched_at is not None and now - self.state.fetched_at < self.refresh_seconds
        if fresh and not force:
            return self.state
        try:
            event = await self.source.active_event()
        except McsUnavailable as err:
            _LOGGER.warning("MCS unreachable, keeping last active event: %s", err)
            self.state = ClockState(self.state.event, False, now)
        else:
            self.state = ClockState(event, True, now)
        return self.state

    def is_open(self, at: datetime, basis: str) -> bool:
        event = self.state.event
        if event is None:
            return False
        if basis == "wall_clock":
            return True
        if event.schedule is None:
            return self.no_schedule == "wall_clock"
        return event.schedule.is_open(at)

    def game_minutes(self, t0: datetime, t1: datetime, basis: str, time_scale: float) -> float:
        event = self.state.event
        if event is None or t1 <= t0:
            return 0.0
        if basis == "wall_clock" or (event.schedule is None and self.no_schedule == "wall_clock"):
            minutes = (t1 - t0).total_seconds() / 60
        elif event.schedule is None:
            minutes = 0.0
        else:
            minutes = event.schedule.open_minutes(t0, t1)
        return minutes * time_scale
