"""Draw pictures on a Govee H70B1 curtain (20 x 26 bulbs) over the LAN.

Packet format from https://github.com/davemadan/govee-curtain-pixels
(MIT License, Copyright (c) 2026 Dave Madan). Unofficial: Govee firmware updates could break it.

Everything here blocks. Call it from the executor.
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
SEND_GAP_S = 0.2  # at 0.05 the curtain silently dropped 56-packet uploads; 104 packets got through at 0.15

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


def packets(*frames: Picture) -> list[bytes]:
    """One still picture, or several that the curtain then loops through by itself without blinking.

    Looping needs show type 1 and rising priorities. A duration of 50 instead of 500 was ignored.
    Loops of 6 or more pictures made an H70B1 restart, so stay at 5 or fewer.
    """
    body = struct.pack("<6B", 0, 0, 0, 100, 1 if len(frames) > 1 else 0, len(frames))
    for priority, frame in enumerate(frames, 1):
        png = encode_png(frame, COLS, ROWS)
        layer = struct.pack("<BH", 0, len(png)) + png + struct.pack("<BBBBH", 0, 0, 100, priority, 500)
        body += struct.pack("<H", len(layer)) + layer
    rest = [body[i:i + 17] for i in range(14, len(body), 17)]
    if len(rest) > 254:
        raise ValueError("Too much detail for one upload")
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

    def close(self) -> None:
        self._sock.close()

    def turn(self, on: bool) -> None:
        self._send("turn", {"value": int(on)})

    def set_brightness(self, percent: int) -> None:
        self._send("brightness", {"value": percent})

    def answers(self, tries: int = 3, timeout: float = 2.0) -> bool | None:
        """Whether the curtain replies. None when the reply port is taken, so nobody can tell."""
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as sock:
            try:
                sock.bind(("", REPLY_PORT))
            except OSError:
                return None
            for _ in range(tries):
                try:
                    # Ask from the reply port so a firewall sees the answer as solicited.
                    sock.sendto(b'{"msg":{"cmd":"devStatus","data":{}}}', (self.ip, CMD_PORT))
                    end = time.monotonic() + timeout
                    while (left := end - time.monotonic()) > 0:
                        sock.settimeout(left)
                        if sock.recvfrom(4096)[1][0] == self.ip:
                            return True
                except OSError:  # includes the timeout
                    continue
        return False

    def show(self, *frames: Picture) -> None:
        pk = [base64.b64encode(p).decode() for p in packets(*frames)]
        for i in range(0, len(pk), 12):
            self._send("ptReal", {"command": pk[i:i + 12]})
            time.sleep(SEND_GAP_S)


def discover(local_ip: str, timeout: float = 5.0) -> str | None:
    """IP of the first H70B1 that answers a scan. Needs LAN Control on in the Govee app.

    Raises OSError when another program (such as HA's Govee integration) holds the reply port.
    """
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
