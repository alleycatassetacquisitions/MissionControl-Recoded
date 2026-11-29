from __future__ import annotations

from datetime import datetime, timedelta, timezone
from pathlib import Path

import pytest
import yaml

from data_pet import engine
from data_pet.ruleset import Ruleset, load_ruleset

RULESETS = Path(__file__).resolve().parent.parent / "rulesets"
T0 = datetime(2027, 5, 13, 17, 0, tzinfo=timezone.utc)
PID = b"\x01" * 16


@pytest.fixture
def rs() -> Ruleset:
    ruleset, errors = load_ruleset(RULESETS / "neo-2027.yaml")
    assert not errors
    return ruleset


def _hatched(rs, **changes):
    c = engine.hatch(rs, PID, T0).creature
    for k, v in changes.items():
        setattr(c, k, v)
    return c


def test_hatch_chains_egg_to_baby(rs):
    out = engine.hatch(rs, PID, T0)
    assert out.creature.stage == "baby" and out.evolved_to == "baby"
    assert out.creature.stats == {"fullness": 80, "mood": 70, "bond": 0}
    assert out.creature.visits == 1


def test_decay_stops_at_floor(rs):
    c = engine.catch_up(_hatched(rs), rs, 60 * 1000, T0)
    assert c.stats["fullness"] == 20 and c.stats["mood"] == 20 and c.stats["bond"] == 0


def test_decay_is_proportional(rs):
    c = engine.catch_up(_hatched(rs), rs, 8 * 60, T0)
    assert c.stats["fullness"] == pytest.approx(40)
    assert c.age_open_minutes == 480


def test_catch_up_does_not_raise_stats_already_below_floor(rs):
    c = _hatched(rs)
    c.stats["mood"] = 10  # e.g. a ruleset raised the floor
    assert engine.catch_up(c, rs, 600, T0).stats["mood"] == 10


def test_effects_clamp_to_max(rs):
    out = engine.apply_action(_hatched(rs), rs, "play", "hit")
    out = engine.apply_action(out.creature, rs, "play", "hit")
    assert out.creature.stats["mood"] == 100


def test_refusal_is_a_gag(rs):
    c = _hatched(rs)
    c.stats["fullness"] = 95
    out = engine.apply_action(c, rs, "feed", None)
    assert out.refused and out.reaction_key == "too_full"
    assert out.creature.stats == c.stats and out.creature.care == {}


def test_per_visit_cap(rs):
    c = _hatched(rs)
    for _ in range(5):
        c = engine.apply_action(c, rs, "pet", None).creature
    assert c.stats["bond"] == 3


def test_cap_resets_next_visit(rs):
    c = _hatched(rs)
    for _ in range(4):
        c = engine.apply_action(c, rs, "pet", None).creature
    c = engine.start_session(c, rs, T0 + timedelta(hours=1)).creature  # +3 visit bonus
    c = engine.apply_action(c, rs, "pet", None).creature
    assert c.stats["bond"] == 3 + 3 + 1


def test_diminishing_returns(rs):
    c = _hatched(rs)
    c.stats["mood"] = 20
    for _ in range(3):
        c = engine.apply_action(c, rs, "play", "miss").creature
    assert c.stats["mood"] == 44
    c = engine.apply_action(c, rs, "play", "miss").creature
    assert c.stats["mood"] == 48


def test_short_replug_is_not_a_new_visit(rs):
    c = _hatched(rs)
    out = engine.start_session(c, rs, T0 + timedelta(minutes=10))
    assert out.creature.visits == 1 and out.reaction_key == ""
    out = engine.start_session(c, rs, T0 + timedelta(minutes=31))
    assert out.creature.visits == 2 and out.reaction_key == "greet"
    assert out.creature.stats["bond"] == 3


@pytest.mark.parametrize("bias,expected", [("feed", "adult_chonk"), ("pet", "adult_zoomer"), (None, "adult_zoomer")])
def test_branching_on_care_bias(rs, bias, expected):
    care = {"feed": 3, "pet": 3}
    if bias:
        care[bias] += 1
    c = _hatched(rs, stage="teen", visits=5, age_open_minutes=22 * 60, care=care)
    c.stats["bond"] = 25
    c, evolved = engine.advance_stage(c, rs)
    assert evolved == expected


def test_adult_needs_visits_and_bond_not_just_age(rs):
    c = _hatched(rs, stage="teen", visits=4, age_open_minutes=40 * 60)
    c.stats["bond"] = 99
    assert engine.advance_stage(c, rs)[1] == ""
    c.visits, c.stats["bond"] = 5, 24
    assert engine.advance_stage(c, rs)[1] == ""


def test_action_errors(rs):
    c = _hatched(rs)
    with pytest.raises(engine.ActionError, match="unknown"):
        engine.apply_action(c, rs, "dance", None)
    with pytest.raises(engine.ActionError, match="HIT or MISS"):
        engine.apply_action(c, rs, "play", None)
    egg = _hatched(rs, stage="egg")
    with pytest.raises(engine.ActionError, match="not available"):
        engine.apply_action(egg, rs, "feed", None)


def test_moods_in_order(rs):
    c = _hatched(rs)
    assert engine.mood_for(c, rs, event_open=False) == "sleeping"
    c.stats.update(fullness=30, mood=30)
    assert engine.mood_for(c, rs, event_open=True) == "hungry"
    c.stats.update(fullness=60)
    assert engine.mood_for(c, rs, event_open=True) == "bored"
    c.stats.update(fullness=80, mood=80)
    assert engine.mood_for(c, rs, event_open=True) == "happy"
    c.stats.update(mood=60)
    assert engine.mood_for(c, rs, event_open=True) == "neutral"


def _with(rs: Ruleset, **changes) -> Ruleset:
    raw = rs.model_dump()
    raw.update(changes)
    return Ruleset.model_validate(raw)


def test_reconcile_adds_new_stat_and_maps_aliases(rs):
    c = _hatched(rs, stage="kid")
    stats = rs.model_dump()["stats"] + [
        {"id": "energy", "label": "NRG", "start": 50, "max": 100, "floor": 10, "decay_per_hour": 1, "show": True}]
    newer = _with(rs, stats=stats, stage_aliases={"kid": "teen"}, ruleset_version=2)
    out = engine.reconcile(c, newer)
    assert out.stats["energy"] == 50 and out.stage == "teen" and out.ruleset_version == 2


@pytest.mark.parametrize("age_h,expected", [(1, "baby"), (10, "teen"), (30, "adult_zoomer")])
def test_reconcile_falls_back_to_nearest_stage_by_age(rs, age_h, expected):
    c = _hatched(rs, stage="gone", age_open_minutes=age_h * 60)
    assert engine.reconcile(c, rs).stage == expected
