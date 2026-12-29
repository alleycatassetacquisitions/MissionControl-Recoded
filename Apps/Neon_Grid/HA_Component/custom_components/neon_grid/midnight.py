"""The curtain's New Year show: count down from 10, flash white, then the liveliest rainbow."""
from __future__ import annotations

import colorsys
from collections.abc import Awaitable, Callable
from datetime import datetime

from .govee import COLS, ROWS, Picture
from .pictures import burst, picture, twinkle

COUNT_FROM = 10
FINALE_S = 300
FINALE_REDRAW_S = 60  # repairs the picture if an upload got lost
FINALE_SHARE = 0.45
FLASH_S = 0.6
WHITE, BLACK = (255, 255, 255), (0, 0, 0)

# Every number is at most 9 wide, so it fits on the front and the back of the cylinder.
GLYPHS = {
    10: ("##.######", "##.##..##", "##.##..##", "##.##..##", "##.######"),
    9: ("######", "##..##", "######", "....##", "######"),
    8: ("######", "##..##", "######", "##..##", "######"),
    7: ("######", "....##", "....##", "....##", "....##"),
    6: ("######", "##....", "######", "##..##", "######"),
    5: ("######", "##....", "######", "....##", "######"),
    4: ("##..##", "##..##", "######", "....##", "....##"),
    3: ("######", "....##", "######", "....##", "######"),
    2: ("######", "....##", "######", "##....", "######"),
    1: ("..##..", "####..", "..##..", "..##..", "######"),
}
GLYPH_SCALE = 3


def number(n: int) -> Picture:
    """`n` in big digits, once on each half of the curtain."""
    glyph, half = GLYPHS[n], COLS // 2
    left, top = (half - len(glyph[0])) // 2, (ROWS - len(glyph) * GLYPH_SCALE) // 2
    r, g, b = colorsys.hsv_to_rgb(n / COUNT_FROM, 1, 1)
    colour = (int(r * 255), int(g * 255), int(b * 255))
    out: Picture = [BLACK] * (COLS * ROWS)
    for y in range(len(glyph) * GLYPH_SCALE):
        for x, cell in enumerate(glyph[y // GLYPH_SCALE]):
            if cell == "#":
                for side in (0, half):
                    out[(top + y) * COLS + side + left + x] = colour
    return out


def next_new_year(now: datetime) -> float:
    """Needs an aware `now`: the HA host itself often runs in UTC."""
    return datetime(now.year + 1, 1, 1, tzinfo=now.tzinfo).timestamp()


async def play(show: Callable[..., Awaitable[None]], midnight: float, finale_s: float,
               clock: Callable[[], float], sleep: Callable[[float], Awaitable[None]]) -> None:
    """Run the whole show, timed against `midnight`. A late start skips the numbers it missed."""
    async def wait_until(at: float) -> None:
        await sleep(max(0.0, at - clock()))

    for n in range(COUNT_FROM, 0, -1):
        if clock() < midnight - n + 1:
            await wait_until(midnight - n)
            await show(number(n))
    await wait_until(midnight)
    for frame in [[WHITE] * (COLS * ROWS), *burst(picture(1, 1))]:
        await show(frame)
        await sleep(FLASH_S)
    step = 0
    while clock() < midnight + finale_s:
        await show(*twinkle(1, 1, step, share=FINALE_SHARE))
        step += 1
        await wait_until(min(clock() + FINALE_REDRAW_S, midnight + finale_s))
