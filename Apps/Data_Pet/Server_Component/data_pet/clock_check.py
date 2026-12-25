"""Check this machine's clock against Net Time over SNTP (UDP 123).

    python -m data_pet.clock_check NET_TIME_HOST [--max-offset 2]

Event time is the server clock (D2); an LXC shares the Proxmox host clock, so
this confirms the host is following Net Time. Exit 1 if the offset is too big.
"""
from __future__ import annotations

import argparse
import socket
import struct
import sys
import time

NTP_EPOCH_OFFSET = 2208988800  # 1900-01-01 -> 1970-01-01


def sntp_offset(host: str, timeout: float = 3.0, port: int = 123) -> float:
    """Seconds the local clock is behind (+) or ahead (-) of `host`."""
    packet = b"\x23" + b"\0" * 47  # LI=0, VN=4, Mode=3 (client)
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
        s.settimeout(timeout)
        t0 = time.time()
        s.sendto(packet, (host, port))
        data, _ = s.recvfrom(512)
        t3 = time.time()
    if len(data) < 48:
        raise ValueError("short SNTP reply")
    secs, frac = struct.unpack("!II", data[40:48])  # transmit timestamp
    server = secs - NTP_EPOCH_OFFSET + frac / 2**32
    return server - (t0 + t3) / 2


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(prog="python -m data_pet.clock_check")
    p.add_argument("host", help="Net Time LXC address")
    p.add_argument("--max-offset", type=float, default=2.0, help="seconds")
    args = p.parse_args(argv)
    try:
        offset = sntp_offset(args.host)
    except (OSError, ValueError) as err:
        print(f"clock check failed: cannot reach Net Time at {args.host}: {err}", file=sys.stderr)
        return 1
    ok = abs(offset) <= args.max_offset
    print(f"offset vs Net Time {args.host}: {offset:+.3f}s ({'OK' if ok else 'TOO FAR'})")
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
