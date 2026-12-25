"""Event details: an MCS-owned block per event (schedule, timezone, notes, app_settings).

Central owns name, venue and the active event; MCS owns only `details`, kept in
its own SQLite store so it survives restarts and never waits on Central. Rows
are serialized alleycat.mcs.v1.EventDetails. Deleting or deactivating an event
leaves its details in place, which keeps history.

app_settings is opaque: MCS stores it and never interprets it.
"""
from __future__ import annotations

import os
import sqlite3
import threading
from datetime import date, datetime, time, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from mcs_pb import pb

DEFAULT_DB = "/opt/mcs/event_details.db"


class DetailsError(ValueError):
    """Invalid details; message is shown to the operator."""


def _parse_date(text: str, where: str) -> date:
    try:
        return date.fromisoformat(text)
    except ValueError as err:
        raise DetailsError(f"{where}: {text!r} is not a YYYY-MM-DD date") from err


def _parse_time(text: str, where: str) -> time:
    try:
        return time.fromisoformat(text)
    except ValueError as err:
        raise DetailsError(f"{where}: {text!r} is not an HH:MM time") from err


def normalize(details: pb.EventDetails) -> pb.EventDetails:
    """Validate and fill derived fields. Returns a new message."""
    out = pb.EventDetails()
    out.CopyFrom(details)
    if out.timezone:
        try:
            ZoneInfo(out.timezone)
        except (ZoneInfoNotFoundError, ValueError) as err:
            raise DetailsError(f"timezone: {out.timezone!r} is not an IANA timezone") from err
    days = []
    for i, day in enumerate(out.schedule):
        where = f"schedule[{i}]"
        d = _parse_date(day.date, f"{where}.date")
        _parse_time(day.opens_at, f"{where}.opens_at")
        _parse_time(day.closes_at, f"{where}.closes_at")
        if day.opens_at == day.closes_at:
            raise DetailsError(f"{where}: opens_at and closes_at are the same")
        days.append(d)
    if len(set(days)) != len(days):
        raise DetailsError("schedule: one entry per day; a date appears twice")
    ordered = sorted(out.schedule, key=lambda s: s.date)
    del out.schedule[:]
    out.schedule.extend(ordered)
    if out.starts_on:
        start = _parse_date(out.starts_on, "starts_on")
        if days and min(days) < start:
            raise DetailsError("schedule: a day is before starts_on")
    elif days:
        out.starts_on = min(days).isoformat()
    if days and out.day_count == 0:
        out.day_count = (max(days) - date.fromisoformat(out.starts_on)).days + 1
    for key in out.app_settings:
        if not key:
            raise DetailsError("app_settings: empty key")
    return out


def shift_to(details: pb.EventDetails, starts_on: str) -> pb.EventDetails:
    """Move the pattern so day 1 lands on `starts_on` (day N hours stay day N hours)."""
    src = normalize(details)
    new_start = _parse_date(starts_on, "starts_on")
    out = pb.EventDetails()
    out.CopyFrom(src)
    if src.starts_on:
        delta = new_start - date.fromisoformat(src.starts_on)
        for day in out.schedule:
            day.date = (date.fromisoformat(day.date) + delta).isoformat()
    out.starts_on = new_start.isoformat()
    return out


def copy_from(source: pb.EventDetails, source_event_id: str, overrides: pb.EventDetails) -> pb.EventDetails:
    """New-event details started from `source`. Non-empty fields in `overrides` win."""
    base = shift_to(source, overrides.starts_on) if overrides.starts_on else normalize(source)
    out = pb.EventDetails()
    out.CopyFrom(base)
    if overrides.schedule:
        del out.schedule[:]
        out.schedule.extend(overrides.schedule)
        out.day_count = 0
    if overrides.day_count:
        out.day_count = overrides.day_count
    for field in ("timezone", "notes"):
        if getattr(overrides, field):
            setattr(out, field, getattr(overrides, field))
    for key, value in overrides.app_settings.items():
        out.app_settings[key] = value
    out.copied_from_event_id = source_event_id
    return normalize(out)


def apply_patch(current: pb.EventDetails | None, patch: pb.EventDetailsPatch) -> pb.EventDetails:
    out = pb.EventDetails()
    if current is not None:
        out.CopyFrom(current)
    if patch.HasField("schedule"):
        del out.schedule[:]
        out.schedule.extend(patch.schedule.days)
        if not patch.HasField("day_count"):
            out.day_count = 0
    for field in ("starts_on", "day_count", "timezone", "notes"):
        if patch.HasField(field):
            setattr(out, field, getattr(patch, field))
    for key, value in patch.app_settings.items():
        if value:
            out.app_settings[key] = value
        else:
            out.app_settings.pop(key, None)
    return normalize(out)


class DetailsStore:
    """event_id -> EventDetails, persisted in SQLite."""

    def __init__(self, path: str | Path) -> None:
        self.path = str(path)
        if self.path != ":memory:":
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.Lock()
        self._db = sqlite3.connect(self.path, check_same_thread=False)
        self._db.execute(
            "CREATE TABLE IF NOT EXISTS event_details ("
            " event_id TEXT PRIMARY KEY, details BLOB NOT NULL, updated_at TEXT NOT NULL)"
        )
        self._db.commit()

    def get(self, event_id: str) -> pb.EventDetails | None:
        with self._lock:
            row = self._db.execute(
                "SELECT details FROM event_details WHERE event_id = ?", (event_id,)
            ).fetchone()
        return pb.EventDetails.FromString(row[0]) if row else None

    def get_many(self, event_ids: list[str]) -> dict[str, pb.EventDetails]:
        return {eid: d for eid in event_ids if (d := self.get(eid)) is not None}

    def put(self, event_id: str, details: pb.EventDetails) -> None:
        blob = details.SerializeToString(deterministic=True)
        now = datetime.now(timezone.utc).isoformat()
        with self._lock:
            self._db.execute(
                "INSERT INTO event_details (event_id, details, updated_at) VALUES (?, ?, ?)"
                " ON CONFLICT(event_id) DO UPDATE SET details = excluded.details,"
                " updated_at = excluded.updated_at",
                (event_id, blob, now),
            )
            self._db.commit()


_store: DetailsStore | None = None


def get_store() -> DetailsStore:
    global _store
    if _store is None:
        _store = DetailsStore(os.getenv("MCS_EVENT_DETAILS_DB", DEFAULT_DB))
    return _store


def set_store(store: DetailsStore | None) -> None:
    global _store
    _store = store
