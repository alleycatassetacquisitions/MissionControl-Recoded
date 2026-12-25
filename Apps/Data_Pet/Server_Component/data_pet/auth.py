"""Bearer auth: device paths use DATA_PET_DEVICE_TOKEN (baked into the FDN),
admin paths use DATA_PET_API_TOKEN (held by Core Configurator)."""
from __future__ import annotations

import hmac
import os
from typing import Annotated

from fastapi import HTTPException, Security, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

_tokens: dict[str, str] = {
    "device": os.getenv("DATA_PET_DEVICE_TOKEN", ""),
    "admin": os.getenv("DATA_PET_API_TOKEN", ""),
}
_ENV_NAMES = {"device": "DATA_PET_DEVICE_TOKEN", "admin": "DATA_PET_API_TOKEN"}

_bearer = HTTPBearer(auto_error=False)
Credentials = Annotated[HTTPAuthorizationCredentials | None, Security(_bearer)]


def set_tokens(*, device: str | None = None, admin: str | None = None) -> None:
    if device is not None:
        _tokens["device"] = device
    if admin is not None:
        _tokens["admin"] = admin


def _check(kind: str, credentials: HTTPAuthorizationCredentials | None) -> None:
    expected = _tokens[kind]
    if not expected:
        raise HTTPException(
            status.HTTP_503_SERVICE_UNAVAILABLE,
            f"DataPet {kind} token not configured. Set {_ENV_NAMES[kind]}.",
        )
    if credentials is None or not hmac.compare_digest(
        credentials.credentials.encode(), expected.encode()
    ):
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "Invalid or missing Bearer token.",
            headers={"WWW-Authenticate": "Bearer"},
        )


def require_device(credentials: Credentials = None) -> None:
    _check("device", credentials)


def require_admin(credentials: Credentials = None) -> None:
    _check("admin", credentials)
