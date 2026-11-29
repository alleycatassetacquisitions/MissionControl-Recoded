"""Run from Apps/Data_Pet/Server_Component/:  pytest

The DataPet service is wired to a stand-in MCS that speaks real protobuf
(alleycat.mcs.v1) through httpx.MockTransport, an in-memory SQLite store, a
temp copy of the shipped rulesets and a controllable clock.
"""
from __future__ import annotations

import shutil
import uuid
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

import httpx
import pytest
from fastapi.testclient import TestClient

from data_pet import main
from data_pet.auth import set_tokens
from data_pet.event_clock import EventClock
from data_pet.mcs_client import McsClient
from data_pet.pb import mcs
from data_pet.ruleset_store import RulesetStore
from data_pet.service import DataPet
from data_pet.storage import Storage
from data_pet.wire import PROTOBUF

DEVICE_TOKEN = "test-device-token"
ADMIN_TOKEN = "test-admin-token"
MCS_TOKEN = "test-mcs-token"
LA = ZoneInfo("America/Los_Angeles")
RULESETS = Path(__file__).resolve().parent.parent / "rulesets"
EVENT_ID = "6f1c2a7e-0000-4000-8000-000000000001"
PLAYER = uuid.UUID("0f8e2b9a-1c3d-4e5f-8a7b-6c5d4e3f2a1b")


class FakeMcs:
    """Stand-in MCS: GET /events/active and GET /players/{id}, protobuf only."""

    def __init__(self) -> None:
        self.down = False
        self.calls: list[str] = []
        self.players: dict[str, mcs.Player] = {}
        self.state = mcs.ActiveEventState(ready=True, active_event_id=EVENT_ID, source="central")
        self.state.event.CopyFrom(mcs.Event(id=EVENT_ID, name="Neo 2027"))
        self.set_details(
            timezone="America/Los_Angeles",
            schedule=[(f"2027-05-1{d}", "10:00", "22:00") for d in range(3, 7)],
        )

    def set_details(self, *, timezone="", schedule=(), app_settings=None) -> None:
        d = self.state.event.details
        d.Clear()
        d.timezone = timezone
        for date, o, c in schedule:
            d.schedule.add(date=date, opens_at=o, closes_at=c)
        d.app_settings.update(app_settings or {})

    def register(self, player: uuid.UUID, **fields) -> None:
        self.players[str(player)] = mcs.Player(id=str(player), name="Ada", active=True, **fields)

    def handler(self, request: httpx.Request) -> httpx.Response:
        self.calls.append(request.url.path)
        if self.down:
            raise httpx.ConnectError("MCS is down")
        assert request.headers["accept"] == PROTOBUF
        if request.headers.get("authorization") != f"Bearer {MCS_TOKEN}":
            return httpx.Response(401, text="bad token")
        path = request.url.path
        if path == "/events/active":
            return httpx.Response(200, content=self.state.SerializeToString(),
                                  headers={"content-type": PROTOBUF})
        if path.startswith("/players/"):
            player = self.players.get(path.removeprefix("/players/"))
            if player is None:
                return httpx.Response(404, text="not found")
            return httpx.Response(200, content=player.SerializeToString(), headers={"content-type": PROTOBUF})
        return httpx.Response(404, text="no route")


class Clock:
    def __init__(self, start: datetime) -> None:
        self.t = start
        self.mono = 0.0

    def __call__(self) -> datetime:
        return self.t

    def advance(self, **kwargs) -> None:
        delta = timedelta(**kwargs)
        self.t += delta
        self.mono += delta.total_seconds()


@pytest.fixture(autouse=True)
def tokens():
    set_tokens(device=DEVICE_TOKEN, admin=ADMIN_TOKEN)
    yield
    set_tokens(device="", admin="")


@pytest.fixture
def fake_mcs() -> FakeMcs:
    return FakeMcs()


@pytest.fixture
def clock() -> Clock:
    return Clock(datetime(2027, 5, 13, 10, 30, tzinfo=LA))


@pytest.fixture
def ruleset_dir(tmp_path) -> Path:
    d = tmp_path / "rulesets"
    shutil.copytree(RULESETS, d)
    return d


@pytest.fixture
def service(fake_mcs, clock, ruleset_dir, tmp_path, monkeypatch) -> DataPet:
    monkeypatch.setenv("DATA_PET_CONFIG", str(tmp_path / "server_config.bin"))
    client = McsClient("http://mcs.test", MCS_TOKEN, transport=httpx.MockTransport(fake_mcs.handler),
                       monotonic=lambda: clock.mono)
    s = DataPet(
        store=Storage(":memory:"),
        rulesets=RulesetStore(ruleset_dir),
        clock=EventClock(client, refresh_seconds=60, monotonic=lambda: clock.mono),
        mcs=client,
        now=clock,
    )
    main.set_service(s)
    yield s
    main.set_service(None)


@pytest.fixture
def client(service) -> TestClient:
    return TestClient(main.app)
