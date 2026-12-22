"""Watch the GBN poster count and grow the curtain light with it. See README.md."""
from __future__ import annotations

import argparse
import json
import logging
import socket
import time
import urllib.request
from typing import Callable
from urllib.parse import urlsplit

from curtain import COLS, ROWS, Curtain, Picture, discover, encode_png
from growth import burst, picture

_LOGGER = logging.getLogger("meru")
POLL_S = 2.0
BURST_GAP_S = 0.35  # an H70B1 keeps up with about 4 pictures a second
DROP_POLLS = 5


def fetch_count(server: str) -> int:
    with urllib.request.urlopen(f"{server.rstrip('/')}/api/posters", timeout=5) as resp:
        return len(json.load(resp))


def idle_seconds(posters: int, full_at: int) -> float:
    """More posters, more motion: the rainbow turns every 60 s at first, every 12 s when full."""
    return 60 - 48 * min(1.0, posters / full_at)


class Visualizer:
    def __init__(self, show: Callable[[Picture], None], full_at: int,
                 clock: Callable[[], float] = time.monotonic,
                 sleep: Callable[[float], None] = time.sleep) -> None:
        self._show, self._full_at, self._clock, self._sleep = show, full_at, clock, sleep
        self.count: int | None = None
        self._step = 0
        self._drops = 0
        self._drawn_at = 0.0

    def _draw(self) -> None:
        self._show(picture(self.count or 0, self._full_at, self._step))
        self._drawn_at = self._clock()

    def update(self, count: int) -> None:
        if self.count is None:
            self.count = count
            self._draw()
        elif count > self.count:
            _LOGGER.info("Posters: %d -> %d", self.count, count)
            for frame in burst(picture(self.count, self._full_at, self._step)):
                self._show(frame)
                self._sleep(BURST_GAP_S)
            self.count, self._step = count, self._step + 1
            self._draw()
        elif count < self.count and self._drops + 1 >= DROP_POLLS:
            _LOGGER.info("Posters: %d -> %d", self.count, count)
            self.count = count
            self._draw()
        elif self._clock() - self._drawn_at >= idle_seconds(self.count, self._full_at):
            self._step += 1
            self._draw()
        # GBN answers [] when it can't resolve the active event, so don't trust one low reading.
        self._drops = self._drops + 1 if count < self.count else 0


def local_ip_towards(host: str) -> str:
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.connect((host, 9))
        return sock.getsockname()[0]


def save_preview(path: str, full_at: int, counts: list[int], scale: int = 10, gap: int = 2) -> None:
    """Contact sheet: one curtain per count, left to right."""
    panel = COLS + gap
    width, height = panel * len(counts) - gap, ROWS
    pics = [picture(n, full_at, n) for n in counts]
    pixels: Picture = []
    for y in range(height * scale):
        for x in range(width * scale):
            p, cx = divmod(x // scale, panel)
            if cx >= COLS:
                pixels.append((60, 60, 60))
                continue
            in_bulb = (x % scale - scale / 2 + .5) ** 2 + (y % scale - scale / 2 + .5) ** 2 < (scale * .36) ** 2
            pixels.append(pics[p][y // scale * COLS + cx] if in_bulb else (10, 10, 14))
    with open(path, "wb") as fh:
        fh.write(encode_png(pixels, width * scale, height * scale))


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--server", help="GBN base URL, e.g. http://<gbn-ip>:8100")
    ap.add_argument("--ip", help="curtain IP (default: find it on the network)")
    ap.add_argument("--full-at", type=int, default=50, help="posters needed to light every bulb")
    ap.add_argument("--demo", action="store_true", help="pretend a poster arrives every 5 s")
    ap.add_argument("--preview", metavar="PNG", help="write a picture of the growth stages and exit")
    args = ap.parse_args()
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(message)s", datefmt="%H:%M:%S")
    if args.full_at < 1:
        ap.error("--full-at must be at least 1")
    if args.preview:
        save_preview(args.preview, args.full_at, [0, 1, 5, 10, 20, 35, 50])
        return
    if not args.server and not args.demo:
        ap.error("give --server, or --demo to run without one")

    ip = args.ip
    if not ip:
        host = (urlsplit(args.server).hostname if args.server else None) or "239.255.255.250"
        ip = discover(local_ip_towards(host))
        if not ip:
            ap.exit(1, "No H70B1 answered. Turn on LAN Control in the Govee Home app, or pass --ip.\n")
    _LOGGER.info("Curtain at %s", ip)
    curtain = Curtain(ip)
    curtain.turn_on()
    viz = Visualizer(curtain.show, args.full_at)
    start = time.monotonic()
    while True:
        try:
            count = int((time.monotonic() - start) / 5) if args.demo else fetch_count(args.server)
            viz.update(count)
        except (OSError, ValueError) as exc:
            _LOGGER.warning("Skipped a check: %s", exc)
        time.sleep(POLL_S)


if __name__ == "__main__":
    try:
        main()
    except KeyboardInterrupt:
        pass
