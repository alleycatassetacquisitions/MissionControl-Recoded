"""Balancing report from action_log (M7), straight from the SQLite file.

    python -m data_pet.report --db /opt/data_pet/data_pet.db [--since 2027-05-13]
"""
from __future__ import annotations

import argparse
import sys
from datetime import datetime, timezone

from .storage import Storage


def format_report(r: dict) -> str:
    lines = [
        f"actions: {r['total_actions']}   players: {r['players']}   avg visits per creature: {r['avg_visits']:.1f}",
        "",
        f"{'action':<16}{'uses':>6}{'hits':>6}{'misses':>8}{'refused':>9}",
    ]
    for action_id, s in r["actions"]:
        lines.append(f"{action_id:<16}{s['uses']:>6}{s['hits']:>6}{s['misses']:>8}{s['refused']:>9}")
    if r["evolutions"]:
        lines += ["", "stages reached by action: " + ", ".join(f"{k} x{v}" for k, v in sorted(r["evolutions"].items()))]
    return "\n".join(lines)


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="python -m data_pet.report", description=__doc__.split("\n")[0])
    p.add_argument("--db", default="/opt/data_pet/data_pet.db")
    p.add_argument("--since", help="YYYY-MM-DD (UTC)")
    args = p.parse_args(argv)
    since = datetime.fromisoformat(args.since).replace(tzinfo=timezone.utc) if args.since else None
    print(format_report(Storage(args.db).action_report(since)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
