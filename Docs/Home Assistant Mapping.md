# Home Assistant Mapping

How Mission Control uses Home Assistant. Product names follow `Design Terms.md`. The build sequence lives on the Mission Control Build Plan canvas, not here.

North star: if it is live venue state, it is a Home Assistant entity. If it is an operator workflow, it is a panel that calls that integration. If it is a file server or Central adapter, it is a Proxmox companion. Feature apps do not grow a second stack.

## What Home Assistant already is

Build on these. A custom MQTT client, a second device list, or a panel that `fetch()`es a LAN server is fighting the platform.

| Need | Home Assistant mechanism | Rule |
| --- | --- | --- |
| MQTT client | `mqtt` integration + official Mosquitto add-on | Do not open a second broker client inside an app; do not ship a custom broker or Proxmox Mosquitto LXC by default |
| HTTP session | `async_get_clientsession` | Do not create a bare `ClientSession` / httpx in integrations |
| Device + Area registry | `device_registry` / `area_registry` | FDN and AlleycatTV Pi go here; placement writes `area_id` |
| State machine | entities | Presence, LED, playback, health — not ad-hoc dicts the panel re-fetches |
| Actions | services + `services.yaml` | e.g. `registration.sync_now`, `registration.register_player`, `registration.update_player`, `registration.delete_player` (soft-deactivate); `game_master.create_event` / `game_master.update_event` (with optional event `details` and `copy_details_from`), `game_master.set_active_event` |
| Operator UI | frontend + `panel_custom` | Panels are views; integrations own I/O |
| Polling | `DataUpdateCoordinator` | Master Control Server / Proxmox / content health — not a home-rolled timer per app |
| Config | config entries + config flow | YAML import is bootstrap only; live source of truth is the entry + Core Configurator |
| Tests | pytest + `hass` fixture | Assert `hass.states` / `hass.services`. Mock HTTP and MQTT. No live broker in CI. |

## What we add (and as what)

| Name | Shape | Job |
| --- | --- | --- |
| Core Configurator | Home Assistant integration `core_configurator` | Exclusive catalog for service URLs and shared API tokens. YAML seeds once; the config entry is live. Callers read `get_url` / `get_extra`. |
| Shared HA helpers | `custom_component` `shared_libraries`, no sidebar | HTTP client (auth included), plain-protobuf HTTP client + generated MCS contract (`protobuf.py`, `mcs_pb2.py`), MQTT fabric helpers, panel kit. Other integrations list `"shared_libraries"` in manifest `dependencies`. Not a product with its own tab. See `Libraries/Shared_HA_Helpers/README.md`. |
| Master Control Server | Proxmox companion service | Only Central HTTP adapter. Players: JSON `POST`/`PATCH` (HA `PUT`), soft-deactivate `DELETE`. Events list + `game-state` active, MCS-owned event details (schedule, timezone, `app_settings`, copy from an earlier event). Event and player endpoints answer protobuf (`mcs.proto`) on `Accept: application/protobuf`. Teams + scoring/delayed-scores for Game Master. Device logs: `GET /device-logs`. Venue peer-config hub: `POST /config` (Central + peer snapshot, soft-fail fan-out to GBN/Net Time) and Bearer `GET /config/status` (redacted peers + last fan-out). Not a Home Assistant process. |
| Game Master | HA config entry + sidebar panel | Event create/edit/set-active (Phase 1c) + gameplay controls: `GET /game-state`, toggle scoring + delayed scores via MCS. Registration is read-only for active event. Event details form (hours per day, timezone, notes, app settings) with "Start from" an earlier event; event calls to MCS are protobuf. Specials gated until Central APIs exist. |
| Registration | Home Assistant integration `registration` | Home Assistant face of Master Control Server: coordinator, roster sensor, player-register services, panel. Event create/edit/set-active lives on Game Master (Phase 1c). No Central URL or MCS token of its own — both come from Core Configurator. On setup, Core Configurator Save (peer keys), and `sync_now`, pushes the full peer snapshot to MCS `POST /config`. |
| Data Node Nexus | Home Assistant integration `data_node_nexus` | FDN domain: page (primary), LED, haptic. Also tracks RDN and LDN presence and status, and publishes their settings. Fabric owns MQTT presence. Roster targeting reads Registration (`registration/get_roster`); mode/NeoCorp chrome uses MCS-derived overlays when present. Broadcast Group Controller owns placement and membership. |
| AlleycatTV | Home Assistant integration `alleycattv` + Proxmox content server | Playback and content files. Home Assistant is the only MQTT command publisher. Deploy: `Docs/AlleycatTV Config Steps.md`. |
| Galactic Bounty Network | Home Assistant integration `gbn` + Proxmox poster server | Posters and capture **per active Event**. `player_id` is a foreign key to Master Control Server. Panel goes through Home Assistant, not a raw LAN URL. Game Master `set_active_event` pushes active Event to GBN for `/poster-cycle`. Poster chrome templates (hunter/bounty built-ins + customs) and Allegiance/NeoCorp labeling live on the GBN server / panel. |
| Net Time | Home Assistant integration `net_time` + Proxmox chrony LXC + host clock agent | LAN NTP authority. Core Configurator holds URL + token. Attempt Online Sync, timezone dropdown, and Offline Sync on the Core Configurator card call `net_time/*` websocket (not the LAN IP from the browser). Offline Sync may set the Proxmox host clock via the host agent when the LXC cannot. |
| Broadcast Group Controller | Home Assistant integration `broadcast_group_controller` | Physical = Area. Membership = Broadcast Group (BGC Store + MQTT assign). Panel dropdown of Content playlist buckets (`list_broadcast_groups`). Can remove offline fabric devices. See `Apps/Broadcast_Group_Controller/README.md`. |
| Neon Grid | Home Assistant integration `neon_grid` | LED strips through HA's own WLED integration, and the Govee curtain over the LAN. Operator modes (`select.neon_grid_mode`) and cues (`neon_grid.play_cue`). Reacts to `gbn_poster_created` and `game_master_scoring_changed`; those apps do not know about lights. |
| Bug Buster | Home Assistant integration `bug_buster` | Proxmox console (termproxy), MQTT spy, companion health, Central device crash logs via MCS (`bug_buster/device_logs` → `GET /device-logs`). Reads Proxmox credentials + MCS Bearer from Core Configurator. Guest sensors/power buttons are Core `proxmoxve`. Ops only. Does not own venue types or tokens. |

Players are not devices. Home Assistant devices are hardware (FDN, Pi, Proxmox guest). A Player is a Central record. Registration must not create one device per Player.

## Platform is done when

True:

- One Core Configurator URL (and shared token where needed) per service
- One HTTP client (auth inside it)
- One MQTT fabric for FDN and AlleycatTV endpoints
- One Player type via Master Control Server
- One Broadcast Group membership list
- Panels call Home Assistant, not LAN IPs
- pytest green in CI for the slice that shipped

False:

- A new app with its own Central fetch
- A second MQTT publish path for the same command
- GBN defining Role
- Data Node Nexus scraping AlleycatTV for Broadcast Group membership (`/api/broadcast_groups` or any sibling HTTP)
- `rest.yaml` as a shadow Registration
- Proxmox guests or media files living inside Home Assistant
