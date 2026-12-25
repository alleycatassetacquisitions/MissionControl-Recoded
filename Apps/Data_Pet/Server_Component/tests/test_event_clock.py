from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

import pytest

from data_pet import simulate
from data_pet.event_clock import ActiveEvent, EventClock, McsUnavailable, schedule_from_rows
from data_pet.ruleset import load_ruleset

LA = ZoneInfo("America/Los_Angeles")
ROOT = Path(__file__).resolve().parent.parent
NEO = schedule_from_rows([(f"2027-05-1{d}", "10:00", "22:00") for d in range(3, 7)], "America/Los_Angeles")


def la(day, hh, mm=0, year=2027, month=5):
    return datetime(year, month, day, hh, mm, tzinfo=LA)


def test_overnight_is_not_counted():
    assert NEO.open_minutes(la(13, 20), la(14, 12)) == 4 * 60


def test_whole_event_is_48_open_hours():
    assert NEO.open_minutes(la(1, 0), la(30, 0)) == 48 * 60


def test_across_years_only_counts_this_event():
    last_year = datetime(2026, 5, 15, 12, tzinfo=LA)
    assert NEO.open_minutes(last_year, la(13, 12)) == 2 * 60


def test_after_midnight_close_and_dst_safe():
    late = schedule_from_rows([("2027-03-13", "20:00", "02:00")], "America/Los_Angeles")  # DST starts 03-14 02:00
    assert late.open_minutes(datetime(2027, 3, 13, tzinfo=LA), datetime(2027, 3, 15, tzinfo=LA)) == 6 * 60
    assert late.is_open(datetime(2027, 3, 14, 1, 30, tzinfo=LA))


def test_is_open_boundaries():
    assert NEO.is_open(la(13, 10)) and not NEO.is_open(la(13, 22)) and not NEO.is_open(la(17, 12))


class Source:
    def __init__(self, event):
        self.event, self.calls, self.fail = event, 0, False

    async def active_event(self):
        self.calls += 1
        if self.fail:
            raise McsUnavailable("down")
        return self.event


async def test_clock_caches_and_keeps_last_value_when_mcs_down():
    t = [0.0]
    src = Source(ActiveEvent("e1", NEO))
    clock = EventClock(src, refresh_seconds=60, monotonic=lambda: t[0])
    await clock.refresh()
    await clock.refresh()
    assert src.calls == 1
    t[0] = 61
    src.fail = True
    state = await clock.refresh()
    assert state.event.event_id == "e1" and state.mcs_reachable is False


def test_time_scale_and_no_schedule_modes():
    clock = EventClock(Source(None), no_schedule="wall_clock")
    clock.state.event = ActiveEvent("e1", None)
    t0, t1 = la(13, 1), la(13, 2)
    assert clock.game_minutes(t0, t1, "event_open_hours", 60.0) == 3600
    assert clock.is_open(t0, "event_open_hours")
    closed = EventClock(Source(None), no_schedule="closed")
    closed.state.event = ActiveEvent("e1", None)
    assert closed.game_minutes(t0, t1, "event_open_hours", 1.0) == 0
    assert not closed.is_open(t0, "event_open_hours")
    assert closed.is_open(t0, "wall_clock")


def test_no_active_event_is_closed():
    clock = EventClock(Source(None))
    assert not clock.is_open(la(13, 12), "wall_clock")
    assert clock.game_minutes(la(13, 11), la(13, 12), "wall_clock", 1) == 0


def test_simulated_neo_matches_plan_timing():
    """Plan's timing table: teen end of day 1 / early day 2, adult day 2 evening to day 3."""
    ruleset, _ = load_ruleset(ROOT / "rulesets" / "neo-2027.yaml")
    schedule = simulate.load_event(ROOT / "sim" / "neo-fake-event.yaml")
    rows = simulate.run(ruleset, schedule, simulate.parse_visits(simulate.DEFAULT_VISITS, schedule),
                        simulate.parse_actions("feed,play:hit,pet"))
    first = {}
    for r in rows:
        first.setdefault(r.stage, r.when.astimezone(LA))
    assert first["teen"].day in (13, 14)
    assert first["adult_zoomer"] >= la(14, 17) and first["adult_zoomer"].day <= 15


def test_simulate_cli_prints_timeline(capsys):
    rc = simulate.main(["--ruleset", str(ROOT / "rulesets" / "neo-2027.yaml"),
                        "--event", str(ROOT / "sim" / "neo-fake-event.yaml")])
    assert rc == 0
    out = capsys.readouterr().out
    assert "EVOLVED -> teen" in out and "d4 12:00" in out
