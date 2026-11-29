"""Ruleset schema (D4): stats, stages, actions and moods are data, not code.

The engine only knows rule *shapes*. Load with `load_ruleset(path)`; validation
problems come back as a list of strings, never an exception, so /health and the
reload endpoint can show them.
"""
from __future__ import annotations

import fnmatch
import re
from pathlib import Path
from typing import Literal

import yaml
from pydantic import BaseModel, ConfigDict, Field, ValidationError, field_validator, model_validator

# Firmware limits (data_pet.options): labels/ids up to 16 chars, ~6 bars and menu items.
MAX_LABEL = 16
MAX_SHOWN_STATS = 6
MAX_ACTIONS_PER_STAGE = 6
NAME_RE = re.compile(r"^[a-z0-9][a-z0-9_-]{0,47}$")
_CMP_RE = re.compile(r"^(?P<stat>.+)_(?P<op>gt|lt)$")


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid", frozen=True)


Label = Field(min_length=1, max_length=MAX_LABEL)
Id = Field(min_length=1, max_length=MAX_LABEL, pattern=r"^[a-z0-9_]+$")


class TimeConfig(_Strict):
    basis: Literal["event_open_hours", "wall_clock"] = "event_open_hours"
    time_scale: float = Field(1.0, gt=0)


class Stat(_Strict):
    id: str = Id
    label: str = Label
    start: int
    max: int
    floor: int = 0
    decay_per_hour: float = Field(0, ge=0)
    show: bool = True

    @model_validator(mode="after")
    def _bounds(self):
        if not (self.floor <= self.max) or not (0 <= self.start <= self.max):
            raise ValueError(f"stat {self.id}: need floor <= max and 0 <= start <= max")
        return self


class EvolveWhen(_Strict):
    hatched: bool | None = None
    min_age_hours: float | None = Field(None, ge=0)
    min_visits: int | None = Field(None, ge=0)
    min: dict[str, int] = Field(default_factory=dict)
    care_bias: str | None = None


class Transition(_Strict):
    to: str
    when: EvolveWhen = EvolveWhen()


class Stage(_Strict):
    id: str = Id
    label: str = Label
    sprite: str = Field(min_length=1, max_length=32)
    next: list[Transition] = Field(default_factory=list)


class TimingGame(_Strict):
    zone_start: int = Field(ge=0, le=100)
    zone_width: int = Field(gt=0, le=100)
    speed: int = Field(gt=0)
    rounds: int = Field(1, gt=0)


class Outcome(_Strict):
    effects: dict[str, int] = Field(default_factory=dict)
    reaction: str = ""


class Action(_Strict):
    id: str = Id
    label: str = Label
    kind: Literal["INSTANT", "TIMING_GAME"]
    stages: list[str] = Field(min_length=1)       # fnmatch patterns, e.g. adult_*
    effects: dict[str, int] = Field(default_factory=dict)
    reaction: str = ""
    refuse_if: dict[str, int] = Field(default_factory=dict)  # {<stat>_gt: n, <stat>_lt: n}
    refuse_reaction: str = "refuse"
    timing: TimingGame | None = None
    results: dict[Literal["hit", "miss"], Outcome] = Field(default_factory=dict)
    diminish_after_per_visit: int | None = Field(None, gt=0)
    per_visit_cap: dict[str, int] = Field(default_factory=dict)

    @field_validator("refuse_if")
    @classmethod
    def _refuse_keys(cls, v: dict[str, int]):
        for key in v:
            if not _CMP_RE.match(key):
                raise ValueError(f"refuse_if key {key!r} must look like <stat>_gt or <stat>_lt")
        return v

    @model_validator(mode="after")
    def _kind_shape(self):
        if self.kind == "TIMING_GAME":
            if self.timing is None or set(self.results) != {"hit", "miss"}:
                raise ValueError(f"action {self.id}: TIMING_GAME needs timing and results.hit/miss")
        elif self.timing is not None or self.results:
            raise ValueError(f"action {self.id}: INSTANT takes effects, not timing/results")
        return self

    def refusals(self) -> list[tuple[str, str, int]]:
        out = []
        for key, n in self.refuse_if.items():
            m = _CMP_RE.match(key)
            out.append((m["stat"], m["op"], n))
        return out

    def available_at(self, stage_id: str) -> bool:
        return any(fnmatch.fnmatchcase(stage_id, pat) for pat in self.stages)


class VisitBonus(_Strict):
    min_gap_hours: float = Field(0.5, ge=0)
    effects: dict[str, int] = Field(default_factory=dict)
    reaction: str = ""


class MoodWhen(_Strict):
    event_closed: bool | None = None
    lt: dict[str, int] = Field(default_factory=dict)
    gt: dict[str, int] = Field(default_factory=dict)


class MoodRule(_Strict):
    key: str = Id
    when: MoodWhen = MoodWhen()


class Ruleset(_Strict):
    ruleset_version: int = Field(ge=1)
    name: str
    species: str = Field("blob", min_length=1, max_length=MAX_LABEL)
    time: TimeConfig = TimeConfig()
    stats: list[Stat] = Field(min_length=1)
    stages: list[Stage] = Field(min_length=1)     # stages[0] is where a hatch starts
    actions: list[Action] = Field(default_factory=list)
    visit_bonus: VisitBonus = VisitBonus()
    moods: list[MoodRule] = Field(min_length=1)
    reactions: dict[str, str] = Field(default_factory=dict)  # reaction key -> text (<= 64 chars)
    stage_aliases: dict[str, str] = Field(default_factory=dict)  # retired stage id -> stage id

    @model_validator(mode="after")
    def _references(self):
        errors: list[str] = []
        stat_ids = [s.id for s in self.stats]
        stage_ids = [s.id for s in self.stages]
        action_ids = [a.id for a in self.actions]
        for kind, ids in (("stat", stat_ids), ("stage", stage_ids), ("action", action_ids)):
            dupes = sorted({i for i in ids if ids.count(i) > 1})
            if dupes:
                errors.append(f"duplicate {kind} ids: {', '.join(dupes)}")
        stats, stages = set(stat_ids), set(stage_ids)

        def stat_refs(where: str, keys):
            for key in keys:
                if key not in stats:
                    errors.append(f"{where}: unknown stat {key!r}")

        if sum(s.show for s in self.stats) > MAX_SHOWN_STATS:
            errors.append(f"at most {MAX_SHOWN_STATS} stats can have show: true")
        for stage in self.stages:
            for t in stage.next:
                if t.to not in stages:
                    errors.append(f"stage {stage.id}: next.to unknown stage {t.to!r}")
                stat_refs(f"stage {stage.id} -> {t.to}", t.when.min)
                if t.when.care_bias is not None and t.when.care_bias not in action_ids:
                    errors.append(f"stage {stage.id} -> {t.to}: care_bias unknown action {t.when.care_bias!r}")
            available = [a.id for a in self.actions if a.available_at(stage.id)]
            if len(available) > MAX_ACTIONS_PER_STAGE:
                errors.append(f"stage {stage.id}: {len(available)} actions, firmware shows at most {MAX_ACTIONS_PER_STAGE}")
        for action in self.actions:
            stat_refs(f"action {action.id} effects", action.effects)
            stat_refs(f"action {action.id} per_visit_cap", action.per_visit_cap)
            stat_refs(f"action {action.id} refuse_if", [s for s, _, _ in action.refusals()])
            for name, outcome in action.results.items():
                stat_refs(f"action {action.id} results.{name}", outcome.effects)
            if not any(action.available_at(s) for s in stage_ids):
                errors.append(f"action {action.id}: stages {action.stages} match no stage")
        stat_refs("visit_bonus", self.visit_bonus.effects)
        for mood in self.moods:
            stat_refs(f"mood {mood.key}", [*mood.when.lt, *mood.when.gt])
        for old, new in self.stage_aliases.items():
            if new not in stages:
                errors.append(f"stage_aliases: {old} -> unknown stage {new!r}")
        for key, text in self.reactions.items():
            if len(text) > 64:
                errors.append(f"reaction {key}: text longer than 64 characters")
        if errors:
            raise ValueError("; ".join(errors))
        return self

    # ---- lookups used by the engine ----
    def stat(self, stat_id: str) -> Stat | None:
        return next((s for s in self.stats if s.id == stat_id), None)

    def stage(self, stage_id: str) -> Stage | None:
        return next((s for s in self.stages if s.id == stage_id), None)

    def action(self, action_id: str) -> Action | None:
        return next((a for a in self.actions if a.id == action_id), None)

    def reaction_text(self, key: str) -> str:
        return self.reactions.get(key, "")


def _format(err: ValidationError) -> list[str]:
    out = []
    for e in err.errors():
        loc = ".".join(str(p) for p in e["loc"])
        msg = e["msg"].removeprefix("Value error, ")
        out.append(f"{loc}: {msg}" if loc else msg)
    return out


def parse_ruleset(text: str) -> tuple[Ruleset | None, list[str]]:
    try:
        raw = yaml.safe_load(text)
    except yaml.YAMLError as err:
        return None, [f"YAML: {err}"]
    if not isinstance(raw, dict):
        return None, ["ruleset must be a YAML mapping"]
    try:
        return Ruleset.model_validate(raw), []
    except ValidationError as err:
        return None, _format(err)


def load_ruleset(path: Path) -> tuple[Ruleset | None, list[str]]:
    try:
        text = path.read_text(encoding="utf-8")
    except OSError as err:
        return None, [f"cannot read {path.name}: {err}"]
    return parse_ruleset(text)
