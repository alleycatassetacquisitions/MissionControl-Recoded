from curtain import COLS, ROWS, packets
from growth import lit_bulbs, picture
from visualizer import DROP_POLLS, Visualizer

BLACK = (0, 0, 0)


def lit(pic):
    return {i for i, px in enumerate(pic) if px != BLACK}


def make(full_at=50):
    shown, now = [], [0.0]
    viz = Visualizer(shown.append, full_at, clock=lambda: now[0], sleep=lambda s: None)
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
    viz, shown, _ = make()
    viz.update(3)
    assert len(shown) == 1
    viz.update(4)
    assert len(shown) == 7
    assert lit(shown[-1]) == lit(picture(4, 50))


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


def test_idle_motion_speeds_up_with_posters():
    for count, wait in ((0, 60), (50, 12)):
        viz, shown, now = make()
        viz.update(count)
        now[0] = wait - 1
        viz.update(count)
        assert len(shown) == 1
        now[0] = wait
        viz.update(count)
        assert len(shown) == 2
