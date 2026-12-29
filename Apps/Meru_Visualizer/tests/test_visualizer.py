from datetime import datetime

from curtain import COLS, ROWS, packets
from growth import lit_bulbs, picture, twinkle
from midnight import COUNT_FROM, FINALE_SHARE, next_new_year, number, play
from visualizer import DROP_POLLS, MIN_GAP_S, REFRESH_S, Visualizer

BLACK = (0, 0, 0)


def lit(pic):
    return {i for i, px in enumerate(pic) if px != BLACK}


def make(full_at=50):
    shown, now = [], [0.0]
    viz = Visualizer(lambda *frames: shown.append(frames), full_at, clock=lambda: now[0], sleep=lambda s: None)
    return viz, shown, now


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


def test_new_poster_bursts_then_settles():
    viz, shown, now = make()
    viz.update(3)
    viz.update(4)
    assert len(shown) == 1  # too soon after the last picture
    now[0] = MIN_GAP_S
    viz.update(4)
    assert len(shown) == 5
    assert [len(frames) for frames in shown] == [3, 1, 1, 1, 3]
    assert set.union(*map(lit, shown[-1])) == lit(picture(4, 50))


def test_brief_empty_reply_is_ignored_but_a_real_drop_is_not():
    viz, shown, _ = make()
    viz.update(10)
    for _ in range(DROP_POLLS - 1):
        viz.update(0)
    viz.update(10)
    assert viz.count == 10 and len(shown) == 1
    for _ in range(DROP_POLLS):
        viz.update(0)
    assert viz.count == 0


def test_picture_refreshes_only_occasionally():
    viz, shown, now = make()
    viz.update(5)
    now[0] = REFRESH_S - 1
    viz.update(5)
    assert len(shown) == 1
    now[0] = REFRESH_S
    viz.update(5)
    assert len(shown) == 2


def test_twinkle_stays_inside_the_growth_and_always_fits():
    for n in range(0, 81):
        for step in range(12):
            frames = twinkle(n, 50, step)
            assert len({tuple(f) for f in frames}) > 1
            assert all(lit(f) <= lit(picture(n, 50)) for f in frames)
            packets(*frames)


def run_show(start, midnight=1000.0, finale_s=300):
    now, shown = [start], []

    def sleep(s):
        now[0] += s

    play(lambda *frames: shown.append((now[0], frames)), midnight, finale_s, clock=lambda: now[0], sleep=sleep)
    return shown, now[0]


def test_countdown_hits_each_second_then_midnight():
    shown, ended = run_show(970.0)
    assert [(t, f[0]) for t, f in shown[:10]] == [(1000.0 - n, number(n)) for n in range(10, 0, -1)]
    assert shown[10][0] == 1000.0 and set(shown[10][1][0]) == {(255, 255, 255)}
    assert ended == 1300.0


def test_late_start_skips_missed_numbers():
    shown, _ = run_show(995.5)
    assert shown[0][1][0] == number(5) and shown[1] == (996.0, (number(4),))
    assert run_show(1010.0)[0][0][0] == 1010.0


def test_numbers_differ_and_the_back_is_a_mirror_image():
    pics = [number(n) for n in range(1, COUNT_FROM + 1)]
    assert len({frozenset(lit(p)) for p in pics}) == COUNT_FROM
    for p in pics:
        rows = [p[y * COLS:(y + 1) * COLS] for y in range(ROWS)]
        used = [x for x in range(COLS // 2) if any(row[x] != BLACK for row in rows)]
        middle = used[0] + used[-1]
        assert all(row[x] == row[COLS // 2 + middle - x] for row in rows for x in used)


def test_turned_numbers_wrap_around_the_edge():
    for turn in (3, -3):
        for n in range(1, COUNT_FROM + 1):
            moved = {i // COLS * COLS + (i + turn) % COLS for i in lit(number(n))}
            assert lit(number(n, turn)) == moved


def test_finale_fits_and_new_year_is_next_january_first():
    for step in range(12):
        packets(*twinkle(1, 1, step, share=FINALE_SHARE))
    assert next_new_year(datetime(2026, 12, 31, 23, 59).timestamp()) == datetime(2027, 1, 1).timestamp()


def test_posters_made_during_the_show_appear_afterwards():
    viz, shown, now = make()
    viz.update(12)
    now[0] = 400.0
    viz.redraw()
    viz.update(15)
    now[0] += MIN_GAP_S
    viz.update(15)
    assert viz.count == 15 and [len(frames) for frames in shown] == [3, 3, 1, 1, 1, 3]
