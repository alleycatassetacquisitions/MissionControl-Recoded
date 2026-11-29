"""Pace a ruleset without walking to an FDN.

    python -m data_pet.simulate --ruleset rulesets/neo-2027.yaml \
        --event sim/neo-fake-event.yaml \
        --visits "d1 10:00, d1 16:00, d2 12:00, d2 19:00, d3 11:00, d3 18:00, d4 12:00" \
        --actions "feed,play:hit,pet"

Each visit plugs in (catch-up + visit bonus), then runs the actions in order.
The first visit hatches. Prints stats and stage at every visit.
"""
from __future__ import annotations

import argparse
import sys
from dataclasses import dataclass
from datetime import datetime, timedelta
from pathlib import Path

import yaml

from . import engine
from .event_clock import Schedule, parse_hhmm, schedule_from_rows
from .ruleset import Ruleset, load_ruleset

DEFAULT_VISITS = "d1 10:00, d1 16:00, d2 12:00, d2 19:00, d3 11:00, d3 18:00, d4 12:00"


def load_event(path: Path) -> Schedule:
    raw = yaml.safe_load(path.read_text(encoding="utf-8"))
    rows = [(str(d["date"]), str(d["opens_at"]), str(d["closes_at"])) for d in raw["schedule"]]
    return schedule_from_rows(rows, raw.get("timezone", "UTC"))


def parse_visits(text: str, schedule: Schedule) -> list[datetime]:
    first = schedule.days[0].date
    out = []
    for part in filter(None, (p.strip() for p in text.split(","))):
        day, _, hhmm = part.partition(" ")
        if not day.lower().startswith("d"):
            raise ValueError(f"visit {part!r}: expected 'd<N> HH:MM'")
        when = datetime.combine(first + timedelta(days=int(day[1:]) - 1), parse_hhmm(hhmm), schedule.tz)
        out.append(when)
    return sorted(out)


def parse_actions(text: str) -> list[tuple[str, str | None]]:
    out = []
    for part in filter(None, (p.strip() for p in text.split(","))):
        action, _, result = part.partition(":")
        out.append((action, result or None))
    return out


@dataclass
class Row:
    when: datetime
    stage: str
    age_hours: float
    visits: int
    stats: dict[str, float]
    mood: str
    notes: list[str]


def run(ruleset: Ruleset, schedule: Schedule, visits: list[datetime],
        actions: list[tuple[str, str | None]]) -> list[Row]:
    scale, basis = ruleset.time.time_scale, ruleset.time.basis
    rows: list[Row] = []
    creature = None
    for when in visits:
        notes: list[str] = []
        open_now = basis == "wall_clock" or schedule.is_open(when)
        if creature is None:
            out = engine.hatch(ruleset, b"\0" * 16, when)
            notes.append(f"hatched -> {out.creature.stage}")
        else:
            if basis == "wall_clock":
                minutes = (when - creature.last_tick).total_seconds() / 60 * scale
            else:
                minutes = schedule.open_minutes(creature.last_tick, when) * scale
            creature = engine.catch_up(creature, ruleset, minutes, when)
            out = engine.start_session(creature, ruleset, when)
            if out.reaction_key:
                notes.append(out.reaction_key)
            if out.evolved_to:
                notes.append(f"EVOLVED -> {out.evolved_to}")
        creature = out.creature
        if not open_now:
            notes.append("(event closed: no actions)")
        else:
            for action_id, result in actions:
                try:
                    out = engine.apply_action(creature, ruleset, action_id, result)
                except engine.ActionError as err:
                    notes.append(f"{action_id}: {err}")
                    continue
                creature = out.creature
                tag = f"{action_id}{':' + result if result else ''}"
                notes.append(f"{tag}={out.reaction_key}" + (" (refused)" if out.refused else ""))
                if out.evolved_to:
                    notes.append(f"EVOLVED -> {out.evolved_to}")
        rows.append(Row(when, creature.stage, creature.age_open_minutes / 60, creature.visits,
                        dict(creature.stats), engine.mood_for(creature, ruleset, event_open=open_now), notes))
    return rows


def format_rows(rows: list[Row], ruleset: Ruleset, schedule: Schedule) -> str:
    first = schedule.days[0].date
    stat_ids = [s.id for s in ruleset.stats]
    head = ["when", "stage", "age_h", "visits", *stat_ids, "feeling", "what happened"]
    lines = []
    for r in rows:
        local = r.when.astimezone(schedule.tz)
        when = f"d{(local.date() - first).days + 1} {local:%H:%M}"
        lines.append([when, r.stage, f"{r.age_hours:.1f}", str(r.visits),
                      *(str(engine.display(r.stats[s])) for s in stat_ids), r.mood, "; ".join(r.notes)])
    widths = [max(len(h), *(len(l[i]) for l in lines)) for i, h in enumerate(head[:-1])]
    fmt = lambda cells: "  ".join(c.ljust(w) for c, w in zip(cells, widths)) + "  " + cells[-1]  # noqa: E731
    return "\n".join([fmt(head), fmt(["-" * w for w in widths] + ["-" * 13]), *map(fmt, lines)])


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="python -m data_pet.simulate", description=__doc__.split("\n")[0])
    p.add_argument("--ruleset", required=True, type=Path)
    p.add_argument("--event", required=True, type=Path, help="YAML with timezone + schedule[]")
    p.add_argument("--visits", default=DEFAULT_VISITS, help='e.g. "d1 10:00, d1 16:00, d2 12:00"')
    p.add_argument("--actions", default="feed,play:hit,pet", help="per visit, e.g. feed,play:miss,pet")
    args = p.parse_args(argv)

    ruleset, errors = load_ruleset(args.ruleset)
    if ruleset is None:
        print("ruleset is invalid:\n  " + "\n  ".join(errors), file=sys.stderr)
        return 2
    schedule = load_event(args.event)
    rows = run(ruleset, schedule, parse_visits(args.visits, schedule), parse_actions(args.actions))
    print(f"{ruleset.name} v{ruleset.ruleset_version} | time_scale {ruleset.time.time_scale} | {ruleset.time.basis}")
    print(format_rows(rows, ruleset, schedule))
    return 0


if __name__ == "__main__":
    sys.exit(main())
