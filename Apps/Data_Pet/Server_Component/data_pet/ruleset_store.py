"""Named YAML rulesets on disk (rulesets/<name>.yaml). The file stem is the name.

Copying never touches the original, so last year's ruleset stays as a record.
"""
from __future__ import annotations

import re
import threading
from dataclasses import dataclass, field
from pathlib import Path

from .ruleset import NAME_RE, Ruleset, load_ruleset

DEFAULT_NAME = "default"
_NAME_LINE = re.compile(r"^name:.*$", re.MULTILINE)


@dataclass(frozen=True)
class Entry:
    name: str
    ruleset: Ruleset | None
    errors: list[str] = field(default_factory=list)

    @property
    def version(self) -> int:
        return self.ruleset.ruleset_version if self.ruleset else 0


class RulesetError(Exception):
    """Bad copy/lookup request; message is safe to show operators."""


class RulesetStore:
    def __init__(self, directory: Path) -> None:
        self.directory = directory
        self._lock = threading.Lock()
        self._entries: dict[str, Entry] = {}
        self.reload()

    def reload(self) -> dict[str, Entry]:
        entries: dict[str, Entry] = {}
        for path in sorted(self.directory.glob("*.yaml")):
            name = path.stem
            if not NAME_RE.match(name):
                entries[name] = Entry(name, None, [f"file name {path.name!r} is not a valid ruleset name"])
                continue
            ruleset, errors = load_ruleset(path)
            if ruleset is not None and ruleset.name != name:
                errors = [f"name: {ruleset.name!r} does not match file name {name!r}"]
                ruleset = None
            entries[name] = Entry(name, ruleset, errors)
        with self._lock:
            self._entries = entries
        return entries

    def entries(self) -> list[Entry]:
        with self._lock:
            return list(self._entries.values())

    def get(self, name: str) -> Entry | None:
        with self._lock:
            return self._entries.get(name)

    def copy(self, from_name: str, to_name: str) -> Entry:
        if not NAME_RE.match(to_name or ""):
            raise RulesetError(f"{to_name!r} is not a valid ruleset name (a-z, 0-9, - and _)")
        src = self.directory / f"{from_name}.yaml"
        if not NAME_RE.match(from_name or "") or not src.is_file():
            raise RulesetError(f"ruleset {from_name!r} does not exist")
        dst = self.directory / f"{to_name}.yaml"
        text = src.read_text(encoding="utf-8")
        new_line = f"name: {to_name}"
        text = _NAME_LINE.sub(new_line, text, count=1) if _NAME_LINE.search(text) else f"{new_line}\n{text}"
        try:
            with dst.open("x", encoding="utf-8") as fh:  # never overwrite
                fh.write(text)
        except FileExistsError as err:
            raise RulesetError(f"ruleset {to_name!r} already exists") from err
        self.reload()
        return self.get(to_name)
