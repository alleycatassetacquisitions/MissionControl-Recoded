# DataPet

Creature server for the Data Node family. A FastAPI Proxmox companion (like Net_Time and MCS) and the source of truth for every creature. The FDN, Home Assistant and MCS all talk to it in **plain protobuf over HTTP**.

The plan lives in `pdn/docs/data-pet/MISSION_CONTROL_PLAN.md`.

## Layout

```
docs/data_pet.proto        wire contract, the source of truth (pdn copies it via upstream.lock.json)
docs/data_pet.options      nanopb size limits; keep in step with the .proto
Server_Component/
  data_pet/
    main.py                HTTP shell: protobuf in/out, auth, plain-text errors
    service.py             gate (event, registration, open hours) -> engine -> storage
    engine.py              pure rules: hatch, catch_up, start_session, apply_action, advance_stage, mood_for
    ruleset.py             pydantic ruleset schema + validation errors
    ruleset_store.py       rulesets/<name>.yaml: list, copy, reload
    event_clock.py         open-hours arithmetic + cached active event from MCS
    mcs_client.py          DataPet -> MCS in protobuf (active event, registration)
    storage.py             SQLite: creatures, creature_values, action_log, request_ids
    simulate.py            pacing tool (M2)
    report.py              action_log balancing report (M7)
    backup.py              nightly backup / restore (M6)
    clock_check.py         SNTP offset vs Net Time (M6)
    fixtures.py            reference .bin builders shared with firmware tests
    pb/                    generated: data_pet_pb2 (this contract) + mcs_pb2 (MCS contract)
  rulesets/                default.yaml, neo-2027.yaml
  sim/neo-fake-event.yaml  a pretend 4-day Neo
  fixtures/*.bin           reference bytes the firmware tests also decode
  scripts/gen_proto.py     regenerate pb/ (and the HA copy)
  scripts/fdn.py           pretend to be an FDN against a running server
HA_Component/custom_components/data_pet/
                           lite integration: websocket bridge, entities, card (www/)
deploy/install-data-pet-proxmox.sh
                           LXC installer / updater (systemd, /opt/data_pet, backups)
```

## Develop

```sh
cd Apps/Data_Pet/Server_Component
pip install -e ".[test,dev]"
pytest
python -m data_pet.simulate --ruleset rulesets/neo-2027.yaml --event sim/neo-fake-event.yaml
DATA_PET_DEVICE_TOKEN=dev DATA_PET_API_TOKEN=admin DATA_PET_DB=./dev.db \
  DATA_PET_MCS_URL=http://127.0.0.1:8700 DATA_PET_MCS_TOKEN=... uvicorn data_pet.main:app --port 8730
python scripts/fdn.py --token dev --player <uuid> session hatch feed play:hit pet
curl -s http://127.0.0.1:8730/health | protoc --decode=alleycat.data_pet.v1.Health -I ../docs ../docs/data_pet.proto
```

HA tests need Linux (HA imports `fcntl`/`resource`). On Windows they run with a throwaway shim on `PYTHONPATH` (stub `fcntl.py`, `resource.py`, and a `sitecustomize.py` that disables `pytest_socket.disable_socket`). CI on Linux needs none of that.

After changing a `.proto`: `python scripts/gen_proto.py` (needs `grpcio-tools==1.75.1`, which emits 6.31.1 gencode that loads on the LXC and under HA's pinned `protobuf==6.32.0`). Then run `python -m data_pet.fixtures` if the reference messages changed (tests fail until the `.bin` files match).

## Wire rules

- Bodies are bare proto3 bytes; `Content-Type: application/protobuf`; requests also send `Accept: application/protobuf`.
- HTTP status carries transport success or failure, with plain-text error bodies. Game outcomes (not registered, no active event, event closed) are `200` with a `SessionStatus`.
- Only add fields. Never reuse a field number; retire with `reserved`.
- `/v1/hatch` and `/v1/action` are idempotent on `request_id` (16 bytes): a retry gets the stored response bytes and changes nothing.

## Endpoints

| Path | Auth | Messages | Notes |
|---|---|---|---|
| `GET /health` | none | → `Health` | ruleset + reason, MCS reachable, active event, open now |
| `POST /v1/session` | device | `SessionRequest` → `SessionResponse` | catch-up, visit bonus (after `min_gap_hours`), evolution |
| `POST /v1/hatch` | device | `HatchRequest` → `ActionResponse` | 409 + status name when not `OK` |
| `POST /v1/action` | device | `ActionRequest` → `ActionResponse` | 404 no pet, 409 unavailable, 400 missing HIT/MISS |
| `GET /admin/creatures/{uuid}` | admin | → `AdminCreature` | 404 = no pet |
| `DELETE /admin/creatures/{uuid}` | admin | → 204 | fixes at the venue |
| `GET /admin/summary` | admin | → `AdminSummary` | "today" is in the event timezone |
| `GET /admin/rulesets` | admin | → `RulesetList` | |
| `POST /admin/rulesets/copy` | admin | `RulesetCopyRequest` → `RulesetInfo` (201) | never overwrites; 409 if the name exists |
| `POST /admin/ruleset/reload` | admin | → `RulesetInfo` | reports the ruleset the event asks for, with errors |
| `GET /admin/reports/actions[?since_unix_ms=]` | admin | → `ActionReport` | balancing (M7) |
| `POST /admin/config` | admin | `ServerConfig` → 204 | MCS URL + token, pushed by the HA integration |

### Gate rules

1. Active event from MCS `GET /events/active` (cached 3 minutes). If MCS is down, the last known event is used and `/health` shows `mcs_reachable: false`.
2. Ruleset: the event's `app_settings["data_pet.ruleset"]`, if that file exists and is valid; otherwise `default` (`ruleset_reason: default_fallback`).
3. Registration: MCS `GET /players/{uuid}` (cached 60 s, 10 s for "no"). Registered means the player exists, is active, and isn't tied to a different event. If MCS is down, players who already have a pet carry on; new players get 503.
4. Open hours: the event schedule (`DATA_PET_NO_SCHEDULE` decides what happens when the event has no hours: `wall_clock` or `closed`). Ages and decay count open minutes only, times `time_scale`.

## Home Assistant (M5)

Copy `HA_Component/custom_components/data_pet/` into HA `/config/custom_components/`, restart, then add the **DataPet** integration. Enter the server URL and admin token (or leave them empty once Core Configurator has a `data_pet` key; that key always wins). The integration:

- pushes Core Configurator's MCS URL + token to DataPet on setup and on every Core Configurator update;
- adds `binary_sensor.data_pet_online` and `sensor.data_pet_creatures`;
- serves the card at `/data_pet_static/data-pet-card.js` and loads it on every dashboard. Add `type: custom:data-pet-card` to any dashboard (no sidebar panel). The card shows status, a player lookup from the MCS roster, delete pet, the ruleset list, **Copy as…**, **Reload**, and the action report.

Websocket: `data_pet/health`, `summary`, `lookup`, `players`, `delete_creature`, `rulesets`, `ruleset_copy`, `ruleset_reload`, `report`.

## Deploy (M6)

```sh
scp -r Apps/Data_Pet root@<proxmox>:/root/data_pet-src
ssh root@<proxmox> NET_TIME_HOST=<net-time-ip> DATA_PET_TIMEZONE=America/Los_Angeles \
  bash /root/data_pet-src/deploy/install-data-pet-proxmox.sh
# later, code only:
ssh root@<proxmox> UPDATE_CTID=<ctid> bash /root/data_pet-src/deploy/install-data-pet-proxmox.sh
```

- Unprivileged Ubuntu LXC, `/opt/data_pet/`, unit `data-pet` (port 8730), `/etc/data_pet.env` with generated `DATA_PET_API_TOKEN` and `DATA_PET_DEVICE_TOKEN`.
- Live rulesets are in `/opt/data_pet/rulesets-live/`, seeded from the shipped ones only when missing. Code updates never overwrite on-site tuning.
- `data-pet-backup.timer` runs nightly at 04:15 and keeps 14 backups in `/opt/data_pet/backups/`. Restore: stop `data-pet`, run `python -m data_pet.backup restore <file>`, start it again.
- The clock check (`python -m data_pet.clock_check <net-time-ip>`) runs at install when `NET_TIME_HOST` is set. An LXC shares the host clock, so a bad offset means the Proxmox host isn't following Net Time.

## Tuning on site (M7)

Edit `/opt/data_pet/rulesets-live/<name>.yaml` (or **Copy as…** in the card), press **Reload** in the card, and check the errors it shows. Look at the action report in the card, or run `python -m data_pet.report --db /opt/data_pet/data_pet.db --since 2027-05-13`.

## Still to wire in

DataPet was kept out of the shared files while it was secret. These one-line hooks make it first-class:

- `ProxmoxInstallFiles/`: move `deploy/install-data-pet-proxmox.sh` there as the plan names it.
- Core Configurator `SERVICE_CATALOG`: add `KEY_DATA_PET = "data_pet"` with an admin-token extra. The integration already prefers it.
- `.github/workflows/test.yml`: add the Server_Component and HA_Component test steps.

## Status

- [x] M0 Groundwork: skeleton, protobuf `/health`, Bearer auth
- [x] M1 Contract: `.proto`, nanopb options, generated Python, reference fixtures. Still to do: review with the lead dev, pin into pdn
- [x] M2 Ruleset and engine, `event_clock`, `simulate` (the pretend Neo matches the plan's timing table)
- [x] M3 Storage and device API: SQLite, session/hatch/action, retries, MCS registration in protobuf
- [x] M4 MCS event details (generic, in MissionControl): details store, copy, Game Master form, protobuf on MCS
- [x] M5 Lite HA integration and card
- [x] M6 Installer, nightly backup, clock check. First real run 2026-11-28 on the test Proxmox: health OK, clock +0.001 s vs Net Time, manual backup OK, timer scheduled. The HA integration is copied into HA but not added through the UI yet
- [x] M7 Reload from the card, action report
