"""Admin API (Home Assistant integration) — protobuf in and out."""
from __future__ import annotations

import uuid

from data_pet.pb import pb
from data_pet.wire import PROTOBUF

from conftest import ADMIN_TOKEN, PLAYER
from test_device_api import act, hatch, session

A = {"Authorization": f"Bearer {ADMIN_TOKEN}", "Accept": PROTOBUF}
AP = {**A, "Content-Type": PROTOBUF}


def _get(client, path, message_type, expect=200):
    resp = client.get(path, headers=A)
    assert resp.status_code == expect, resp.text
    return message_type.FromString(resp.content) if expect == 200 else resp


def test_admin_needs_admin_token(client):
    assert client.get("/admin/summary").status_code == 401
    assert client.get("/admin/summary", headers={"Authorization": "Bearer test-device-token"}).status_code == 401


def test_lookup_summary_delete(client, fake_mcs):
    fake_mcs.register(PLAYER)
    _get(client, f"/admin/creatures/{PLAYER}", None, expect=404)
    session(client)
    hatch(client)
    act(client, "pet")
    found = _get(client, f"/admin/creatures/{PLAYER}", pb.AdminCreature)
    assert found.creature.stage_id == "baby" and found.visits == 1 and found.hatched_at_unix_ms > 0
    assert _get(client, f"/admin/creatures/{PLAYER.hex}", pb.AdminCreature) == found  # undashed form

    summary = _get(client, "/admin/summary", pb.AdminSummary)
    assert summary.creatures == 1 and summary.hatched_today == 1 and dict(summary.by_stage) == {"baby": 1}

    assert client.delete(f"/admin/creatures/{PLAYER}", headers=A).status_code == 204
    assert client.delete(f"/admin/creatures/{PLAYER}", headers=A).status_code == 404
    assert client.get("/admin/creatures/not-a-uuid", headers=A).status_code == 400


def test_rulesets_list_copy_reload(client, ruleset_dir):
    listed = _get(client, "/admin/rulesets", pb.RulesetList)
    assert {r.name: r.active for r in listed.rulesets} == {"default": True, "neo-2027": False}

    req = pb.RulesetCopyRequest(from_name="neo-2027", to_name="neo-2028")
    resp = client.post("/admin/rulesets/copy", content=req.SerializeToString(), headers=AP)
    assert resp.status_code == 201
    info = pb.RulesetInfo.FromString(resp.content)
    assert info.name == "neo-2028" and info.version == 1 and not info.errors
    again = client.post("/admin/rulesets/copy", content=req.SerializeToString(), headers=AP)
    assert again.status_code == 409 and "already exists" in again.text

    (ruleset_dir / "default.yaml").write_text("ruleset_version: 1\nname: default\n", encoding="utf-8")
    reloaded = pb.RulesetInfo.FromString(client.post("/admin/ruleset/reload", headers=A).content)
    assert reloaded.name == "default" and reloaded.errors
    health = pb.Health.FromString(client.get("/health").content)
    assert health.ok is False


def test_reload_reports_errors_of_ruleset_named_by_event(client, fake_mcs, ruleset_dir):
    fake_mcs.set_details(app_settings={"data_pet.ruleset": "neo-2027"})
    (ruleset_dir / "neo-2027.yaml").write_text("ruleset_version: 1\nname: neo-2027\nstats: []\n", encoding="utf-8")
    info = pb.RulesetInfo.FromString(client.post("/admin/ruleset/reload", headers=A).content)
    assert info.name == "neo-2027" and info.errors and not info.active


def test_action_report(client, fake_mcs, clock):
    fake_mcs.register(PLAYER)
    session(client)
    hatch(client)
    act(client, "feed")
    act(client, "feed")             # refused: too full
    act(client, "play", pb.HIT)
    act(client, "play", pb.MISS)
    clock.advance(hours=6)
    session(client)
    act(client, "pet")              # evolves on session; pet logged at teen
    report = _get(client, "/admin/reports/actions", pb.ActionReport)
    by_id = {a.action_id: a for a in report.actions}
    assert report.total_actions == 5 and report.players == 1
    assert by_id["feed"].uses == 2 and by_id["feed"].refused == 1
    assert by_id["play"].hits == 1 and by_id["play"].misses == 1
    assert dict(report.evolutions) == {"baby": 1}  # hatch -> baby; teen came via session
    assert report.avg_visits == 2.0
    later = _get(client, f"/admin/reports/actions?since_unix_ms={int(clock.t.timestamp() * 1000) + 1}",
                 pb.ActionReport)
    assert later.total_actions == 0


def test_config_push_reconfigures_mcs_and_persists(client, service, tmp_path):
    cfg = pb.ServerConfig(mcs_url="http://new-mcs:8700", mcs_token="tok2")
    resp = client.post("/admin/config", content=cfg.SerializeToString(), headers=AP)
    assert resp.status_code == 204
    assert service.mcs.base_url == "http://new-mcs:8700" and service.mcs.token == "tok2"
    saved = pb.ServerConfig.FromString((tmp_path / "server_config.bin").read_bytes())
    assert saved == cfg
    # empty fields leave values alone
    client.post("/admin/config", content=pb.ServerConfig(mcs_token="tok3").SerializeToString(), headers=AP)
    assert service.mcs.base_url == "http://new-mcs:8700"
    assert pb.ServerConfig.FromString((tmp_path / "server_config.bin").read_bytes()).mcs_url == "http://new-mcs:8700"


def test_admin_lookup_by_new_player_is_404_not_500(client):
    assert client.get(f"/admin/creatures/{uuid.uuid4()}", headers=A).status_code == 404


def test_report_cli_reads_sqlite_file(tmp_path, capsys):
    from data_pet import report
    from data_pet.engine import hatch as hatch_creature
    from data_pet.ruleset import load_ruleset
    from data_pet.storage import LogRow, Storage
    from conftest import RULESETS, LA
    from datetime import datetime

    db = tmp_path / "dp.db"
    rs, _ = load_ruleset(RULESETS / "neo-2027.yaml")
    now = datetime(2027, 5, 13, 12, tzinfo=LA)
    c = hatch_creature(rs, PLAYER.bytes, now).creature
    Storage(db).commit(c, "neo-2027", now=now,
                       log=LogRow("dev", "e", "neo-2027", 1, "play", "miss", False, "miss", "baby", "baby"))
    assert report.main(["--db", str(db)]) == 0
    out = capsys.readouterr().out
    assert "play" in out and "actions: 1" in out
