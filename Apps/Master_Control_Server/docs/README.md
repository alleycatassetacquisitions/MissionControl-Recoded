# Master Control Server

> App-root overview + Syntax: [`../README.md`](../README.md). This file is the full endpoint / ops reference.

Proxmox companion service. The **only** Central HTTP adapter for Mission Control.

**Code:** `master_control_server`  
**Path:** `Apps/Master_Control_Server/`  
**Shape:** Standalone FastAPI service — **not** a Home Assistant process.

---

## Role in the architecture

```
Operator (CC panel)
    │  saves MCS URL + token, Central URLs, companion URLs
    ▼
Core Configurator (HA)
    │  fires core_configurator_updated (peer keys) / registration.sync_now
    ▼
Registration integration (HA)
    │  POST /config  peer snapshot (Bearer from CC get_extra)
    ▼
Master Control Server  ←──── /players /events /device-logs  ──── Registration / Bug Buster
    │                 └── soft-fail fan-out POST /config → GBN, Net Time
    │  tries primary, falls back to secondary (game-state also on 404)
    ▼
Central Server (online or LAN)
```

- **Home Assistant does not talk to the Central Server directly.** MCS is the gateway.
- MCS is also the **venue peer-config hub**: Registration pushes Central + companion URLs; MCS fans out to GBN and Net Time. Inspect with `GET /config/status`.
- `Registration` is MCS's HA face for players + events.
- `Bug Buster` reads device crash logs via MCS.
- `GBN` calls MCS for Player data (live overlay on poster reads).

---

## Environment variables (first-boot defaults)

| Variable | Default | Purpose |
|---|---|---|
| `MCS_API_TOKEN` | _(required)_ | Bearer token — **same value** as Core Configurator `master_control_server` → API token |
| `CENTRAL_PRIMARY_URL` | `""` | Online / cloud Central Server (overwritten by HA via `/config`) |
| `CENTRAL_SECONDARY_URL` | `""` | LAN / local Central Server fallback (overwritten by HA via `/config`) |
| `MCS_EVENT_DETAILS_DB` | `/opt/mcs/event_details.db` | SQLite store for MCS-owned event details (survives restarts and updates) |

**Production deploy:** use [`ProxmoxInstallFiles/install-mcs-proxmox.sh`](../../../ProxmoxInstallFiles/install-mcs-proxmox.sh) — see [`Docs/Master Control Server Config Steps.md`](../../../Docs/Master%20Control%20Server%20Config%20Steps.md). The installer generates the token and prints it for Core Configurator / secrets.

`CENTRAL_PRIMARY_URL` and `CENTRAL_SECONDARY_URL` are **first-boot defaults only** — Registration overwrites them on every HA start via `POST /config`. After that, operators change Central URLs from the Core Configurator sidebar.

---

## Protobuf (`alleycat.mcs.v1`)

Mission Control is moving to plain protobuf over HTTP, the same convention the firmware uses with Central: bare proto3 bodies, `Content-Type` / `Accept: application/protobuf`, HTTP status for success or failure, plain-text error detail. The source of truth is [`mcs.proto`](mcs.proto).

| Endpoint | Protobuf response (`Accept: application/protobuf`) | Protobuf request (`Content-Type: application/protobuf`) |
|---|---|---|
| `GET /players` | `Roster` | — |
| `GET /players/{id}` | `Player` | — |
| `GET /device/players/by-pin/{pin}` | Central's `DevicePlayerResponse`, always protobuf | — |
| `GET /events` | `EventList` | — |
| `GET /events/active` | `ActiveEventState` | — |
| `GET /events/{id}` | `Event` | — |
| `GET /events/{id}/details` | `EventDetails` | — |
| `POST /events` | `Event` | `EventCreate` |
| `PATCH /events/{id}` | `Event` | `EventUpdate` |

Without those headers the endpoints keep their JSON shape (JSON field names are the proto field names), so the remaining JSON callers keep working while they move over. Regenerate the Python code after editing the `.proto` with `python scripts/gen_proto.py` (needs `grpcio-tools==1.75.1`). It writes `Server_Component/mcs_pb/` and the copy HA integrations import from `shared_libraries/mcs_pb2.py`. Gencode 6.31.1 loads under both the LXC and Home Assistant's pinned `protobuf==6.32.0`.

---

## Event details (MCS-owned)

Central owns an event's name, venue and the active event. MCS owns an optional **details** block per event: `starts_on`, `day_count`, `schedule[]` (one `{date, opens_at, closes_at}` per open day; gaps are closed days; `closes_at <= opens_at` means after midnight), `timezone` (IANA), `notes`, `app_settings` (an opaque `"<app>.<key>" → value` map that MCS stores without interpreting) and `copied_from_event_id`.

- Stored by MCS in SQLite (`MCS_EVENT_DETAILS_DB`), keyed by event id. Deleting or deactivating an event leaves its details in place, which keeps history.
- Merged into `GET /events`, `GET /events/{id}`, `GET /events/active` and the `POST` / `PATCH` responses (`details: null` when MCS has none).
- Create and patch send only name and venue to Central. A details-only `PATCH` never calls Central's update.
- `starts_on` and `day_count` are derived from the schedule when left empty. Dates, times and timezone are validated (**422** with a plain detail).

---

## Endpoints

### `GET /health` — unauthenticated

Liveness check polled by the Registration `DataUpdateCoordinator`.

```json
{ "status": "ok", "central_primary": "https://...", "central_secondary": "http://..." }
```

### `GET /players` — Bearer required

Player roster from Central (active event), normalized to MCS fields. Optional `page` / `per_page` query params; when omitted, MCS fetches all pages (Central max `per_page=100`).

```json
{
  "count": 2,
  "pagination": { "page": 1, "per_page": 100 },
  "players": [
    {
      "id": "…",
      "name": "Alice",
      "pdn_code": "1234",
      "mode": "hunter",
      "role": "hunter",
      "created_at": "2026-01-01T00:00:00Z",
      "email": "a@example.com",
      "neocorp": "",
      "faction": "",
      "neo_id": "",
      "team_id": null
    }
  ]
}
```

`role` / `mode` are HA-facing aliases derived from Central `team_name` (substring Hunter/Bounty → that mode; else `unassigned`). Legacy `hunter` int: `1→hunter`, `2→bounty`. Roster also includes `team_id`, `team_name`, `active`, `event_id`, and `affiliations[]` from Central. Legacy `neocorp` / `faction` overlays are derived from Allegiance/NeoCorp and Faction category choices when present (MCS may map known NeoCorp names to logo slugs `reboot` / `helix` / `endline` / `freelancer`); unknown names are stored as-is. `neo_id` stays empty unless Central supplies it.

### `GET /players/{player_id}` — Bearer required

Single player record. Returns `404` if not found.

### `GET /device/players/by-pin/{pin}` — Bearer required

The player a PDN stores, by four-digit code. Central's protobuf body is passed on **byte for byte**, never decoded or normalized, because the PDN reads those bytes itself. Returns `404` when no player has the code and `422` when it is not four digits. Registration uses it to write a PDN.

### `POST /players` — Bearer required

Create a player. MCS body: `{ "name", "email?" }`. Forwards to Central as **`application/json`**. Central returns **`PlayerResponse`** (incl. `pdn_code`); MCS responds **201** with the normalized player.

**409 passthrough:** Central text such as `No active event`, duplicate name, or codes exhausted is returned as HTTP 409 with that detail (not a generic 502).

### `PUT /players/{player_id}` — Bearer required

Proxies to Central **`PATCH /players/{id}`**. Body may include `name`, `email` / `clear_email`, `team_id` / `clear_team`, `active`.

### `DELETE /players/{player_id}` — Bearer required

**Soft-deactivate:** Central `PATCH { "active": false }` (no hard DELETE on Central). Returns **204**.

### `POST /events` — Bearer required

Create event → Central `POST /events` JSON `{ name, venue_name? }`, plus optional `details` stored by MCS. Query `?set_active=true` also calls `PUT /events/{id}/active` and stores the event in MCS active memory.

`?copy_details_from=<event id>` starts the details from an earlier event: the hours pattern is moved so day 1 lands on the new `details.starts_on` (day N hours stay day N hours), and the timezone, notes and `app_settings` carry over. Fields sent in `details` win. The source event is never changed. **404** when the source has no details.

### `PATCH /events/{event_id}` — Bearer required

Update event: `name` / `venue_name` → Central `PATCH`; `details` is a partial update kept by MCS (alleycat.mcs.v1 `EventDetailsPatch`). Fields sent replace the stored ones; `schedule` replaces the whole list (JSON may send a plain list); `app_settings` merge, and an empty value removes that key. At least one of `name`, `venue_name` or `details` is required.

### `GET /events/{event_id}` — Bearer required

One event from Central with details merged in. **404** when Central does not list it.

### `GET /events/{event_id}/details[?starts_on=YYYY-MM-DD]` — Bearer required

The stored details; with `starts_on`, moved there and with `copied_from_event_id` set (the Game Master "Start from" preview, so date moving lives only in MCS). **404** when the event has no details.

### `PUT /events/{event_id}/active` — Bearer required

Select active event → Central `PUT` (204). Remembers `active_event_id` in MCS memory.

### `GET /events` — Bearer required

Lists events from Central with details merged in (`{ events, ready: true }`).

### `GET /events/active` — Bearer required

Derived from Central **`GET /game-state`** (`active_event`). Falls back to MCS memory if Central is unreachable:

```json
{
  "ready": true,
  "active_event_id": "…",
  "event": { "id": "…", "name": "…", "venue_name": null, "created_at": "", "details": null },
  "source": "central"
}
```

### `GET /game-state` — Bearer required

Full Central game-state snapshot (`active_event`, `scoring`, `accepting_delayed_scores`, `server_time_utc`). Used by Game Master.

### `PUT /scoring` / `PUT /events/{event_id}/scoring` — Bearer required

Toggle scoring (`{ "enabled": true|false }`). Central itself is **active-event-only** (`PUT /scoring`). Convenience `PUT /scoring` proxies that directly. Compatibility `PUT /events/{event_id}/scoring` succeeds only when `event_id` is the active event; otherwise **409**.

### `PUT /delayed-scores` / `PUT /events/{event_id}/delayed-scores` — Bearer required

Toggle delayed-score acceptance. Same active-event rule as scoring (Central `PUT /delayed-scores`; path form → **409** if not active).

### `GET /events/{event_id}/teams` — Bearer required

List teams for the **active** event (Registration team assign). Central routes are `/teams` (no event id). MCS keeps `/events/{id}/teams` for HA callers but returns **409** when `event_id` is not active. Also `POST` create / `PATCH` rename under the same rule.

### `GET /device-logs` — Bearer required

Proxy Central device crash logs. Query: `page`, `per_page`.

```json
{
  "device_logs": [
    {
      "id": "…",
      "device_mac": "aa:bb:cc:dd:ee:ff",
      "crash_number": 1,
      "uptime_ms": 1000,
      "received_at": "…",
      "reset_reason": 3,
      "software_version": "1.0.0",
      "task_name": "main"
    }
  ],
  "pagination": { "page": 1, "per_page": 20 }
}
```

### `POST /config` — Bearer required

Pushed by Registration on setup, on `registration.sync_now`, and when Core Configurator Save touches peer keys (MCS / Central / GBN / Net Time / AlleycatTV / Proxmox). Body is a **peer snapshot**:

```json
{
  "central_primary": "https://...",
  "central_secondary": "",
  "mcs_url": "http://…:8700",
  "gbn_url": "http://…:8100",
  "net_time_url": "http://…:8720",
  "net_time_token": "…",
  "alleycattv_url": "http://…",
  "host_clock_url": "http://…:8721"
}
```

Pi MQTT broker hints are **not** in this snapshot — AlleycatTV publishes retained `mc/tv/cmd/all/config`.


Returns `204 No Content` even if companion fan-out soft-fails.

| Field | Empty / omitted |
| --- | --- |
| `central_primary` | Empty leaves current |
| `central_secondary` | Omitted leaves current; `""` **clears** (no dead mirror) |
| Peer fields | Empty leaves current; non-empty overwrites |

After store, MCS soft-fails `POST {gbn_url}/config` (`mcs_base` / `mcs_token` / `public_base`) and `POST {net_time_url}/config` (`host_clock_url`, Bearer = Net Time token).

### `GET /config/status` — Bearer required

Diagnostics for the running process (no attach/`import main` needed):

```json
{
  "central_primary": "…",
  "central_secondary": "",
  "peers": {
    "mcs_url": "…",
    "gbn_url": "…",
    "net_time_url": "…",
    "net_time_token": "set",
    "alleycattv_url": "…",
    "host_clock_url": "…"
  },
  "last_fanout": {
    "gbn": { "ok": true, "status": 204 },
    "net_time": { "ok": true, "status": 204 }
  }
}
```

`net_time_token` is redacted (`"set"` or `""`).

---

## Auth contract

MCS uses a single static Bearer token (`MCS_API_TOKEN` on the LXC). The **same** token is stored in Core Configurator (`master_control_server` → API token) and used as GBN’s MCS peer token. Registration and Bug Buster read it via `get_extra` and send `Authorization: Bearer {token}` on protected calls (`/players`, `/events`, `/device-logs`, `/config`, `/config/status`). Neither keeps its own copy of the token.

`/health` is intentionally unauthenticated so the `DataUpdateCoordinator` can detect availability without needing the token in every health probe.

---

## Primary / secondary failover

`central_client` tries `central_primary` first. Transport failure (`status` 0) and **5xx** fall through to `central_secondary`. **404** also falls through for `GET /game-state`, scoring, delayed-scores, and teams so a bad/missing primary does not brick the venue when secondary is healthy. Other 4xx (including 409) return immediately without failover.

---

## Running locally

```bash
cd Apps/Master_Control_Server/Server_Component
MCS_API_TOKEN=my-token uvicorn main:app --reload --port 8700
```

## Running tests

```bash
cd Apps/Master_Control_Server/Server_Component
pip install -e ".[test]"
pytest
```

---

## File structure

```
Apps/Master_Control_Server/
├── README.md                App overview + Syntax (no HA_Component — Proxmox only)
├── Server_Component/
│   ├── pyproject.toml
│   ├── __init__.py
│   ├── main.py              FastAPI app, auth, endpoints, runtime config + active event memory
│   ├── models.py            Player, Event, DeviceLog, Roster, ConfigUpdate, HealthResponse
│   ├── player_normalize.py  Central player fields → MCS Player (mode→role)
│   ├── central_client.py    async httpx — players/events/device-logs + failover
│   ├── event_details.py     MCS-owned event details: SQLite store, validation, copy / date moving
│   ├── mcs_wire.py          protobuf content negotiation + json_format conversions
│   ├── mcs_pb/              generated from docs/mcs.proto (do not edit)
│   ├── scripts/gen_proto.py regenerate mcs_pb/ and shared_libraries/mcs_pb2.py
│   └── tests/
│       ├── conftest.py
│       ├── test_health.py
│       ├── test_players.py
│       ├── test_device_player.py
│       ├── test_events.py
│       ├── test_event_details.py
│       ├── test_device_logs.py
│       ├── test_player_normalize.py
│       ├── test_config.py
│       └── test_central_client.py
└── docs/
    ├── README.md            ← this file (endpoint / ops detail)
    └── mcs.proto            MCS wire contract (source of truth)
```

