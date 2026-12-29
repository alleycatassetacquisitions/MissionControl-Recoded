"""Play three scenes in sequence, each looping a set number of times.

The curtain can't queue scenes or stop after one loop. It repeats whatever it has until the next
upload finishes, so each upload starts early and is timed to land as the current scene ends.
"""
from __future__ import annotations

import argparse
import math
import time
from typing import Callable

from curtain import COLS, ROWS, SEND_GAP_S, Curtain, Picture, claim, packets
from growth import twinkle

FRAMES = 5  # 6 made the curtain restart
PACKETS_PER_SEND = 12
LEVELS = 32  # coarser colours keep uploads small


def blend(a: tuple[int, ...], b: tuple[int, ...], t: float) -> list[float]:
    return [x + (y - x) * t for x, y in zip(a, b)]


def draw(distance: Callable[[int, int, float], float], width: float,
         edge: tuple[int, ...], core: tuple[int, ...]) -> list[Picture]:
    """A soft band of light. `distance` says how far a bulb is from the band's centre at time 0..1."""
    out = []
    for n in range(FRAMES):
        frame: Picture = []
        for i in range(COLS * ROWS):
            glow = max(0.0, 1 - distance(i % COLS, i // COLS, n / (FRAMES - 1)) / width)
            frame.append(tuple(min(255, round(v * glow / LEVELS) * LEVELS) for v in blend(edge, core, glow)))
        out.append(frame)
    return out


MIDDLE = (ROWS - 1) / 2
SCENES = {
    "bloom": draw(lambda x, y, t: abs(abs(y - MIDDLE) - t * MIDDLE), 5, (255, 0, 90), (255, 170, 220)),
    "tide": draw(lambda x, y, t: abs(y - t * (ROWS - 1)), 7, (0, 40, 255), (120, 240, 255)),
    "lighthouse": draw(lambda x, y, t: abs(x - t * (COLS - 1)), 6, (255, 70, 0), (255, 230, 110)),
}


def upload_s(frames: list[Picture]) -> float:
    return math.ceil(len(packets(*frames)) / PACKETS_PER_SEND) * SEND_GAP_S


def play(show: Callable[..., None], loops: int, ms: int, rounds: int, log: Callable[[str], None] = print,
         clock: Callable[[], float] = time.monotonic, sleep: Callable[[float], None] = time.sleep) -> None:
    scene_s = loops * FRAMES * ms / 1000
    slowest = max(upload_s(f) for f in SCENES.values())
    if scene_s <= slowest:
        raise SystemExit(f"Each scene lasts {scene_s:.1f} s but the next takes {slowest:.1f} s to send. "
                         "Raise --ms or --loops.")
    lands = clock() + slowest
    for _ in range(rounds):
        for name, frames in SCENES.items():
            sleep(max(0.0, lands - upload_s(frames) - clock()))
            show(*frames, ms=ms)
            log(f"{name}: due {scene_s:.1f} s, landed {clock() - lands:+.2f} s from plan")
            lands += scene_s
    sleep(max(0.0, lands - clock()))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--ip", required=True, help="curtain IP")
    ap.add_argument("--loops", type=int, default=2, help="times each scene repeats")
    ap.add_argument("--ms", type=int, default=400, help="time per picture")
    ap.add_argument("--rounds", type=int, default=2, help="times to play the whole sequence")
    args = ap.parse_args()
    if min(args.loops, args.ms, args.rounds) < 1:
        ap.error("--loops, --ms and --rounds must be at least 1")
    lock = claim()  # noqa: F841 - held until exit
    curtain = Curtain(args.ip)
    curtain.turn_on()
    play(curtain.show, args.loops, args.ms, args.rounds)
    curtain.show(*twinkle(20, 50))


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
