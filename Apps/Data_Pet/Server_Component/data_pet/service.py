"""Device and admin flows: gate (event, registration, open hours) -> engine -> storage.

Kept apart from main.py so HTTP stays a thin protobuf shell.
"""
from __future__ import annotations

import logging
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Callable

from . import engine
from .event_clock import EventClock, McsUnavailable
from .mcs_client import RULESET_SETTING, McsClient
from .pb import pb
from .ruleset import Ruleset
from .ruleset_store import DEFAULT_NAME, Entry, RulesetStore
from .storage import LogRow, Storage, to_ms

_LOGGER = logging.getLogger(__name__)
REQUEST_RETENTION = timedelta(days=2)


class Unavailable(Exception):
    """503: DataPet can't serve right now (no valid ruleset, MCS down for a new player)."""


class Conflict(Exception):
    """409: the request doesn't fit the current state."""


class BadRequest(Exception):
    """400."""


class NotFound(Exception):
    """404."""


@dataclass
class Resolved:
    entry: Entry | None
    reason: str                    # "event" | "default_fallback"
    requested: str = ""            # ruleset named by the event, if any

    @property
    def ruleset(self) -> Ruleset | None:
        return self.entry.ruleset if self.entry else None


@dataclass
class Gate:
    status: int                    # pb.SessionStatus
    ruleset: Ruleset
    ruleset_name: str
    event_id: str
    event_open: bool
    creature: engine.Creature | None = field(default=None)


def player_bytes(raw: bytes) -> bytes:
    if len(raw) != 16:
        raise BadRequest("player_id must be a 16-byte UUID")
    return raw


def player_uuid_text(player_id: bytes) -> str:
    return str(uuid.UUID(bytes=player_id))


def parse_player_path(text: str) -> bytes:
    try:
        return uuid.UUID(text).bytes
    except ValueError as err:
        raise BadRequest(f"{text!r} is not a player UUID") from err


def event_id_bytes(event_id: str) -> bytes:
    try:
        return uuid.UUID(event_id).bytes
    except ValueError:
        return event_id.encode()


class DataPet:
    def __init__(
        self,
        *,
        store: Storage,
        rulesets: RulesetStore,
        clock: EventClock,
        mcs: McsClient,
        now: Callable[[], datetime] = lambda: datetime.now(timezone.utc),
    ) -> None:
        self.store = store
        self.rulesets = rulesets
        self.clock = clock
        self.mcs = mcs
        self.now = now

    # ---- ruleset choice ----

    def resolve_ruleset(self) -> Resolved:
        event = self.clock.state.event
        requested = (event.app_settings.get(RULESET_SETTING, "") if event else "").strip()
        if requested:
            entry = self.rulesets.get(requested)
            if entry and entry.ruleset:
                return Resolved(entry, "event", requested)
            _LOGGER.warning("ruleset %r named by the event is missing or invalid; using default", requested)
        entry = self.rulesets.get(DEFAULT_NAME)
        return Resolved(entry if entry and entry.ruleset else None, "default_fallback", requested)

    def ruleset_info(self, entry: Entry, active: bool) -> pb.RulesetInfo:
        return pb.RulesetInfo(name=entry.name, version=entry.version, active=active, errors=entry.errors)

    # ---- views ----

    def view(self, c: engine.Creature, rs: Ruleset, event_open: bool) -> pb.CreatureView:
        stage = rs.stage(c.stage)
        out = pb.CreatureView(
            player_id=c.player_id,
            species_id=c.species,
            stage_id=c.stage,
            stage_label=stage.label if stage else c.stage.upper()[:16],
            sprite_key=stage.sprite if stage else "",
            mood_key=engine.mood_for(c, rs, event_open=event_open),
            age_open_minutes=int(c.age_open_minutes),
            ruleset_version=rs.ruleset_version,
        )
        for s in rs.stats:
            if s.show:
                out.stats.add(id=s.id, label=s.label, value=engine.display(c.stats.get(s.id, s.start)), max=s.max)
        if event_open:
            for a in rs.actions:
                if a.available_at(c.stage):
                    av = out.actions.add(id=a.id, label=a.label, kind=pb.InteractionKind.Value(a.kind))
                    if a.timing:
                        av.timing.CopyFrom(pb.TimingGame(**a.timing.model_dump()))
        return out

    def action_response(self, rs: Ruleset, out: engine.Outcome, event_open: bool) -> pb.ActionResponse:
        return pb.ActionResponse(
            creature=self.view(out.creature, rs, event_open),
            reaction_key=out.reaction_key,
            reaction_text=rs.reaction_text(out.reaction_key),
            evolved_to=out.evolved_to,
        )

    # ---- gate ----

    async def gate(self, player_id: bytes) -> Gate:
        state = await self.clock.refresh()
        resolved = self.resolve_ruleset()
        if resolved.ruleset is None:
            raise Unavailable("no valid ruleset loaded (default.yaml missing or invalid)")
        rs, name = resolved.ruleset, resolved.entry.name
        creature = self.store.get(player_id)
        if creature is not None:
            creature = engine.reconcile(creature, rs)
        if state.event is None:
            if not state.mcs_reachable:
                raise Unavailable("MCS unreachable and no active event known")
            return Gate(pb.NO_ACTIVE_EVENT, rs, name, "", False, creature)
        event_id = state.event.event_id
        try:
            registered = await self.mcs.is_registered(player_uuid_text(player_id), event_id)
        except McsUnavailable as err:
            if creature is None:
                raise Unavailable(f"cannot check registration: {err}") from err
            registered = True  # an existing creature was registered once; don't lock it out
        if not registered:
            return Gate(pb.NOT_REGISTERED, rs, name, event_id, False, creature)
        is_open = self.clock.is_open(self.now(), rs.time.basis)
        status = pb.OK if is_open else pb.EVENT_CLOSED
        return Gate(status, rs, name, event_id, is_open, creature)

    def _catch_up(self, g: Gate, now: datetime) -> engine.Creature:
        c = g.creature
        minutes = self.clock.game_minutes(c.last_tick, now, g.ruleset.time.basis, g.ruleset.time.time_scale)
        return engine.catch_up(c, g.ruleset, minutes, now)

    # ---- device API ----

    async def session(self, req: pb.SessionRequest) -> pb.SessionResponse:
        player_id = player_bytes(req.player_id)
        g = await self.gate(player_id)
        if g.status in (pb.NOT_REGISTERED, pb.NO_ACTIVE_EVENT):
            return pb.SessionResponse(status=g.status)
        if g.creature is None:
            return pb.SessionResponse(status=g.status, needs_hatch=g.status == pb.OK)
        now = self.now()
        c = self._catch_up(g, now)
        reaction = ""
        if g.status == pb.OK:
            out = engine.start_session(c, g.ruleset, now)
            c, reaction = out.creature, out.reaction_key
        self.store.save(c, g.ruleset_name)
        return pb.SessionResponse(
            status=g.status,
            creature=self.view(c, g.ruleset, g.event_open),
            reaction_key=reaction,
            reaction_text=g.ruleset.reaction_text(reaction),
        )

    def _replay(self, request_id: bytes, player_id: bytes) -> bytes | None:
        if len(request_id) != 16:
            raise BadRequest("request_id must be 16 bytes")
        seen = self.store.replay(request_id)
        if seen is None:
            return None
        if seen[0] != player_id:
            raise Conflict("request_id was already used by another player")
        return seen[1]

    def _require_ok(self, g: Gate) -> None:
        if g.status != pb.OK:
            raise Conflict(pb.SessionStatus.Name(g.status))

    async def hatch(self, req: pb.HatchRequest) -> bytes:
        player_id = player_bytes(req.player_id)
        if (replayed := self._replay(req.request_id, player_id)) is not None:
            return replayed
        g = await self.gate(player_id)
        self._require_ok(g)
        now = self.now()
        if g.creature is not None:  # already hatched (e.g. a second FDN raced us)
            c = self._catch_up(g, now)
            resp = self.action_response(g.ruleset, engine.Outcome(c), g.event_open)
            body = resp.SerializeToString(deterministic=True)
            self.store.commit(c, g.ruleset_name, now=now, request_id=req.request_id, response=body)
            return body
        out = engine.hatch(g.ruleset, player_id, now)
        resp = self.action_response(g.ruleset, out, g.event_open)
        body = resp.SerializeToString(deterministic=True)
        log = LogRow(req.device_id, g.event_id, g.ruleset_name, g.ruleset.ruleset_version, "hatch", "",
                     False, out.reaction_key, "", out.creature.stage)
        self.store.commit(out.creature, g.ruleset_name, now=now, log=log,
                          request_id=req.request_id, response=body)
        self.store.prune_requests(now - REQUEST_RETENTION)
        return body

    async def action(self, req: pb.ActionRequest) -> bytes:
        player_id = player_bytes(req.player_id)
        if (replayed := self._replay(req.request_id, player_id)) is not None:
            return replayed
        g = await self.gate(player_id)
        self._require_ok(g)
        if g.creature is None:
            raise NotFound("no creature for this player; hatch first")
        result = {pb.HIT: "hit", pb.MISS: "miss"}.get(req.result)
        now = self.now()
        c = self._catch_up(g, now)
        before = c.stage
        try:
            out = engine.apply_action(c, g.ruleset, req.action_id, result)
        except engine.ActionError as err:
            if "HIT or MISS" in str(err):
                raise BadRequest(str(err)) from err
            raise Conflict(str(err)) from err
        resp = self.action_response(g.ruleset, out, g.event_open)
        body = resp.SerializeToString(deterministic=True)
        log = LogRow(req.device_id, g.event_id, g.ruleset_name, g.ruleset.ruleset_version, req.action_id,
                     result or "", out.refused, out.reaction_key, before, out.creature.stage)
        self.store.commit(out.creature, g.ruleset_name, now=now, log=log,
                          request_id=req.request_id, response=body)
        return body

    # ---- ops / admin ----

    async def health(self) -> pb.Health:
        state = await self.clock.refresh()
        resolved = self.resolve_ruleset()
        msg = pb.Health(ok=resolved.ruleset is not None, ruleset_reason=resolved.reason,
                        mcs_reachable=state.mcs_reachable)
        if resolved.entry is not None:
            msg.ruleset.CopyFrom(self.ruleset_info(resolved.entry, True))
        if state.event is not None:
            msg.active_event_id = event_id_bytes(state.event.event_id)
            basis = resolved.ruleset.time.basis if resolved.ruleset else "event_open_hours"
            msg.event_open = self.clock.is_open(self.now(), basis)
        return msg

    def admin_creature(self, player_id: bytes) -> pb.AdminCreature:
        c = self.store.get(player_id)
        if c is None:
            raise NotFound("no creature for this player")
        resolved = self.resolve_ruleset()
        if resolved.ruleset is None:
            raise Unavailable("no valid ruleset loaded")
        rs = resolved.ruleset
        c = engine.reconcile(c, rs)
        return pb.AdminCreature(
            creature=self.view(c, rs, self.clock.is_open(self.now(), rs.time.basis)),
            visits=c.visits,
            hatched_at_unix_ms=to_ms(c.hatched_at),
            last_visit_unix_ms=to_ms(c.visit_started_at),
        )

    def summary(self) -> pb.AdminSummary:
        event = self.clock.state.event
        tz = event.tz if event else timezone.utc
        local_midnight = self.now().astimezone(tz).replace(hour=0, minute=0, second=0, microsecond=0)
        total, today, by_stage = self.store.summary(local_midnight)
        return pb.AdminSummary(creatures=total, hatched_today=today, by_stage=by_stage)

    def ruleset_list(self) -> pb.RulesetList:
        active = self.resolve_ruleset().entry
        return pb.RulesetList(rulesets=[
            self.ruleset_info(e, active is not None and e.name == active.name) for e in self.rulesets.entries()
        ])

    def reload(self) -> pb.RulesetInfo:
        """Reload from disk; report the ruleset the event asks for (errors included)."""
        self.rulesets.reload()
        resolved = self.resolve_ruleset()
        wanted = self.rulesets.get(resolved.requested) if resolved.requested else resolved.entry
        if wanted is None:
            name = resolved.requested or DEFAULT_NAME
            return pb.RulesetInfo(name=name, errors=[f"ruleset {name!r} not found"])
        active = resolved.entry is not None and wanted.name == resolved.entry.name
        return self.ruleset_info(wanted, active)

    def report(self, since: datetime | None) -> pb.ActionReport:
        r = self.store.action_report(since)
        msg = pb.ActionReport(since_unix_ms=r["since_ms"], total_actions=r["total_actions"],
                              players=r["players"], evolutions=r["evolutions"], avg_visits=r["avg_visits"])
        for action_id, s in r["actions"]:
            msg.actions.add(action_id=action_id, uses=s["uses"], hits=s["hits"], misses=s["misses"],
                            refused=s["refused"])
        return msg
