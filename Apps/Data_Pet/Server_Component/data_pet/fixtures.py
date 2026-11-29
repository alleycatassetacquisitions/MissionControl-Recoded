"""Reference protobuf files shared with the firmware unit tests.

The server tests check fixtures/*.bin match these builders byte-for-byte; the
pdn tests decode the same bytes with nanopb. If either side drifts, one fails.

    python -m data_pet.fixtures     # rewrite fixtures/*.bin after a deliberate change
"""
from __future__ import annotations

import sys
from pathlib import Path
from uuid import UUID

from google.protobuf.message import Message

from .pb import pb

FIXTURES_DIR = Path(__file__).resolve().parent.parent / "fixtures"

PLAYER = UUID("0f8e2b9a-1c3d-4e5f-8a7b-6c5d4e3f2a1b").bytes
REQUEST = UUID("a1b2c3d4-e5f6-4789-8abc-def012345678").bytes
DEVICE = "A4CF12F0E1D2"


def _creature() -> pb.CreatureView:
    return pb.CreatureView(
        player_id=PLAYER,
        species_id="blob",
        stage_id="baby",
        stage_label="BABY",
        sprite_key="blob_baby",
        mood_key="happy",
        stats=[
            pb.StatView(id="fullness", label="FOOD", value=80, max=100),
            pb.StatView(id="mood", label="JOY", value=72, max=100),
        ],
        actions=[
            pb.ActionView(id="feed", label="FEED", kind=pb.INSTANT),
            pb.ActionView(
                id="play",
                label="PLAY",
                kind=pb.TIMING_GAME,
                timing=pb.TimingGame(zone_start=50, zone_width=18, speed=3, rounds=1),
            ),
            pb.ActionView(id="pet", label="PET", kind=pb.INSTANT),
        ],
        age_open_minutes=95,
        ruleset_version=1,
    )


def build() -> dict[str, Message]:
    """Fixture name -> message. Names are stable; firmware tests refer to them."""
    return {
        "session_request": pb.SessionRequest(player_id=PLAYER, device_id=DEVICE),
        "session_response_ok": pb.SessionResponse(
            status=pb.OK,
            creature=_creature(),
            reaction_key="greet",
            reaction_text="You came back!",
        ),
        "session_response_needs_hatch": pb.SessionResponse(status=pb.OK, needs_hatch=True),
        "session_response_not_registered": pb.SessionResponse(status=pb.NOT_REGISTERED),
        "session_response_event_closed": pb.SessionResponse(status=pb.EVENT_CLOSED),
        "hatch_request": pb.HatchRequest(player_id=PLAYER, device_id=DEVICE, request_id=REQUEST),
        "action_request_feed": pb.ActionRequest(
            player_id=PLAYER, device_id=DEVICE, action_id="feed", request_id=REQUEST
        ),
        "action_request_play_hit": pb.ActionRequest(
            player_id=PLAYER, device_id=DEVICE, action_id="play", result=pb.HIT,
            request_id=REQUEST,
        ),
        "action_response_evolved": pb.ActionResponse(
            creature=_creature(), reaction_key="yum", reaction_text="Yum!", evolved_to="teen"
        ),
    }


def encode(message: Message) -> bytes:
    return message.SerializeToString(deterministic=True)


def write(directory: Path = FIXTURES_DIR) -> list[Path]:
    directory.mkdir(parents=True, exist_ok=True)
    written = []
    for name, message in build().items():
        path = directory / f"{name}.bin"
        path.write_bytes(encode(message))
        written.append(path)
    return written


if __name__ == "__main__":
    for p in write():
        print(p)
    sys.exit(0)
