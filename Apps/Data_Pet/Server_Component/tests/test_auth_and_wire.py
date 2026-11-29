"""Bearer auth and protobuf body handling, on a throwaway app using the real dependencies."""
from __future__ import annotations

from typing import Annotated

import pytest
from fastapi import Depends, FastAPI, HTTPException
from fastapi.testclient import TestClient

from data_pet.auth import require_admin, require_device, set_tokens
from data_pet.pb import pb
from data_pet.wire import PROTOBUF, ProtobufResponse, body, plain_text_http_error

from conftest import ADMIN_TOKEN, DEVICE_TOKEN

probe = FastAPI()
probe.add_exception_handler(HTTPException, plain_text_http_error)


@probe.post("/v1/echo", dependencies=[Depends(require_device)])
def echo(req: Annotated[pb.SessionRequest, Depends(body(pb.SessionRequest))]):
    return ProtobufResponse(pb.SessionResponse(status=pb.OK, reaction_text=req.device_id))


@probe.get("/admin/ping", dependencies=[Depends(require_admin)])
def ping():
    return ProtobufResponse(pb.Health(ok=True))


@pytest.fixture
def c() -> TestClient:
    return TestClient(probe)


def _auth(token):
    return {"Authorization": f"Bearer {token}"}


PB_HEADERS = {"Content-Type": PROTOBUF, "Accept": PROTOBUF}


def test_device_round_trip(c):
    req = pb.SessionRequest(player_id=b"\x01" * 16, device_id="A4CF12F0E1D2")
    resp = c.post("/v1/echo", content=req.SerializeToString(),
                  headers={**PB_HEADERS, **_auth(DEVICE_TOKEN)})
    assert resp.status_code == 200
    assert resp.headers["content-type"] == PROTOBUF
    assert pb.SessionResponse.FromString(resp.content).reaction_text == "A4CF12F0E1D2"


@pytest.mark.parametrize("headers", [{}, _auth("wrong"), _auth(ADMIN_TOKEN)])
def test_device_rejects_bad_token(c, headers):
    resp = c.post("/v1/echo", content=b"", headers={**PB_HEADERS, **headers})
    assert resp.status_code == 401
    assert resp.headers["content-type"].startswith("text/plain")


@pytest.mark.parametrize("headers", [{}, _auth(DEVICE_TOKEN)])
def test_admin_rejects_device_token(c, headers):
    assert c.get("/admin/ping", headers=headers).status_code == 401


def test_admin_accepts_admin_token(c):
    assert c.get("/admin/ping", headers=_auth(ADMIN_TOKEN)).status_code == 200


def test_unconfigured_token_is_503(c):
    set_tokens(device="")
    resp = c.post("/v1/echo", content=b"", headers={**PB_HEADERS, **_auth("anything")})
    assert resp.status_code == 503
    assert "DATA_PET_DEVICE_TOKEN" in resp.text


def test_json_body_is_415(c):
    resp = c.post("/v1/echo", json={"device_id": "x"}, headers=_auth(DEVICE_TOKEN))
    assert resp.status_code == 415


def test_garbage_body_is_400(c):
    resp = c.post("/v1/echo", content=b"\xff\xff\xff",
                  headers={**PB_HEADERS, **_auth(DEVICE_TOKEN)})
    assert resp.status_code == 400
    assert "alleycat.data_pet.v1.SessionRequest" in resp.text
