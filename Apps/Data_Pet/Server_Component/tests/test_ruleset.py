from __future__ import annotations

from pathlib import Path

import pytest
import yaml

from data_pet.ruleset import load_ruleset, parse_ruleset
from data_pet.ruleset_store import RulesetError, RulesetStore

RULESETS = Path(__file__).resolve().parent.parent / "rulesets"


def _neo() -> dict:
    return yaml.safe_load((RULESETS / "neo-2027.yaml").read_text(encoding="utf-8"))


def _errors(raw: dict) -> list[str]:
    ruleset, errors = parse_ruleset(yaml.safe_dump(raw))
    assert ruleset is None
    return errors


@pytest.mark.parametrize("name", ["default", "neo-2027"])
def test_shipped_rulesets_are_valid(name):
    ruleset, errors = load_ruleset(RULESETS / f"{name}.yaml")
    assert errors == []
    assert ruleset.name == name


def test_unknown_stat_reference():
    raw = _neo()
    raw["actions"][0]["effects"] = {"hunger": 5}
    assert any("unknown stat 'hunger'" in e for e in _errors(raw))


def test_unknown_stage_in_graph():
    raw = _neo()
    raw["stages"][1]["next"][0]["to"] = "toddler"
    assert any("unknown stage 'toddler'" in e for e in _errors(raw))


def test_timing_game_needs_results():
    raw = _neo()
    del raw["actions"][1]["results"]
    assert any("TIMING_GAME needs timing" in e for e in _errors(raw))


def test_label_too_long_for_firmware():
    raw = _neo()
    raw["stats"][0]["label"] = "X" * 17
    assert any("stats.0.label" in e for e in _errors(raw))


def test_too_many_actions_for_screen():
    raw = _neo()
    for i in range(5):
        raw["actions"].append({"id": f"x{i}", "label": "X", "kind": "INSTANT", "stages": ["baby"]})
    assert any("firmware shows at most 6" in e for e in _errors(raw))


def test_bad_refuse_key_and_unknown_field():
    raw = _neo()
    raw["actions"][0]["refuse_if"] = {"fullness_over": 90}
    raw["surprise"] = 1
    errors = _errors(raw)
    assert any("<stat>_gt" in e for e in errors)
    assert any("surprise" in e for e in errors)


def test_yaml_syntax_error():
    ruleset, errors = parse_ruleset("stats: [")
    assert ruleset is None and errors[0].startswith("YAML")


# ---- store ----

@pytest.fixture
def store(tmp_path) -> RulesetStore:
    for name in ("default", "neo-2027"):
        (tmp_path / f"{name}.yaml").write_text((RULESETS / f"{name}.yaml").read_text(encoding="utf-8"), encoding="utf-8")
    return RulesetStore(tmp_path)


def test_copy_renames_and_leaves_original(store):
    before = (store.directory / "neo-2027.yaml").read_text(encoding="utf-8")
    entry = store.copy("neo-2027", "neo-2028")
    assert entry.ruleset.name == "neo-2028" and entry.errors == []
    assert (store.directory / "neo-2027.yaml").read_text(encoding="utf-8") == before
    assert "# Neo 2027 starting point" in (store.directory / "neo-2028.yaml").read_text(encoding="utf-8")


@pytest.mark.parametrize("src,dst,msg", [
    ("nope", "x", "does not exist"),
    ("neo-2027", "default", "already exists"),
    ("neo-2027", "../evil", "not a valid ruleset name"),
    ("../default", "x", "does not exist"),
])
def test_copy_rejects(store, src, dst, msg):
    with pytest.raises(RulesetError, match=msg):
        store.copy(src, dst)


def test_reload_reports_invalid_and_mismatched_name(store):
    (store.directory / "broken.yaml").write_text("ruleset_version: 1\nname: broken\n", encoding="utf-8")
    (store.directory / "renamed.yaml").write_text(
        (store.directory / "default.yaml").read_text(encoding="utf-8"), encoding="utf-8")
    store.reload()
    assert store.get("broken").ruleset is None and store.get("broken").errors
    assert "does not match file name" in store.get("renamed").errors[0]
