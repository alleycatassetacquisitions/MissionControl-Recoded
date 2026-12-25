"""Pretend to be an FDN: drive a running DataPet server in protobuf.

    python scripts/fdn.py --url http://127.0.0.1:8730 --token $DATA_PET_DEVICE_TOKEN \
        --player 0f8e2b9a-1c3d-4e5f-8a7b-6c5d4e3f2a1b  session | hatch | feed | play:hit | pet ...

Steps run in order; each prints the decoded response.
"""
from __future__ import annotations

import argparse
import sys
import uuid
from pathlib import Path

import httpx

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))
from data_pet.pb import pb  # noqa: E402

PROTOBUF = "application/protobuf"


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    p.add_argument("--url", default="http://127.0.0.1:8730")
    p.add_argument("--token", required=True, help="DATA_PET_DEVICE_TOKEN")
    p.add_argument("--player", required=True, type=uuid.UUID)
    p.add_argument("--device", default="A4CF12F0E1D2")
    p.add_argument("steps", nargs="+", help="session | hatch | <action>[:hit|:miss]")
    args = p.parse_args(argv)
    headers = {"Content-Type": PROTOBUF, "Accept": PROTOBUF, "Authorization": f"Bearer {args.token}"}
    player = args.player.bytes
    with httpx.Client(base_url=args.url, headers=headers, timeout=5) as http:
        for step in args.steps:
            if step == "session":
                path, msg, out = "/v1/session", pb.SessionRequest(player_id=player, device_id=args.device), pb.SessionResponse
            elif step == "hatch":
                path, out = "/v1/hatch", pb.ActionResponse
                msg = pb.HatchRequest(player_id=player, device_id=args.device, request_id=uuid.uuid4().bytes)
            else:
                action, _, result = step.partition(":")
                path, out = "/v1/action", pb.ActionResponse
                msg = pb.ActionRequest(player_id=player, device_id=args.device, action_id=action,
                                       result={"hit": pb.HIT, "miss": pb.MISS}.get(result, pb.RESULT_NONE),
                                       request_id=uuid.uuid4().bytes)
            resp = http.post(path, content=msg.SerializeToString())
            print(f"== {step} -> HTTP {resp.status_code}")
            if resp.status_code != 200:
                print(resp.text)
                return 1
            print(out.FromString(resp.content))
    return 0


if __name__ == "__main__":
    sys.exit(main())
