"""Device API driven end to end in protobuf against the stand-in MCS."""
from __future__ import annotations

import uuid

import pytest

from data_pet.pb import pb
from data_pet.wire import PROTOBUF

from conftest import DEVICE_TOKEN, PLAYER

H = {"Content-Type": PROTOBUF, "Accept": PROTOBUF, "Authorization": f"Bearer {DEVICE_TOKEN}"}
PID = PLAYER.bytes
DEVICE = "A4CF12F0E1D2"


def post(client, path, msg, response_type=None, expect=200):
    resp = client.post(path, content=msg.SerializeToString(), headers=H)
    assert resp.status_code == expect, resp.text
    if response_type is None or expect != 200:
        return resp
    assert resp.headers["content-type"] == PROTOBUF
    return response_type.FromString(resp.content)


def session(client, player=PID):
    return post(client, "/v1/session", pb.SessionRequest(player_id=player, device_id=DEVICE), pb.SessionResponse)


def hatch(client, request_id=None, player=PID, **kw):
    rid = request_id or uuid.uuid4().bytes
    return post(client, "/v1/hatch", pb.HatchRequest(player_id=player, device_id=DEVICE, request_id=rid),
                pb.ActionResponse, **kw)


def act(client, action_id, result=pb.RESULT_NONE, request_id=None, **kw):
    rid = request_id or uuid.uuid4().bytes
    req = pb.ActionRequest(player_id=PID, device_id=DEVICE, action_id=action_id, result=result, request_id=rid)
    return post(client, "/v1/action", req, pb.ActionResponse, **kw)


@pytest.fixture
def registered(fake_mcs):
    fake_mcs.register(PLAYER)


def test_unregistered_player_is_refused(client, fake_mcs):
    assert session(client).status == pb.NOT_REGISTERED
    hatch(client, expect=409)


def test_inactive_or_other_event_player_is_refused(client, fake_mcs):
    fake_mcs.register(PLAYER, event_id="some-other-event")
    assert session(client).status == pb.NOT_REGISTERED


def test_no_active_event(client, fake_mcs, registered):
    fake_mcs.state.active_event_id = ""
    fake_mcs.state.ClearField("event")
    assert session(client).status == pb.NO_ACTIVE_EVENT


def test_full_flow_hatch_feed_play_evolve(client, registered, clock):
    first = session(client)
    assert first.status == pb.OK and first.needs_hatch and not first.HasField("creature")

    out = hatch(client)
    assert out.evolved_to == "baby" and out.reaction_key == "hatch" and out.reaction_text == "It hatched!"
    c = out.creature
    assert c.player_id == PID and c.stage_id == "baby" and c.sprite_key == "blob_baby"
    assert [s.id for s in c.stats] == ["fullness", "mood"]  # bond is show: false
    assert [a.id for a in c.actions] == ["feed", "play", "pet"]
    assert c.actions[1].kind == pb.TIMING_GAME and c.actions[1].timing.zone_width == 18

    fed = act(client, "feed")
    assert fed.reaction_key == "yum" and fed.creature.stats[0].value == 100
    assert act(client, "feed").reaction_key == "too_full"
    assert act(client, "play", pb.HIT).reaction_key == "win"
    assert act(client, "play", pb.MISS).reaction_key == "miss"

    clock.advance(hours=6)            # 10:30 -> 16:30, all open hours
    again = session(client)
    assert again.status == pb.OK and again.creature.stage_id == "teen"
    assert again.reaction_key == "evolve"
    assert again.creature.age_open_minutes == 360


def test_overnight_does_not_age(client, registered, clock):
    session(client)
    hatch(client)
    clock.advance(hours=12)           # 22:30: closed
    closed = session(client)
    assert closed.status == pb.EVENT_CLOSED and closed.creature.mood_key == "sleeping"
    assert len(closed.creature.actions) == 0
    act(client, "feed", expect=409)
    clock.advance(hours=12)           # day 2 10:30
    morning = session(client)
    assert morning.status == pb.OK
    assert morning.creature.age_open_minutes == (11 * 60 + 30) + 30  # d1 10:30-22:00 + d2 10:00-10:30


def test_retries_are_applied_once(client, registered, service):
    session(client)
    rid = uuid.uuid4().bytes
    first = hatch(client, request_id=rid)
    assert hatch(client, request_id=rid) == first
    feed_id = uuid.uuid4().bytes
    a = act(client, "feed", request_id=feed_id)
    b = act(client, "feed", request_id=feed_id)
    assert a == b
    assert service.store.action_report()["total_actions"] == 1


def test_request_id_from_another_player_is_conflict(client, registered, fake_mcs):
    rid = uuid.uuid4().bytes
    hatch(client, request_id=rid)
    other = uuid.uuid4()
    fake_mcs.register(other)
    hatch(client, request_id=rid, player=other.bytes, expect=409)


def test_hatch_twice_keeps_creature(client, registered):
    hatch(client)
    act(client, "pet")
    again = hatch(client)
    assert again.evolved_to == "" and again.creature.stage_id == "baby"


def test_bad_requests(client, registered):
    post(client, "/v1/session", pb.SessionRequest(player_id=b"short"), expect=400)
    post(client, "/v1/hatch", pb.HatchRequest(player_id=PID, request_id=b"x"), expect=400)
    hatch(client)
    act(client, "play", expect=400)              # TIMING_GAME without a result
    act(client, "dance", expect=409)             # unknown action


def test_action_before_hatch_is_404(client, registered):
    act(client, "feed", expect=404)


def test_mcs_down_new_player_503_existing_player_ok(client, registered, fake_mcs, clock):
    session(client)
    hatch(client)
    clock.advance(minutes=61)          # registration cache + clock refresh expire
    fake_mcs.down = True
    assert session(client).status == pb.OK  # last-known event, creature exists
    stranger = uuid.uuid4().bytes
    post(client, "/v1/session", pb.SessionRequest(player_id=stranger, device_id=DEVICE), expect=503)


def test_registration_is_cached(client, registered, fake_mcs):
    session(client)
    session(client)
    assert sum(1 for c in fake_mcs.calls if c.startswith("/players/")) == 1


def test_event_picks_ruleset_and_falls_back(client, registered, fake_mcs, service, ruleset_dir, clock):
    fake_mcs.set_details(timezone="America/Los_Angeles",
                         schedule=[("2027-05-13", "10:00", "22:00")],
                         app_settings={"data_pet.ruleset": "neo-2027"})
    service.rulesets.reload()
    clock.advance(minutes=2)
    service.clock.state.fetched_at = None
    health = pb.Health.FromString(client.get("/health").content)
    assert health.ruleset.name == "neo-2027" and health.ruleset_reason == "event"
    fake_mcs.set_details(timezone="America/Los_Angeles", schedule=[("2027-05-13", "10:00", "22:00")],
                         app_settings={"data_pet.ruleset": "missing"})
    service.clock.state.fetched_at = None
    health = pb.Health.FromString(client.get("/health").content)
    assert health.ruleset.name == "default" and health.ruleset_reason == "default_fallback"
    assert health.mcs_reachable and health.event_open
    assert health.active_event_id == uuid.UUID(fake_mcs.state.active_event_id).bytes


def test_event_without_schedule_uses_wall_clock(client, registered, fake_mcs, clock):
    fake_mcs.set_details()               # active event, no hours
    session(client)
    hatch(client)
    clock.advance(hours=12)               # would be closed under the Neo schedule
    s = session(client)
    assert s.status == pb.OK and s.creature.age_open_minutes == 720


def test_device_token_required(client):
    resp = client.post("/v1/session", content=b"", headers={"Content-Type": PROTOBUF})
    assert resp.status_code == 401
