"""GET /device/players/by-pin/{pin}: Central's protobuf body, passed on untouched."""
from __future__ import annotations

from unittest.mock import patch

import httpx
import pytest

# Not valid UTF-8 and not valid protobuf: any decoding on the way would show.
BODY = b"\x0a\x04\xff\x00\r\n0505\x80"
PRIMARY = "http://primary.example.com/device/players/by-pin/0505"
SECONDARY = "http://secondary.example.com/device/players/by-pin/0505"


@pytest.fixture
def central():
    """Answers by URL (a missing one is unreachable), and the requests made."""
    answers: dict[str, tuple[int, bytes]] = {}
    calls: list[httpx.Request] = []

    def handle(request: httpx.Request) -> httpx.Response:
        calls.append(request)
        if str(request.url) not in answers:
            raise httpx.ConnectError("down")
        status, body = answers[str(request.url)]
        return httpx.Response(status, content=body)

    real = httpx.AsyncClient
    with patch(
        "central_client.httpx.AsyncClient",
        lambda **kw: real(transport=httpx.MockTransport(handle), **kw),
    ):
        yield answers, calls


def _get(client, headers, pin="0505"):
    return client.get(f"/device/players/by-pin/{pin}", headers=headers)


def test_requires_auth(client, central):
    assert _get(client, {}).status_code == 401
    assert central[1] == []


def test_body_is_passed_on_byte_for_byte(client, auth_headers, central):
    answers, calls = central
    answers[PRIMARY] = (200, BODY)
    resp = _get(client, auth_headers)
    assert (resp.status_code, resp.content) == (200, BODY)
    assert resp.headers["content-type"] == "application/protobuf"
    assert [c.headers["accept"] for c in calls] == ["application/protobuf"]


def test_unknown_code_is_404_without_asking_the_secondary(
    client, auth_headers, central
):
    answers, calls = central
    answers[PRIMARY] = (404, b"nope")
    resp = _get(client, auth_headers)
    assert resp.status_code == 404
    assert resp.json()["detail"] == "No player has the code 0505."
    assert len(calls) == 1


@pytest.mark.parametrize("primary", [None, (503, b"<html>")])
def test_secondary_answers_when_the_primary_is_down(
    client, auth_headers, central, primary
):
    answers, _calls = central
    if primary:
        answers[PRIMARY] = primary
    answers[SECONDARY] = (200, BODY)
    assert _get(client, auth_headers).content == BODY


def test_central_down_is_502(client, auth_headers, central):
    assert _get(client, auth_headers).status_code == 502


@pytest.mark.parametrize("pin", ["505", "05050", "12ab", "%2e%2e%2f1"])
def test_malformed_code_never_reaches_central(client, auth_headers, central, pin):
    assert _get(client, auth_headers, pin).status_code in (404, 422)
    assert central[1] == []
