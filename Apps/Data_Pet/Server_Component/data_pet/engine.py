"""Creature rules engine. Pure: no database, no network, no clock reads.

Every function takes a Creature and returns a new one (plus what happened), so
callers decide when to persist. Stats are floats internally (decay is per
minute) and rounded for display. Fun at the core (D3): stats never drop below
their floor, nothing dies, refusals are gags that change nothing.
"""
from __future__ import annotations

import copy
from dataclasses import dataclass, field
from datetime import datetime, timedelta

from .ruleset import Action, EvolveWhen, MoodWhen, Ruleset


@dataclass
class Creature:
    player_id: bytes
    species: str
    stage: str
    stats: dict[str, float]
    hatched_at: datetime
    last_tick: datetime               # wall instant up to which catch-up was applied
    visit_started_at: datetime        # start of the current visit
    visits: int = 1
    age_open_minutes: float = 0.0
    visit_actions: dict[str, int] = field(default_factory=dict)  # this visit: action id -> uses
    visit_gains: dict[str, float] = field(default_factory=dict)  # this visit: "<action>.<stat>" -> gained
    care: dict[str, int] = field(default_factory=dict)           # lifetime: action id -> uses
    ruleset_version: int = 0


@dataclass(frozen=True)
class Outcome:
    creature: Creature
    reaction_key: str = ""
    evolved_to: str = ""
    refused: bool = False


class ActionError(Exception):
    """The request can't apply (unknown action, wrong stage, missing result)."""


def _clone(c: Creature) -> Creature:
    return copy.deepcopy(c)


def _clamp(value: float, low: float, high: float) -> float:
    return max(low, min(high, value))


# ---------------------------------------------------------------------------
# Lifecycle
# ---------------------------------------------------------------------------


def hatch(ruleset: Ruleset, player_id: bytes, now: datetime) -> Outcome:
    c = Creature(
        player_id=player_id,
        species=ruleset.species,
        stage=ruleset.stages[0].id,
        stats={s.id: float(s.start) for s in ruleset.stats},
        hatched_at=now,
        last_tick=now,
        visit_started_at=now,
        ruleset_version=ruleset.ruleset_version,
    )
    c, evolved = advance_stage(c, ruleset)
    return Outcome(c, reaction_key="hatch", evolved_to=evolved)


def reconcile(creature: Creature, ruleset: Ruleset) -> Creature:
    """Fit a creature saved under another ruleset: add new stats at `start`, remap stages."""
    c = _clone(creature)
    for s in ruleset.stats:
        c.stats.setdefault(s.id, float(s.start))
    c.species = c.species or ruleset.species
    if ruleset.stage(c.stage) is None:
        alias = ruleset.stage_aliases.get(c.stage)
        c.stage = alias if alias else _nearest_stage_by_age(ruleset, c.age_open_minutes / 60)
    c.ruleset_version = ruleset.ruleset_version
    return c


def _nearest_stage_by_age(ruleset: Ruleset, age_hours: float) -> str:
    """Stage with the highest required age (cheapest path from stages[0]) that is <= age."""
    required: dict[str, float] = {ruleset.stages[0].id: 0.0}
    frontier = [ruleset.stages[0].id]
    while frontier:
        nxt = []
        for sid in frontier:
            for t in ruleset.stage(sid).next:
                need = max(required[sid], t.when.min_age_hours or 0.0)
                if t.to not in required or need < required[t.to]:
                    required[t.to] = need
                    nxt.append(t.to)
        frontier = nxt
    reachable = [(need, i, s.id) for i, s in enumerate(ruleset.stages)
                 if (need := required.get(s.id)) is not None and need <= age_hours]
    return max(reachable)[2]  # ties go to the later (deeper) stage


def catch_up(creature: Creature, ruleset: Ruleset, open_minutes: float, now: datetime) -> Creature:
    """Age and decay by `open_minutes` of game time (already scaled), then mark `now`."""
    c = _clone(creature)
    open_minutes = max(0.0, open_minutes)
    for s in ruleset.stats:
        current = c.stats[s.id]
        if s.decay_per_hour and current > s.floor:
            c.stats[s.id] = max(s.floor, current - s.decay_per_hour * open_minutes / 60)
    c.age_open_minutes += open_minutes
    c.last_tick = now
    return c


def start_session(creature: Creature, ruleset: Ruleset, now: datetime) -> Outcome:
    """A plug-in. Counts as a new visit (with bonus) only after min_gap_hours."""
    c = _clone(creature)
    bonus = ruleset.visit_bonus
    reaction = ""
    if now - c.visit_started_at >= timedelta(hours=bonus.min_gap_hours):
        c.visits += 1
        c.visit_started_at = now
        c.visit_actions = {}
        c.visit_gains = {}
        _apply_effects(c, ruleset, bonus.effects)
        reaction = bonus.reaction
    c, evolved = advance_stage(c, ruleset)
    return Outcome(c, reaction_key="evolve" if evolved else reaction, evolved_to=evolved)


# ---------------------------------------------------------------------------
# Actions
# ---------------------------------------------------------------------------


def apply_action(creature: Creature, ruleset: Ruleset, action_id: str, result: str | None) -> Outcome:
    """result is "hit" / "miss" for TIMING_GAME, None for INSTANT."""
    action = ruleset.action(action_id)
    if action is None:
        raise ActionError(f"unknown action {action_id!r}")
    if not action.available_at(creature.stage):
        raise ActionError(f"action {action_id!r} is not available at stage {creature.stage!r}")
    if action.kind == "TIMING_GAME":
        if result not in ("hit", "miss"):
            raise ActionError(f"action {action_id!r} needs a HIT or MISS result")
        effects, reaction = action.results[result].effects, action.results[result].reaction
    else:
        effects, reaction = action.effects, action.reaction

    if _refused(creature, action):
        return Outcome(_clone(creature), reaction_key=action.refuse_reaction, refused=True)

    c = _clone(creature)
    uses = c.visit_actions.get(action.id, 0)
    scale = 0.5 if action.diminish_after_per_visit and uses >= action.diminish_after_per_visit else 1.0
    scaled = {k: v * scale for k, v in effects.items()}
    for stat_id, cap in action.per_visit_cap.items():
        if scaled.get(stat_id, 0) > 0:
            key = f"{action.id}.{stat_id}"
            room = max(0.0, cap - c.visit_gains.get(key, 0.0))
            scaled[stat_id] = min(scaled[stat_id], room)
            c.visit_gains[key] = c.visit_gains.get(key, 0.0) + scaled[stat_id]
    _apply_effects(c, ruleset, scaled)
    c.visit_actions[action.id] = uses + 1
    c.care[action.id] = c.care.get(action.id, 0) + 1
    c, evolved = advance_stage(c, ruleset)
    return Outcome(c, reaction_key=reaction, evolved_to=evolved)


def _refused(c: Creature, action: Action) -> bool:
    for stat_id, op, n in action.refusals():
        value = c.stats.get(stat_id, 0)
        if (op == "gt" and value > n) or (op == "lt" and value < n):
            return True
    return False


def _apply_effects(c: Creature, ruleset: Ruleset, effects: dict[str, float]) -> None:
    for stat_id, delta in effects.items():
        s = ruleset.stat(stat_id)
        current = c.stats.get(stat_id, float(s.start))
        low = min(s.floor, current)  # effects never push below the floor
        c.stats[stat_id] = _clamp(current + delta, low, s.max)


# ---------------------------------------------------------------------------
# Stages and moods
# ---------------------------------------------------------------------------


def advance_stage(creature: Creature, ruleset: Ruleset) -> tuple[Creature, str]:
    """Follow first-matching transitions (may chain). Returns the final new stage id, or ""."""
    c = _clone(creature)
    evolved = ""
    for _ in range(len(ruleset.stages)):
        stage = ruleset.stage(c.stage)
        target = next((t.to for t in stage.next if _evolve_ok(c, t.when)), None)
        if target is None:
            break
        c.stage = evolved = target
    return c, evolved


def _care_bias(c: Creature) -> str | None:
    if not c.care:
        return None
    top = max(c.care.values())
    leaders = [k for k, v in c.care.items() if v == top]
    return leaders[0] if len(leaders) == 1 else None


def _evolve_ok(c: Creature, w: EvolveWhen) -> bool:
    if w.hatched is False:
        return False  # every stored creature is hatched
    if w.min_age_hours is not None and c.age_open_minutes < w.min_age_hours * 60:
        return False
    if w.min_visits is not None and c.visits < w.min_visits:
        return False
    if any(c.stats.get(k, 0) < v for k, v in w.min.items()):
        return False
    if w.care_bias is not None and _care_bias(c) != w.care_bias:
        return False
    return True


def mood_for(creature: Creature, ruleset: Ruleset, *, event_open: bool) -> str:
    for rule in ruleset.moods:
        if _mood_ok(creature, rule.when, event_open):
            return rule.key
    return "neutral"


def _mood_ok(c: Creature, w: MoodWhen, event_open: bool) -> bool:
    if w.event_closed is not None and w.event_closed == event_open:
        return False
    if any(not c.stats.get(k, 0) < v for k, v in w.lt.items()):
        return False
    if any(not c.stats.get(k, 0) > v for k, v in w.gt.items()):
        return False
    return True


def display(value: float) -> int:
    return int(value + 0.5)
