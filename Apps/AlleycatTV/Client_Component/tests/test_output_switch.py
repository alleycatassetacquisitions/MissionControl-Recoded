"""dmabuf-wayland can't show stills: photos must switch mpv to the gpu VO and back."""
from __future__ import annotations

import sys
from pathlib import Path

_PLAYER = Path(__file__).resolve().parents[1] / "alleycattv_player"
if str(_PLAYER) not in sys.path:
    sys.path.insert(0, str(_PLAYER))

import player  # noqa: E402


class _FakeMpv:
    def __init__(self):
        self.sent = []

    def send(self, command):
        self.sent.append(command)


def _player(output):
    p = player.AlleycatTVPlayer.__new__(player.AlleycatTVPlayer)
    p._mpv = _FakeMpv()
    p._mpv_output = output
    return p


def test_photo_switches_to_gpu_then_video_switches_back():
    p = _player((player.MPV_VO, player.MPV_HWDEC))
    p._set_output_for("http://srv/media/photos/a.JPG")
    assert p._mpv.sent == [["set_property", "vo", "gpu"], ["set_property", "hwdec", "no"]]
    p._mpv.sent.clear()
    p._set_output_for("http://srv/media/photos/b.png")
    assert p._mpv.sent == []  # already on gpu
    p._set_output_for("file:///cache/videos/clip.mp4")
    assert p._mpv.sent == [
        ["set_property", "vo", player.MPV_VO],
        ["set_property", "hwdec", player.MPV_HWDEC],
    ]


def test_no_switching_when_not_launched_zero_copy():
    p = _player(None)
    p._set_output_for("http://srv/media/photos/a.jpg")
    assert p._mpv.sent == []
