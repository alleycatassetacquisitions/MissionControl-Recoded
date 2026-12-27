"""The active event as Game Master holds it, and as nodes and bands carry it."""
from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from custom_components.shared_libraries.active_event import (
    active_band_tag,
    active_event_hex,
    async_resolve_active_event_id,
)


@pytest.mark.parametrize(
    ("data", "full", "tag"),
    [
        (
            {"active_event_id": "0123abcd-4567-89ab-cdef-0123456789ab"},
            "0123abcd456789abcdef0123456789ab",
            "0123abcd4567",
        ),
        ({"active_event_id": None}, None, ""),
        ({"active_event_id": "not-a-uuid"}, None, ""),
        (None, None, ""),  # Game Master not loaded
    ],
)
async def test_active_event(hass, data, full, tag):
    if data is not None:
        hass.data["game_master"] = data
    assert active_event_hex(hass) == full
    assert active_band_tag(hass) == tag


def _mcs(status, body):
    response = MagicMock(status=status)
    response.json = AsyncMock(return_value=body)
    return response


@pytest.mark.parametrize(
    ("token", "response", "expected"),
    [
        ("token", _mcs(200, {"active_event_id": "from-mcs"}), "from-mcs"),
        ("token", _mcs(200, {"active_event_id": None}), "from-game-master"),
        ("token", _mcs(503, {}), "from-game-master"),
        ("token", _mcs(200, ["not", "a", "dict"]), "from-game-master"),
        ("token", None, "from-game-master"),  # MCS has no URL
        ("", None, "from-game-master"),  # no token: MCS is not asked
    ],
)
async def test_resolve_asks_mcs_then_game_master(hass, token, response, expected):
    hass.data["game_master"] = {"active_event_id": "from-game-master"}
    base = "custom_components.shared_libraries.active_event."
    with (
        patch(base + "get_mcs_token", return_value=token),
        patch(base + "async_request", new=AsyncMock(return_value=response)) as request,
    ):
        assert await async_resolve_active_event_id(hass) == expected
    if token:
        assert request.await_args.args[1:] == (
            "master_control_server",
            "GET",
            "/events/active",
        )
    else:
        request.assert_not_awaited()
