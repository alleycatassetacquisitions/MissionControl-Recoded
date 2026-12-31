"""The curtain: packets, pictures, midnight show and the task that spaces them out."""
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from custom_components.neon_grid.curtain import MIN_GAP_S, REFRESH_S, REHEARSAL_LEAD_S, CurtainRunner
from custom_components.neon_grid.govee import COLS, ROWS, packets
from custom_components.neon_grid.midnight import (
    COUNT_FROM,
    FINALE_SHARE,
    next_new_year,
    number,
    play,
)
from custom_components.neon_grid.pictures import lit_bulbs, picture, twinkle

BLACK = (0, 0, 0)


def lit(pic):
    return {i for i, px in enumerate(pic) if px != BLACK}


def test_packets_match_known_good_h70b1_picture():
    pk = packets([(0, 0, 255) if i % COLS < 10 else (255, 0, 0) for i in range(COLS * ROWS)])
    assert len(pk) == 8
    assert pk[0].hex() == "a300010753000000640001610000580089504e3d"
    assert pk[-1].hex() == "33050ad3010000000000000000000000000000ee"


def test_every_poster_adds_bulbs_until_full():
    for n in range(50):
        assert lit(picture(n, 50)) < lit(picture(n + 1, 50))
    assert lit_bulbs(50, 50) == lit_bulbs(80, 50) == COLS * ROWS


def test_growth_starts_in_the_middle_and_reaches_both_ends():
    assert all(8 <= i // COLS <= 17 for i in lit(picture(0, 50)))
    assert {0, ROWS - 1} <= {i // COLS for i in lit(picture(50, 50))}


def test_twinkle_stays_inside_the_growth_and_always_fits():
    for n in range(0, 81):
        for step in range(12):
            frames = twinkle(n, 50, step)
            assert len({tuple(f) for f in frames}) > 1
            assert all(lit(f) <= lit(picture(n, 50)) for f in frames)
            packets(*frames)


async def run_show(start, midnight=1000.0, finale_s=300):
    now, shown = [start], []

    async def sleep(s):
        now[0] += s

    async def show(*frames):
        shown.append((now[0], frames))

    await play(show, midnight, finale_s, lambda: now[0], sleep)
    return shown, now[0]


async def test_countdown_hits_each_second_then_midnight():
    shown, ended = await run_show(970.0)
    assert [(t, f[0]) for t, f in shown[:10]] == [(1000.0 - n, number(n)) for n in range(10, 0, -1)]
    assert shown[10][0] == 1000.0 and set(shown[10][1][0]) == {(255, 255, 255)}
    assert ended == 1300.0


async def test_late_start_skips_missed_numbers():
    shown, _ = await run_show(995.5)
    assert shown[0][1][0] == number(5) and shown[1] == (996.0, (number(4),))
    assert (await run_show(1010.0))[0][0][0] == 1010.0


def test_numbers_differ_and_the_back_is_a_mirror_image():
    pics = [number(n, turn=0) for n in range(1, COUNT_FROM + 1)]
    assert len({frozenset(lit(p)) for p in pics}) == COUNT_FROM
    for p in pics:
        rows = [p[y * COLS:(y + 1) * COLS] for y in range(ROWS)]
        used = [x for x in range(COLS // 2) if any(row[x] != BLACK for row in rows)]
        middle = used[0] + used[-1]
        assert all(row[x] == row[COLS // 2 + middle - x] for row in rows for x in used)


def test_turned_numbers_wrap_around_the_edge():
    for turn in (3, -3):
        for n in range(1, COUNT_FROM + 1):
            moved = {i // COLS * COLS + (i + turn) % COLS for i in lit(number(n, turn=0))}
            assert lit(number(n, turn)) == moved


def test_finale_fits_and_new_year_is_next_january_first():
    for step in range(12):
        packets(*twinkle(1, 1, step, share=FINALE_SHARE))
    tz = ZoneInfo("America/Chicago")
    assert next_new_year(datetime(2026, 12, 31, 23, 59, tzinfo=tz)) == datetime(
        2027, 1, 1, tzinfo=tz
    ).timestamp()


class FakeCurtain:
    def __init__(self):
        self.calls = []

    def turn(self, on):
        self.calls.append(("turn", on))

    def set_brightness(self, percent):
        self.calls.append(("brightness", percent))

    def show(self, *frames):
        self.calls.append(("show", frames))

    def answers(self):
        return True

    def take(self):
        """Frame counts of the uploads since last asked."""
        shown = [len(frames) for name, *rest in self.calls if name == "show" for frames in rest]
        self.calls.clear()
        return shown


def make(start=datetime(2026, 6, 1, tzinfo=ZoneInfo("America/Chicago")), **settings):
    device, now = FakeCurtain(), [0.0]

    async def sleep(s):
        now[0] += s

    async def run(func, *args):
        return func(*args)

    runner = CurtainRunner(
        device, run, lambda: (start + timedelta(seconds=now[0])).astimezone(start.tzinfo),
        clock=lambda: now[0], sleep=sleep,
    )
    runner.update(**{"mode": "poster", "posters": 3, "full_at": 50, **settings})
    return runner, device, now


async def test_new_poster_bursts_then_shows_the_new_count():
    runner, device, now = make()
    await runner.step()
    assert device.calls[:2] == [("turn", True), ("brightness", 100)]
    assert device.take() == [3]
    runner.update(posters=4)
    runner.cue((255, 255, 255))
    assert 0 < await runner.step() <= MIN_GAP_S and device.take() == []  # too soon
    now[0] += MIN_GAP_S
    await runner.step()
    burst_calls = device.calls.copy()
    assert device.take() == [1] * 9 + [3]
    assert set.union(*map(lit, burst_calls[-1][1])) == lit(picture(4, 50))


async def test_mode_change_cuts_a_burst_short():
    runner, device, now = make()
    await runner.step()
    now[0] += MIN_GAP_S
    device.calls.clear()
    runner.cue((255, 255, 255))
    show = device.show

    def turn_off_at_first(*frames):
        show(*frames)
        runner.update(mode="off")

    device.show = turn_off_at_first
    await runner.step()
    await runner.step()
    assert [name for name, *_ in device.calls] == ["show", "turn"]
    assert device.calls[-1] == ("turn", False)


async def test_posters_close_together_share_one_burst():
    runner, device, now = make()
    await runner.step()
    device.take()
    for count in (4, 5, 6):
        runner.update(posters=count)
        runner.cue((255, 255, 255))
        await runner.step()
    now[0] += MIN_GAP_S
    await runner.step()
    await runner.step()
    assert device.take() == [1] * 9 + [3]


async def test_picture_refreshes_only_occasionally():
    runner, device, now = make()
    await runner.step()
    device.take()
    now[0] = REFRESH_S - 1
    await runner.step()
    assert device.take() == []
    now[0] = REFRESH_S
    await runner.step()
    assert device.take() == [3] and runner.answering is True


async def test_manual_draws_nothing_and_off_only_turns_off():
    runner, device, now = make(mode="manual")
    runner.cue((255, 0, 0))
    await runner.step()
    assert device.calls == []
    runner.update(mode="off")
    await runner.step()
    runner.cue((255, 0, 0))
    await runner.step()
    assert device.calls == [("turn", False)]


async def test_poster_count_does_not_redraw_a_mode_that_ignores_it():
    runner, device, now = make(mode="normal")
    await runner.step()
    device.take()
    now[0] += MIN_GAP_S
    runner.update(posters=9)
    await runner.step()
    assert device.take() == []


async def test_midnight_show_plays_on_time_in_local_time_only_when_wanted():
    start = datetime(2026, 12, 31, 23, 59, 40, tzinfo=ZoneInfo("America/Chicago"))
    runner, device, now = make(start, midnight_show=True)
    await runner.step()
    shown = [rest[0] for name, *rest in device.calls if name == "show"]
    assert shown[0] == (number(10),) and shown[9] == (number(1),)
    assert now[0] > 319.9  # 20 s to midnight, then the 5-minute finale

    runner, device, now = make(start, midnight_show=False)
    await runner.step()
    assert device.take() == [3]


async def test_show_starts_30_s_early_and_reaches_zero_at_midnight():
    tz = ZoneInfo("America/Chicago")
    runner, device, now = make(datetime(2026, 12, 31, 23, 58, tzinfo=tz), midnight_show=True)
    midnight, shown, show = 120.0, [], device.show

    def timed_show(*frames):
        shown.append((now[0], frames))
        show(*frames)

    device.show = timed_show
    assert await runner.step() == midnight - 30
    shown.clear()
    now[0] = midnight - 30
    device.calls.clear()
    turned_on = []
    device.turn = lambda on: turned_on.append(now[0])
    await runner.step()
    assert turned_on[0] == midnight - 30
    assert shown[:10] == [(midnight - n, (number(n),)) for n in range(10, 0, -1)]
    assert shown[10] == (midnight, ([(255, 255, 255)] * (COLS * ROWS),))


async def test_mode_change_stops_the_show():
    runner, device, now = make()
    runner.rehearse()
    show = device.show

    def stop_at_five(*frames):
        show(*frames)
        if frames == (number(5),):
            runner.update(mode="off")

    device.show = stop_at_five
    await runner.step()
    assert now[0] < REHEARSAL_LEAD_S
    assert device.calls[-1] == ("turn", False)
