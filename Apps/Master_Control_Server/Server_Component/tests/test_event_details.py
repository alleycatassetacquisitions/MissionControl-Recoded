"""MCS-owned event details: store, merge into event responses, copy, protobuf."""
from __future__ import annotations

from unittest.mock import AsyncMock, patch

import pytest
from fastapi.testclient import TestClient

import event_details
from event_details import DetailsError, DetailsStore
from mcs_pb import pb
from mcs_wire import PROTOBUF

E1 = {"id": "e1", "name": "Neo 2026", "venue_name": "Hall", "created_at": "2026-01-01T00:00:00Z"}
E2 = {"id": "e2", "name": "Neo 2027", "venue_name": "Hall", "created_at": "2027-01-01T00:00:00Z"}

SCHEDULE_2026 = [
    {"date": "2026-05-14", "opens_at": "10:00", "closes_at": "22:00"},
    {"date": "2026-05-15", "opens_at": "10:00", "closes_at": "23:00"},
    {"date": "2026-05-17", "opens_at": "12:00", "closes_at": "02:00"},  # 05-16 closed
]
DETAILS_2026 = {
    "timezone": "America/Los_Angeles",
    "notes": "Bring cables",
    "schedule": SCHEDULE_2026,
    "app_settings": {"some_app.mode": "x"},
}
PB = {"Accept": PROTOBUF}


@pytest.fixture
def central():
    with patch("main.list_events", new=AsyncMock(return_value=(200, [E1, E2]))), \
         patch("main.create_event", new=AsyncMock(return_value=(201, E2))) as create, \
         patch("main.update_event", new=AsyncMock(return_value=(200, E1))) as update, \
         patch("main.set_active_event", new=AsyncMock(return_value=(204, None))):
        yield {"create": create, "update": update}


def _seed(store: DetailsStore, event_id="e1", data=DETAILS_2026):
    from mcs_wire import from_dict
    store.put(event_id, event_details.normalize(from_dict(data, pb.EventDetails)))


# ---- pure helpers ----

def test_normalize_derives_start_and_day_count_and_sorts():
    d = pb.EventDetails(schedule=[pb.ScheduleDay(date="2026-05-17", opens_at="12:00", closes_at="02:00"),
                                  pb.ScheduleDay(date="2026-05-14", opens_at="10:00", closes_at="22:00")])
    out = event_details.normalize(d)
    assert out.starts_on == "2026-05-14" and out.day_count == 4
    assert [s.date for s in out.schedule] == ["2026-05-14", "2026-05-17"]


@pytest.mark.parametrize("details,msg", [
    (pb.EventDetails(timezone="Mars/Olympus"), "IANA"),
    (pb.EventDetails(schedule=[pb.ScheduleDay(date="2026-13-01", opens_at="10:00", closes_at="11:00")]), "YYYY-MM-DD"),
    (pb.EventDetails(schedule=[pb.ScheduleDay(date="2026-05-01", opens_at="25:00", closes_at="11:00")]), "HH:MM"),
    (pb.EventDetails(schedule=[pb.ScheduleDay(date="2026-05-01", opens_at="10:00", closes_at="11:00")] * 2), "twice"),
    (pb.EventDetails(starts_on="2026-05-02",
                     schedule=[pb.ScheduleDay(date="2026-05-01", opens_at="10:00", closes_at="11:00")]), "before"),
])
def test_normalize_rejects(details, msg):
    with pytest.raises(DetailsError, match=msg):
        event_details.normalize(details)


def test_store_persists_across_instances(tmp_path):
    path = tmp_path / "details.db"
    _seed(DetailsStore(path))
    again = DetailsStore(path).get("e1")
    assert again.timezone == "America/Los_Angeles" and len(again.schedule) == 3


# ---- HTTP: create / read ----

def test_create_with_details_stores_in_mcs_and_sends_only_name_venue(client, auth_headers, central):
    resp = client.post("/events", headers=auth_headers,
                       json={"name": "Neo 2027", "venue_name": "Hall", "details": DETAILS_2026})
    assert resp.status_code == 201
    assert central["create"].await_args.args[2] == {"name": "Neo 2027", "venue_name": "Hall"}
    body = resp.json()
    assert body["details"]["starts_on"] == "2026-05-14" and body["details"]["day_count"] == 4
    assert event_details.get_store().get("e2").notes == "Bring cables"


def test_create_rejects_bad_details_before_calling_central(client, auth_headers, central):
    resp = client.post("/events", headers=auth_headers,
                       json={"name": "x", "details": {"timezone": "Nope/Nope"}})
    assert resp.status_code == 422
    central["create"].assert_not_awaited()


def test_events_list_and_get_merge_details(client, auth_headers, central, details_store):
    _seed(details_store)
    listed = client.get("/events", headers=auth_headers).json()["events"]
    assert listed[0]["details"]["notes"] == "Bring cables" and listed[1]["details"] is None
    one = client.get("/events/e1", headers=auth_headers).json()
    assert one["details"]["app_settings"] == {"some_app.mode": "x"}
    assert client.get("/events/nope", headers=auth_headers).status_code == 404


# ---- copy from a previous event ----

def test_copy_moves_dates_and_leaves_source_unchanged(client, auth_headers, central, details_store):
    _seed(details_store)
    before = details_store.get("e1").SerializeToString(deterministic=True)
    resp = client.post("/events?copy_details_from=e1", headers=auth_headers,
                       json={"name": "Neo 2027", "details": {"starts_on": "2027-05-13"}})
    assert resp.status_code == 201
    d = resp.json()["details"]
    assert [s["date"] for s in d["schedule"]] == ["2027-05-13", "2027-05-14", "2027-05-16"]
    assert d["schedule"][2]["closes_at"] == "02:00"
    assert d["timezone"] == "America/Los_Angeles" and d["notes"] == "Bring cables"
    assert d["app_settings"] == {"some_app.mode": "x"}
    assert d["copied_from_event_id"] == "e1"
    assert details_store.get("e1").SerializeToString(deterministic=True) == before


def test_copy_overrides_win(client, auth_headers, central, details_store):
    _seed(details_store)
    resp = client.post("/events?copy_details_from=e1", headers=auth_headers, json={
        "name": "Neo 2027",
        "details": {"starts_on": "2027-05-13", "notes": "New notes", "app_settings": {"some_app.mode": "y"}}})
    d = resp.json()["details"]
    assert d["notes"] == "New notes" and d["app_settings"] == {"some_app.mode": "y"}


def test_copy_from_event_without_details_is_404(client, auth_headers, central):
    resp = client.post("/events?copy_details_from=e1", headers=auth_headers, json={"name": "x"})
    assert resp.status_code == 404
    central["create"].assert_not_awaited()


def test_details_preview_shift(client, auth_headers, details_store):
    _seed(details_store)
    d = client.get("/events/e1/details?starts_on=2027-05-13", headers=auth_headers).json()
    assert d["schedule"][0]["date"] == "2027-05-13" and d["copied_from_event_id"] == "e1"
    assert client.get("/events/e2/details", headers=auth_headers).status_code == 404


# ---- partial updates ----

def test_patch_details_only_does_not_call_central_update(client, auth_headers, central, details_store):
    _seed(details_store)
    resp = client.patch("/events/e1", headers=auth_headers,
                        json={"details": {"notes": "Changed", "app_settings": {"some_app.mode": "", "b.k": "v"}}})
    assert resp.status_code == 200
    central["update"].assert_not_awaited()
    d = details_store.get("e1")
    assert d.notes == "Changed" and dict(d.app_settings) == {"b.k": "v"}
    assert len(d.schedule) == 3 and d.timezone == "America/Los_Angeles"


def test_patch_replaces_schedule_and_rederives_day_count(client, auth_headers, central, details_store):
    _seed(details_store)
    client.patch("/events/e1", headers=auth_headers, json={
        "details": {"starts_on": "2026-05-14", "schedule": SCHEDULE_2026[:1]}})
    d = details_store.get("e1")
    assert len(d.schedule) == 1 and d.day_count == 1


def test_patch_name_still_goes_to_central(client, auth_headers, central):
    resp = client.patch("/events/e1", headers=auth_headers, json={"name": "Renamed"})
    assert resp.status_code == 200
    assert central["update"].await_args.args[3] == {"name": "Renamed"}


def test_patch_empty_is_400(client, auth_headers, central):
    assert client.patch("/events/e1", headers=auth_headers, json={}).status_code == 400


# ---- protobuf ----

def test_active_event_protobuf_with_details(client, auth_headers, details_store):
    _seed(details_store)
    state = {"active_event": E1, "scoring": None}
    with patch("main.fetch_game_state", new=AsyncMock(return_value=(200, state))):
        resp = client.get("/events/active", headers={**auth_headers, **PB})
        as_json = client.get("/events/active", headers=auth_headers).json()
    assert resp.headers["content-type"] == PROTOBUF
    msg = pb.ActiveEventState.FromString(resp.content)
    assert msg.active_event_id == "e1" and msg.event.venue_name == "Hall"
    assert msg.event.details.timezone == "America/Los_Angeles"
    assert msg.event.details.schedule[2].closes_at == "02:00"
    assert as_json["event"]["details"]["day_count"] == 4


def test_active_event_without_details(client, auth_headers):
    with patch("main.fetch_game_state", new=AsyncMock(return_value=(200, {"active_event": E2}))):
        msg = pb.ActiveEventState.FromString(client.get("/events/active", headers={**auth_headers, **PB}).content)
    assert msg.active_event_id == "e2" and not msg.event.HasField("details")


def test_no_active_event_protobuf(client, auth_headers):
    with patch("main.fetch_game_state", new=AsyncMock(return_value=(200, {"active_event": None}))):
        msg = pb.ActiveEventState.FromString(client.get("/events/active", headers={**auth_headers, **PB}).content)
    assert msg.active_event_id == "" and not msg.HasField("event")


def test_create_and_patch_with_protobuf_bodies(client, auth_headers, central, details_store):
    create = pb.EventCreate(name="Neo 2027", venue_name="Hall", details=pb.EventDetails(
        timezone="America/Chicago", app_settings={"x.y": "z"},
        schedule=[pb.ScheduleDay(date="2027-05-13", opens_at="09:00", closes_at="17:00")]))
    headers = {**auth_headers, **PB, "Content-Type": PROTOBUF}
    resp = client.post("/events", headers=headers, content=create.SerializeToString())
    assert resp.status_code == 201
    event = pb.Event.FromString(resp.content)
    assert event.id == "e2" and event.details.day_count == 1
    assert central["create"].await_args.args[2] == {"name": "Neo 2027", "venue_name": "Hall"}

    upd = pb.EventUpdate(details=pb.EventDetailsPatch(schedule=pb.ScheduleDays(days=[])))
    resp = client.patch("/events/e2", headers=headers, content=upd.SerializeToString())
    assert resp.status_code == 200
    assert len(details_store.get("e2").schedule) == 0 and details_store.get("e2").timezone == "America/Chicago"


def test_protobuf_venue_empty_string_clears(client, auth_headers, central):
    headers = {**auth_headers, "Content-Type": PROTOBUF}
    client.patch("/events/e1", headers=headers, content=pb.EventUpdate(venue_name="").SerializeToString())
    assert central["update"].await_args.args[3] == {"venue_name": None}


def test_garbage_protobuf_body_is_400(client, auth_headers, central):
    resp = client.post("/events", headers={**auth_headers, "Content-Type": PROTOBUF}, content=b"\xff\xff")
    assert resp.status_code == 400


PLAYER = {"id": "11111111-2222-3333-4444-555555555555", "name": "Ada", "team_id": None,
          "affiliations": [{"category_id": "c", "category_name": "Faction", "affiliation_id": "a",
                            "affiliation_name": "Red"}]}


def test_player_protobuf_and_json(client, auth_headers):
    from player_normalize import normalize_player
    with patch("main.fetch_normalized_players", new=AsyncMock(return_value=([normalize_player(PLAYER)], None))):
        resp = client.get(f"/players/{PLAYER['id']}", headers={**auth_headers, **PB})
        as_json = client.get(f"/players/{PLAYER['id']}", headers=auth_headers)
        missing = client.get("/players/nope", headers={**auth_headers, **PB})
        roster = client.get("/players", headers={**auth_headers, **PB})
    p = pb.Player.FromString(resp.content)
    assert p.name == "Ada" and p.active and not p.HasField("team_id")
    assert p.affiliations[0].affiliation_name == "Red"
    assert as_json.json()["name"] == "Ada"
    assert missing.status_code == 404
    assert pb.Roster.FromString(roster.content).count == 1
