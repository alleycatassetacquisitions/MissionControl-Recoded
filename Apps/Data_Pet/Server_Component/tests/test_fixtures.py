"""fixtures/*.bin are the shared contract with firmware tests; they must match the builders."""
from __future__ import annotations

from data_pet import fixtures


def test_fixture_files_match_builders():
    built = fixtures.build()
    on_disk = {p.stem for p in fixtures.FIXTURES_DIR.glob("*.bin")}
    assert on_disk == set(built), "run: python -m data_pet.fixtures"
    for name, message in built.items():
        data = (fixtures.FIXTURES_DIR / f"{name}.bin").read_bytes()
        assert data == fixtures.encode(message), f"{name}.bin drifted; run: python -m data_pet.fixtures"
        assert type(message).FromString(data) == message


def test_uuids_are_16_raw_bytes():
    for message in fixtures.build().values():
        for field in ("player_id", "request_id"):
            if field in message.DESCRIPTOR.fields_by_name and getattr(message, field):
                assert len(getattr(message, field)) == 16
