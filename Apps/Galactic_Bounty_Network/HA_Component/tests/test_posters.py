"""PosterTracker: a steady count, and created posters announced exactly once."""
from __future__ import annotations

from custom_components.gbn.posters import LOW_READS, PosterTracker


def posters(*ids, event="E1"):
    return [{"id": i, "event_id": event} for i in ids]


def ids(created):
    return [p["id"] for p in created]


def test_only_new_posters_are_created():
    t = PosterTracker()
    assert t.read(posters("a", "b")) == []  # already there when we started
    assert ids(t.read(posters("a", "b", "c"))) == ["c"]
    assert t.read(posters("a", "b", "c")) == []  # a retake keeps its id


def test_first_poster_of_an_empty_event_counts():
    t = PosterTracker()
    t.read([])
    assert ids(t.read(posters("a"))) == ["a"]


def test_brief_empty_answer_is_ignored():
    t = PosterTracker()
    t.read(posters("a", "b"))
    for _ in range(LOW_READS - 1):
        t.read([])
    assert len(t.ids) == 2
    assert t.read(posters("a", "b")) == []


def test_real_drop_is_accepted_and_recovery_is_not_a_rush_of_posters():
    t = PosterTracker()
    t.read(posters("a", "b"))
    for _ in range(LOW_READS):
        t.read([])
    assert t.ids == set()
    assert t.read(posters("a", "b")) == []


def test_another_event_is_a_new_start():
    t = PosterTracker()
    t.read(posters("a"))
    assert t.read(posters("x", "y", event="E2")) == []
    assert ids(t.read(posters("x", "y", "z", event="E2"))) == ["z"]
