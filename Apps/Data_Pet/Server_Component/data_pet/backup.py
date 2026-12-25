"""Nightly SQLite backup and restore (M6).

    python -m data_pet.backup backup  [--db PATH] [--dir DIR] [--keep 14]
    python -m data_pet.backup restore FILE [--db PATH]     # stop data-pet first

Uses SQLite's online backup API, so a backup taken while the server runs is
consistent. Restore checks the file is a DataPet database before replacing.
"""
from __future__ import annotations

import argparse
import sqlite3
import sys
from datetime import datetime, timezone
from pathlib import Path

DEFAULT_DB = "/opt/data_pet/data_pet.db"
DEFAULT_DIR = "/opt/data_pet/backups"
REQUIRED_TABLES = {"creatures", "creature_values", "action_log", "request_ids"}


def backup(db: Path, directory: Path, keep: int, now: datetime | None = None) -> Path:
    directory.mkdir(parents=True, exist_ok=True)
    stamp = (now or datetime.now(timezone.utc)).strftime("%Y%m%d-%H%M%S")
    target = directory / f"data_pet-{stamp}.db"
    src = sqlite3.connect(f"file:{db}?mode=ro", uri=True)
    dst = sqlite3.connect(target)
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()
    for old in sorted(directory.glob("data_pet-*.db"))[:-keep]:
        old.unlink()
    return target


def check(path: Path) -> None:
    con = sqlite3.connect(f"file:{path}?mode=ro", uri=True)
    try:
        if con.execute("PRAGMA integrity_check").fetchone()[0] != "ok":
            raise ValueError(f"{path} failed integrity_check")
        tables = {r[0] for r in con.execute("SELECT name FROM sqlite_master WHERE type='table'")}
    finally:
        con.close()
    if missing := REQUIRED_TABLES - tables:
        raise ValueError(f"{path} is not a DataPet database (missing {', '.join(sorted(missing))})")


def restore(file: Path, db: Path) -> None:
    check(file)
    src = sqlite3.connect(f"file:{file}?mode=ro", uri=True)
    dst = sqlite3.connect(db)
    try:
        src.backup(dst)
    finally:
        dst.close()
        src.close()


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="python -m data_pet.backup")
    sub = p.add_subparsers(dest="cmd", required=True)
    b = sub.add_parser("backup")
    b.add_argument("--db", default=DEFAULT_DB, type=Path)
    b.add_argument("--dir", default=DEFAULT_DIR, type=Path)
    b.add_argument("--keep", default=14, type=int)
    r = sub.add_parser("restore")
    r.add_argument("file", type=Path)
    r.add_argument("--db", default=DEFAULT_DB, type=Path)
    args = p.parse_args(argv)
    try:
        if args.cmd == "backup":
            print(backup(args.db, args.dir, max(1, args.keep)))
        else:
            restore(args.file, args.db)
            print(f"restored {args.file} -> {args.db}")
    except (sqlite3.Error, ValueError, OSError) as err:
        print(f"error: {err}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
