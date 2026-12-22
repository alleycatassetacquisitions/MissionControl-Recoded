"""Draw pictures on a Govee H70B1 curtain (20 x 26 bulbs) over the LAN.

Packet format from https://github.com/davemadan/govee-curtain-pixels
(MIT License, Copyright (c) 2026 Dave Madan). Unofficial: Govee firmware updates could break it.
"""
from __future__ import annotations

import base64
import json
import socket
import struct
import time
import zlib

COLS, ROWS = 20, 26
SKU = "H70B1"
SCAN_ADDR = ("239.255.255.250", 4001)
REPLY_PORT, CMD_PORT = 4002, 4003

RGB = tuple[int, int, int]
Picture = list[RGB]  # COLS * ROWS colours, row by row from the top-left


def encode_png(pixels: Picture, width: int, height: int) -> bytes:
    raw = b"".join(
        b"\0" + bytes(v for px in pixels[y * width:(y + 1) * width] for v in px)
        for y in range(height)
    )

    def chunk(kind: bytes, data: bytes) -> bytes:
        return struct.pack(">I", len(data)) + kind + data + struct.pack(">I", zlib.crc32(kind + data))

    return (
        b"\x89PNG\r\n\x1a\n"
        + chunk(b"IHDR", struct.pack(">IIBBBBB", width, height, 8, 2, 0, 0, 0))
        + chunk(b"IDAT", zlib.compress(raw, 9))
        + chunk(b"IEND", b"")
    )


def _seal(data: bytes) -> bytes:
    """Pad to 19 bytes and append the XOR checksum."""
    data = data.ljust(19, b"\0")
    check = 0
    for b in data:
        check ^= b
    return data + bytes([check])


def packets(picture: Picture, brightness: int = 100) -> list[bytes]:
    png = encode_png(picture, COLS, ROWS)
    layer = struct.pack("<BH", 0, len(png)) + png + struct.pack("<BBBBH", 0, 0, 100, 1, 500)
    body = struct.pack("<6BH", 0, 0, 0, brightness, 0, 1, len(layer)) + layer
    rest = [body[i:i + 17] for i in range(14, len(body), 17)]
    out = [_seal(bytes([0xA3, 0, 1, len(rest) + 1, 0x53]) + body[:14])]
    for i, part in enumerate(rest, 1):
        out.append(_seal(bytes([0xA3, 0xFF if i == len(rest) else i]) + part))
    out.append(_seal(bytes.fromhex("33050ad301")))
    return out


class Curtain:
    def __init__(self, ip: str) -> None:
        self.ip = ip
        self._sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)

    def _send(self, cmd: str, data: dict) -> None:
        self._sock.sendto(json.dumps({"msg": {"cmd": cmd, "data": data}}).encode(), (self.ip, CMD_PORT))

    def turn_on(self) -> None:
        self._send("turn", {"value": 1})

    def show(self, picture: Picture, brightness: int = 100) -> None:
        pk = [base64.b64encode(p).decode() for p in packets(picture, brightness)]
        for i in range(0, len(pk), 12):
            self._send("ptReal", {"command": pk[i:i + 12]})
            time.sleep(0.03)


def discover(local_ip: str, timeout: float = 5.0) -> str | None:
    """IP of the first H70B1 that answers a scan. Needs LAN Control on in the Govee app."""
    request = json.dumps({"msg": {"cmd": "scan", "data": {"account_topic": "reserve"}}}).encode()
    with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
        sock.setsockopt(socket.IPPROTO_IP, socket.IP_MULTICAST_IF, socket.inet_aton(local_ip))
        sock.bind((local_ip, REPLY_PORT))
        sock.settimeout(1.0)
        end = time.monotonic() + timeout
        while time.monotonic() < end:
            sock.sendto(request, SCAN_ADDR)
            try:
                while True:
                    data, addr = sock.recvfrom(4096)
                    if json.loads(data)["msg"]["data"].get("sku") == SKU:
                        return addr[0]
            except (TimeoutError, ValueError, KeyError):
                continue
    return None
