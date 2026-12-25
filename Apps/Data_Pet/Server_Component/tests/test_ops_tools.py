from __future__ import annotations

import socket
import struct
import threading
import time
from datetime import datetime, timezone

import pytest

from data_pet import backup, clock_check
from data_pet.engine import hatch
from data_pet.ruleset import load_ruleset
from data_pet.storage import Storage

from conftest import PLAYER, RULESETS


def _db(path):
    rs, _ = load_ruleset(RULESETS / "neo-2027.yaml")
    store = Storage(path)
    store.save(hatch(rs, PLAYER.bytes, datetime(2027, 5, 13, 18, tzinfo=timezone.utc)).creature, "neo-2027")
    return store


def test_backup_rotates_and_restore_round_trips(tmp_path):
    live = tmp_path / "live.db"
    store = _db(live)
    out = tmp_path / "backups"
    for day in range(1, 5):
        backup.backup(live, out, keep=3, now=datetime(2027, 5, day, tzinfo=timezone.utc))
    files = sorted(out.glob("data_pet-*.db"))
    assert [f.name[9:17] for f in files] == ["20270502", "20270503", "20270504"]

    store.delete(PLAYER.bytes)
    assert store.get(PLAYER.bytes) is None
    del store
    assert backup.main(["restore", str(files[-1]), "--db", str(live)]) == 0
    assert Storage(live).get(PLAYER.bytes).stage == "baby"


def test_restore_refuses_non_datapet_file(tmp_path):
    import sqlite3

    other = tmp_path / "other.db"
    sqlite3.connect(other).execute("CREATE TABLE x (a)").connection.commit()
    assert backup.main(["restore", str(other), "--db", str(tmp_path / "live.db")]) == 1


def test_sntp_offset_against_fake_server():
    srv = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    srv.bind(("127.0.0.1", 0))
    port = srv.getsockname()[1]

    def serve():
        data, addr = srv.recvfrom(48)
        now = time.time() + 5.0 + clock_check.NTP_EPOCH_OFFSET  # server is 5 s ahead
        reply = bytearray(48)
        reply[0] = 0x24
        reply[40:48] = struct.pack("!II", int(now), int((now % 1) * 2**32))
        srv.sendto(bytes(reply), addr)

    t = threading.Thread(target=serve)
    t.start()
    try:
        offset = clock_check.sntp_offset("127.0.0.1", port=port)
    finally:
        t.join(2)
        srv.close()
    assert offset == pytest.approx(5.0, abs=0.5)
