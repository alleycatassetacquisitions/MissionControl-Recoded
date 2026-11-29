"""Tests for shared_libraries.protobuf (plain protobuf over HTTP)."""
from __future__ import annotations

from unittest.mock import AsyncMock, MagicMock, patch

import pytest

from custom_components.shared_libraries import mcs_pb2 as pb
from custom_components.shared_libraries.protobuf import PROTOBUF, PbResponse, async_request_pb


def _response(status: int, body: bytes, content_type: str = PROTOBUF) -> MagicMock:
    resp = MagicMock()
    resp.status = status
    resp.headers = {"Content-Type": content_type}
    resp.read = AsyncMock(return_value=body)
    resp.release = MagicMock()
    return resp


@pytest.mark.asyncio
async def test_sends_bare_protobuf_with_headers(hass):
    body = pb.Event(id="e1", name="Neo").SerializeToString()
    resp = _response(200, body)
    with patch("custom_components.shared_libraries.protobuf.async_request",
               new=AsyncMock(return_value=resp)) as req:
        out = await async_request_pb(hass, "master_control_server", "POST", "/events",
                                     token="t", message=pb.EventCreate(name="Neo"))
    kwargs = req.await_args.kwargs
    assert kwargs["headers"] == {"Accept": PROTOBUF, "Content-Type": PROTOBUF}
    assert kwargs["data"] == pb.EventCreate(name="Neo").SerializeToString()
    assert kwargs["token"] == "t"
    assert out.ok and out.decode(pb.Event).name == "Neo"
    resp.release.assert_called_once()


@pytest.mark.asyncio
async def test_get_sends_accept_only(hass):
    with patch("custom_components.shared_libraries.protobuf.async_request",
               new=AsyncMock(return_value=_response(200, b""))) as req:
        await async_request_pb(hass, "k", "GET", "/x")
    assert req.await_args.kwargs["headers"] == {"Accept": PROTOBUF}
    assert req.await_args.kwargs["data"] is None


@pytest.mark.asyncio
async def test_no_url_or_transport_failure_is_status_0(hass):
    with patch("custom_components.shared_libraries.protobuf.async_request",
               new=AsyncMock(return_value=None)):
        out = await async_request_pb(hass, "k", "GET", "/x")
    assert out.status == 0 and not out.ok


def test_decode_rejects_json_and_garbage():
    with pytest.raises(ValueError, match="expected application/protobuf"):
        PbResponse(200, b"{}", "application/json").decode(pb.Event)
    with pytest.raises(ValueError, match="bad alleycat.mcs.v1.Event"):
        PbResponse(200, b"\xff\xff", PROTOBUF).decode(pb.Event)


def test_error_detail_plain_and_fastapi_json():
    assert PbResponse(404, b"Event not found").error_detail() == "Event not found"
    assert PbResponse(422, b'{"detail":"bad tz"}').error_detail() == "bad tz"
