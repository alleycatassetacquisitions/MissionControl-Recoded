"""SQLite storage at /opt/data_pet/data_pet.db.

- creatures: one row per player; the stat / per-visit / care maps live in
  creature_values (kind, key, value) so a new stat needs no migration.
- action_log: every action ever taken (tuning, analytics, reports).
- request_ids: the serialized response for each request_id, so a retry gets
  the exact same bytes and is never applied twice.
"""
from __future__ import annotations

import sqlite3
import threading
from collections import Counter
from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path

from .engine import Creature

_SCHEMA = """
CREATE TABLE IF NOT EXISTS creatures (
    player_id BLOB PRIMARY KEY,
    species TEXT NOT NULL,
    stage TEXT NOT NULL,
    visits INTEGER NOT NULL,
    age_open_minutes REAL NOT NULL,
    hatched_at_ms INTEGER NOT NULL,
    last_tick_ms INTEGER NOT NULL,
    visit_started_at_ms INTEGER NOT NULL,
    ruleset_name TEXT NOT NULL,
    ruleset_version INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS creature_values (
    player_id BLOB NOT NULL REFERENCES creatures(player_id) ON DELETE CASCADE,
    kind TEXT NOT NULL,          -- stat | visit_action | visit_gain | care
    key TEXT NOT NULL,
    value REAL NOT NULL,
    PRIMARY KEY (player_id, kind, key)
);
CREATE TABLE IF NOT EXISTS action_log (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    at_ms INTEGER NOT NULL,
    player_id BLOB NOT NULL,
    device_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    ruleset_name TEXT NOT NULL,
    ruleset_version INTEGER NOT NULL,
    action_id TEXT NOT NULL,     -- includes "hatch"
    result TEXT NOT NULL,        -- "" | hit | miss
    refused INTEGER NOT NULL,
    reaction TEXT NOT NULL,
    stage_before TEXT NOT NULL,
    stage_after TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS action_log_at ON action_log(at_ms);
CREATE TABLE IF NOT EXISTS request_ids (
    request_id BLOB PRIMARY KEY,
    player_id BLOB NOT NULL,
    response BLOB NOT NULL,
    at_ms INTEGER NOT NULL
);
"""

_MAPS = {"stat": "stats", "visit_action": "visit_actions", "visit_gain": "visit_gains", "care": "care"}
_INT_MAPS = {"visit_actions", "care"}


def to_ms(dt: datetime) -> int:
    return int(dt.timestamp() * 1000)


def from_ms(ms: int) -> datetime:
    return datetime.fromtimestamp(ms / 1000, tz=timezone.utc)


@dataclass(frozen=True)
class LogRow:
    device_id: str
    event_id: str
    ruleset_name: str
    ruleset_version: int
    action_id: str
    result: str
    refused: bool
    reaction: str
    stage_before: str
    stage_after: str


class Storage:
    def __init__(self, path: str | Path) -> None:
        self.path = str(path)
        if self.path != ":memory:":
            Path(self.path).parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._db = sqlite3.connect(self.path, check_same_thread=False, isolation_level=None)
        self._db.execute("PRAGMA foreign_keys = ON")
        if self.path != ":memory:":
            self._db.execute("PRAGMA journal_mode = WAL")
        self._db.executescript(_SCHEMA)

    @contextmanager
    def transaction(self):
        with self._lock:
            self._db.execute("BEGIN IMMEDIATE")
            try:
                yield self._db
            except BaseException:
                self._db.execute("ROLLBACK")
                raise
            self._db.execute("COMMIT")

    # ---- creatures ----

    def get(self, player_id: bytes) -> Creature | None:
        with self._lock:
            row = self._db.execute(
                "SELECT species, stage, visits, age_open_minutes, hatched_at_ms, last_tick_ms,"
                " visit_started_at_ms, ruleset_version FROM creatures WHERE player_id = ?",
                (player_id,),
            ).fetchone()
            if row is None:
                return None
            values = self._db.execute(
                "SELECT kind, key, value FROM creature_values WHERE player_id = ?", (player_id,)
            ).fetchall()
        maps: dict[str, dict] = {attr: {} for attr in _MAPS.values()}
        for kind, key, value in values:
            attr = _MAPS[kind]
            maps[attr][key] = int(value) if attr in _INT_MAPS else value
        return Creature(
            player_id=player_id, species=row[0], stage=row[1], visits=row[2],
            age_open_minutes=row[3], hatched_at=from_ms(row[4]), last_tick=from_ms(row[5]),
            visit_started_at=from_ms(row[6]), ruleset_version=row[7], **maps,
        )

    def _save(self, db: sqlite3.Connection, c: Creature, ruleset_name: str) -> None:
        db.execute(
            "INSERT INTO creatures (player_id, species, stage, visits, age_open_minutes, hatched_at_ms,"
            " last_tick_ms, visit_started_at_ms, ruleset_name, ruleset_version)"
            " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)"
            " ON CONFLICT(player_id) DO UPDATE SET species=excluded.species, stage=excluded.stage,"
            " visits=excluded.visits, age_open_minutes=excluded.age_open_minutes,"
            " last_tick_ms=excluded.last_tick_ms, visit_started_at_ms=excluded.visit_started_at_ms,"
            " ruleset_name=excluded.ruleset_name, ruleset_version=excluded.ruleset_version",
            (c.player_id, c.species, c.stage, c.visits, c.age_open_minutes, to_ms(c.hatched_at),
             to_ms(c.last_tick), to_ms(c.visit_started_at), ruleset_name, c.ruleset_version),
        )
        db.execute("DELETE FROM creature_values WHERE player_id = ?", (c.player_id,))
        db.executemany(
            "INSERT INTO creature_values (player_id, kind, key, value) VALUES (?, ?, ?, ?)",
            [(c.player_id, kind, key, float(value))
             for kind, attr in _MAPS.items() for key, value in getattr(c, attr).items()],
        )

    def save(self, c: Creature, ruleset_name: str) -> None:
        with self.transaction() as db:
            self._save(db, c, ruleset_name)

    def commit(
        self,
        c: Creature,
        ruleset_name: str,
        *,
        now: datetime,
        log: LogRow | None = None,
        request_id: bytes = b"",
        response: bytes = b"",
    ) -> None:
        """Save the creature, its log row and the retry record atomically."""
        with self.transaction() as db:
            self._save(db, c, ruleset_name)
            if log is not None:
                db.execute(
                    "INSERT INTO action_log (at_ms, player_id, device_id, event_id, ruleset_name,"
                    " ruleset_version, action_id, result, refused, reaction, stage_before, stage_after)"
                    " VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    (to_ms(now), c.player_id, log.device_id, log.event_id, log.ruleset_name,
                     log.ruleset_version, log.action_id, log.result, int(log.refused), log.reaction,
                     log.stage_before, log.stage_after),
                )
            if request_id:
                db.execute(
                    "INSERT INTO request_ids (request_id, player_id, response, at_ms) VALUES (?, ?, ?, ?)",
                    (request_id, c.player_id, response, to_ms(now)),
                )

    def delete(self, player_id: bytes) -> bool:
        with self.transaction() as db:
            cur = db.execute("DELETE FROM creatures WHERE player_id = ?", (player_id,))
            return cur.rowcount > 0

    # ---- retries ----

    def replay(self, request_id: bytes) -> tuple[bytes, bytes] | None:
        """(player_id, stored response) for a request_id seen before."""
        with self._lock:
            row = self._db.execute(
                "SELECT player_id, response FROM request_ids WHERE request_id = ?", (request_id,)
            ).fetchone()
        return (row[0], row[1]) if row else None

    def prune_requests(self, older_than: datetime) -> int:
        with self.transaction() as db:
            return db.execute("DELETE FROM request_ids WHERE at_ms < ?", (to_ms(older_than),)).rowcount

    # ---- summaries and reports ----

    def summary(self, hatched_since: datetime) -> tuple[int, int, dict[str, int]]:
        with self._lock:
            total = self._db.execute("SELECT COUNT(*) FROM creatures").fetchone()[0]
            today = self._db.execute(
                "SELECT COUNT(*) FROM creatures WHERE hatched_at_ms >= ?", (to_ms(hatched_since),)
            ).fetchone()[0]
            by_stage = dict(self._db.execute("SELECT stage, COUNT(*) FROM creatures GROUP BY stage").fetchall())
        return total, today, by_stage

    def action_report(self, since: datetime | None = None) -> dict:
        since_ms = to_ms(since) if since else 0
        with self._lock:
            rows = self._db.execute(
                "SELECT action_id, result, refused, player_id, stage_before, stage_after"
                " FROM action_log WHERE at_ms >= ?", (since_ms,),
            ).fetchall()
            avg_visits = self._db.execute("SELECT AVG(visits) FROM creatures").fetchone()[0] or 0.0
        actions: dict[str, Counter] = {}
        evolutions: Counter = Counter()
        players = set()
        for action_id, result, refused, player_id, before, after in rows:
            players.add(player_id)
            if after != before:
                evolutions[after] += 1
            if action_id == "hatch":
                continue
            stat = actions.setdefault(action_id, Counter())
            stat["uses"] += 1
            stat["refused"] += refused
            if result:
                stat[{"hit": "hits", "miss": "misses"}[result]] += 1
        return {
            "since_ms": since_ms,
            "total_actions": sum(s["uses"] for s in actions.values()),
            "players": len(players),
            "actions": sorted(actions.items(), key=lambda kv: (-kv[1]["uses"], kv[0])),
            "evolutions": dict(evolutions),
            "avg_visits": float(avg_visits),
        }
