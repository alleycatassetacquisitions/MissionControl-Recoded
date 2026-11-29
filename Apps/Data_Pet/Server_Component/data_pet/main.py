"""DataPet server — the source of truth for every creature (D1).

Design contracts:
  - Proxmox companion laid out like Net_Time / MCS; not a Home Assistant process.
  - Every endpoint speaks plain protobuf (alleycat.data_pet.v1, docs/data_pet.proto).
  - /health is open. /v1/* needs DATA_PET_DEVICE_TOKEN; /admin/* needs DATA_PET_API_TOKEN.
  - Game outcomes are 200 + SessionStatus; HTTP errors carry plain-text bodies.

Env (all optional except the tokens):
  DATA_PET_DB            SQLite path              (/opt/data_pet/data_pet.db)
  DATA_PET_RULESETS      ruleset directory        (<install>/rulesets)
  DATA_PET_CONFIG        pushed ServerConfig file (/opt/data_pet/server_config.bin)
  DATA_PET_MCS_URL / DATA_PET_MCS_TOKEN   first-boot MCS seed; POST /admin/config overrides
  DATA_PET_TIMEZONE      when an event has hours but no timezone (UTC)
  DATA_PET_NO_SCHEDULE   active event without hours: wall_clock | closed (wall_clock)

Run locally:  uvicorn data_pet.main:app --port 8730
"""
from __future__ import annotations

import logging
import os
from contextlib import asynccontextmanager
from pathlib import Path
from typing import Annotated

from fastapi import Depends, FastAPI, Query, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import PlainTextResponse, Response
from starlette.exceptions import HTTPException  # base class: also covers router 404/405

from . import __version__
from .auth import require_admin, require_device
from .event_clock import EventClock
from .mcs_client import McsClient
from .pb import pb
from .ruleset_store import RulesetError, RulesetStore
from .service import BadRequest, Conflict, DataPet, NotFound, Unavailable, parse_player_path
from .storage import Storage, from_ms
from .wire import PROTOBUF, ProtobufResponse, body, plain_text_http_error

logging.basicConfig(level=logging.INFO, format="%(levelname)s:%(name)s:%(message)s")
_LOGGER = logging.getLogger(__name__)

SERVER_DIR = Path(__file__).resolve().parent.parent
_service: DataPet | None = None


def _config_path() -> Path:
    return Path(os.getenv("DATA_PET_CONFIG", "/opt/data_pet/server_config.bin"))


def _load_pushed_config() -> pb.ServerConfig:
    try:
        return pb.ServerConfig.FromString(_config_path().read_bytes())
    except (OSError, ValueError):
        return pb.ServerConfig()


def build_from_env() -> DataPet:
    pushed = _load_pushed_config()
    mcs = McsClient(
        pushed.mcs_url or os.getenv("DATA_PET_MCS_URL", ""),
        pushed.mcs_token or os.getenv("DATA_PET_MCS_TOKEN", ""),
        fallback_tz=os.getenv("DATA_PET_TIMEZONE", "UTC"),
    )
    return DataPet(
        store=Storage(os.getenv("DATA_PET_DB", "/opt/data_pet/data_pet.db")),
        rulesets=RulesetStore(Path(os.getenv("DATA_PET_RULESETS", str(SERVER_DIR / "rulesets")))),
        clock=EventClock(mcs, no_schedule=os.getenv("DATA_PET_NO_SCHEDULE", "wall_clock")),
        mcs=mcs,
    )


def set_service(service: DataPet | None) -> None:
    global _service
    _service = service


def svc() -> DataPet:
    global _service
    if _service is None:
        _service = build_from_env()
    return _service


Service = Annotated[DataPet, Depends(svc)]


@asynccontextmanager
async def _lifespan(_app: FastAPI):
    s = svc()
    for entry in s.rulesets.entries():
        if entry.errors:
            _LOGGER.warning("ruleset %s invalid: %s", entry.name, "; ".join(entry.errors))
    _LOGGER.info("DataPet %s up; MCS %s", __version__, s.mcs.base_url or "(not configured)")
    yield


app = FastAPI(title="DataPet", version=__version__, openapi_url=None, lifespan=_lifespan)
app.add_exception_handler(HTTPException, plain_text_http_error)

_STATUS = {BadRequest: 400, NotFound: 404, Conflict: 409, Unavailable: 503, RulesetError: 409}


@app.exception_handler(RequestValidationError)
async def _validation_error(_, exc: RequestValidationError) -> PlainTextResponse:
    return PlainTextResponse(str(exc), status_code=422)


for _exc, _code in _STATUS.items():
    def _handler(_req, exc, code=_code) -> PlainTextResponse:
        return PlainTextResponse(str(exc), status_code=code)
    app.add_exception_handler(_exc, _handler)


def _raw(data: bytes) -> Response:
    return Response(data, media_type=PROTOBUF)


# ---- ops ----

@app.get("/health", tags=["ops"])
async def health(s: Service) -> ProtobufResponse:
    return ProtobufResponse(await s.health())


# ---- device API (FDN) ----

@app.post("/v1/session", dependencies=[Depends(require_device)], tags=["device"])
async def session(s: Service, req: Annotated[pb.SessionRequest, Depends(body(pb.SessionRequest))]):
    return ProtobufResponse(await s.session(req))


@app.post("/v1/hatch", dependencies=[Depends(require_device)], tags=["device"])
async def hatch(s: Service, req: Annotated[pb.HatchRequest, Depends(body(pb.HatchRequest))]):
    return _raw(await s.hatch(req))


@app.post("/v1/action", dependencies=[Depends(require_device)], tags=["device"])
async def action(s: Service, req: Annotated[pb.ActionRequest, Depends(body(pb.ActionRequest))]):
    return _raw(await s.action(req))


# ---- admin (Home Assistant integration) ----

admin = [Depends(require_admin)]


@app.get("/admin/creatures/{player_id}", dependencies=admin, tags=["admin"])
async def admin_creature(s: Service, player_id: str):
    await s.clock.refresh()
    return ProtobufResponse(s.admin_creature(parse_player_path(player_id)))


@app.delete("/admin/creatures/{player_id}", dependencies=admin, tags=["admin"],
            status_code=status.HTTP_204_NO_CONTENT)
async def admin_delete_creature(s: Service, player_id: str) -> Response:
    if not s.store.delete(parse_player_path(player_id)):
        raise NotFound("no creature for this player")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@app.get("/admin/summary", dependencies=admin, tags=["admin"])
async def admin_summary(s: Service):
    await s.clock.refresh()
    return ProtobufResponse(s.summary())


@app.get("/admin/rulesets", dependencies=admin, tags=["admin"])
async def admin_rulesets(s: Service):
    await s.clock.refresh()
    return ProtobufResponse(s.ruleset_list())


@app.post("/admin/rulesets/copy", dependencies=admin, tags=["admin"])
async def admin_ruleset_copy(
    s: Service, req: Annotated[pb.RulesetCopyRequest, Depends(body(pb.RulesetCopyRequest))]
):
    entry = s.rulesets.copy(req.from_name, req.to_name)
    return ProtobufResponse(s.ruleset_info(entry, False), status_code=201)


@app.post("/admin/ruleset/reload", dependencies=admin, tags=["admin"])
async def admin_ruleset_reload(s: Service):
    await s.clock.refresh(force=True)
    return ProtobufResponse(s.reload())


@app.get("/admin/reports/actions", dependencies=admin, tags=["admin"])
async def admin_report(s: Service, since_unix_ms: Annotated[int, Query(ge=0)] = 0):
    return ProtobufResponse(s.report(from_ms(since_unix_ms) if since_unix_ms else None))


@app.post("/admin/config", dependencies=admin, tags=["admin"], status_code=status.HTTP_204_NO_CONTENT)
async def admin_config(
    s: Service, req: Annotated[pb.ServerConfig, Depends(body(pb.ServerConfig))]
) -> Response:
    """MCS URL + token from Core Configurator (pushed by the DataPet HA integration)."""
    current = _load_pushed_config()
    if req.mcs_url:
        current.mcs_url = req.mcs_url
    if req.mcs_token:
        current.mcs_token = req.mcs_token
    s.mcs.configure(base_url=req.mcs_url or None, token=req.mcs_token or None)
    try:
        path = _config_path()
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(current.SerializeToString())
        path.chmod(0o600)
    except OSError as err:
        _LOGGER.warning("could not persist pushed config: %s", err)
    await s.clock.refresh(force=True)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
