"""Turn a poster count into a picture that grows from the middle to the top and bottom."""
from __future__ import annotations

import colorsys
import math
import random

from .govee import COLS, RGB, ROWS, Picture

SEED_BULBS = 6
HUES = 12  # few distinct colours keep the upload small
MIDDLE = (ROWS - 1) / 2


def _growth_order() -> list[int]:
    """Bulb indexes in the order they light: middle first, with uneven tendrils per column."""
    rng = random.Random(27)
    reach = [rng.uniform(0.65, 1.5) for _ in range(COLS)]
    # Smooth around the cylinder so columns 0 and 19 meet.
    reach = [(reach[x - 1] + 2 * reach[x] + reach[(x + 1) % COLS]) / 4 for x in range(COLS)]

    def score(i: int) -> float:
        x, y = i % COLS, i // COLS
        return abs(y - MIDDLE) / reach[x] + rng.uniform(0, 2.5)

    return [i for _, i in sorted((score(i), i) for i in range(COLS * ROWS))]


ORDER = _growth_order()


def lit_bulbs(posters: int, full_at: int) -> int:
    progress = min(1.0, max(0, posters) / full_at)
    # Early posters add more, so a small party still fills a good part of the curtain.
    return SEED_BULBS + round((COLS * ROWS - SEED_BULBS) * progress**0.7)


def picture(posters: int, full_at: int, step: int = 0) -> Picture:
    """`step` turns the rainbow around the cylinder."""
    out: Picture = [(0, 0, 0)] * (COLS * ROWS)
    for i in ORDER[:lit_bulbs(posters, full_at)]:
        x, y = i % COLS, i // COLS
        turn = x / COLS + abs(y - MIDDLE) / ROWS + step / HUES
        r, g, b = colorsys.hsv_to_rgb(math.floor(turn * HUES) % HUES / HUES, 1, 1)
        out[i] = (int(r * 255), int(g * 255), int(b * 255))
    return out


def twinkle(posters: int, full_at: int, step: int = 0, frames: int = 3,
            share: float | None = None) -> list[Picture]:
    """The growth picture as a loop where random bulbs go dark or white. More posters, more sparkle."""
    base = picture(posters, full_at, step)
    lit = [i for i, px in enumerate(base) if px != (0, 0, 0)]
    if share is None:
        share = 0.10 + 0.20 * min(1.0, posters / full_at)
    rng = random.Random(step)
    out = []
    for _ in range(frames):
        frame = list(base)
        for i in rng.sample(lit, max(1, round(len(lit) * share))):
            frame[i] = (255, 255, 255) if rng.random() < 0.35 else (0, 0, 0)
        out.append(frame)
    return out


def burst(base: Picture, colour: RGB = (255, 255, 255), frames: int = 3) -> list[Picture]:
    """Rings travelling from the middle to both ends, over the current picture."""
    out = []
    for f in range(frames):
        ring = f * MIDDLE / (frames - 1)
        out.append([
            colour if abs(abs(i // COLS - MIDDLE) - ring) < 1.2 else px
            for i, px in enumerate(base)
        ])
    return out
