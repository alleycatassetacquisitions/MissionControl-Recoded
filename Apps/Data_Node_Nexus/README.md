# Data Node Nexus

Home Assistant face of the FDN MQTT fabric. Operators **page** players and
devices here; LED and haptic are secondary skeleton tools.

**Code:** `data_node_nexus`  
**Path:** `Apps/Data_Node_Nexus/HA_Component/`  
**HA shape:** config entry + sidebar panel + MQTT services (`local_push`)

---

## Dependencies

| Dependency | Why |
|---|---|
| Official **Mosquitto broker** add-on | Venue MQTT broker on HAOS — install before DNN |
| HA `mqtt` integration | Client path for subscribe/publish (auto-wire to Mosquitto add-on) |
| Shared HA Helpers | MQTT publish, fabric presence (`mc/dnn/status/#`) |
| Registration | Roster for page targets via `registration/get_roster` (DNN does not own an MCS client) |
| Broadcast Group Controller | Placement + membership for FDN devices |

DNN never talks to Central Server. Registration owns player writes and the MCS roster poll. DNN never opens a private MQTT socket — only HA’s `mqtt` integration against Mosquitto.

---

## Services

| Service | MQTT topic (under `mc/dnn/`) |
|---|---|
| `data_node_nexus.page` | `cmd/device/{id}/page` · `cmd/all/page` · `cmd/broadcast/{id}/page` |
| `data_node_nexus.set_led` | `cmd/device/{id}/led` · `cmd/all/led` |
| `data_node_nexus.trigger_haptic` | `cmd/device/{id}/haptic` · `cmd/all/haptic` |

**Page targeting**

- `device_id` → one FDN  
- `target: all` → every FDN  
- `broadcast_group_id` → Broadcast Group topic (membership owned by **Broadcast Group Controller**)

**Membership assign (Phase 7):** BGC publishes

```
mc/dnn/cmd/device/{device_id}/membership
{"broadcast_group_id": "lobby" | null}
```

FDN firmware must subscribe to `mc/dnn/cmd/device/{id}/#` (same `device` scope as AlleycatTV) and resubscribe to `mc/dnn/cmd/broadcast/{id}/#` when membership arrives.
Broadcast Group Controller owns placement and membership. The DNN panel edits them by calling its services.

- `player_id` / `role` / `neocorp` → stamped into the payload; routes via `cmd/all` when no device/broadcast is set  

Payload schema: [`docs/dnn_commands.proto`](docs/dnn_commands.proto) (HA publishes UTF-8 JSON with the same field names).

---

## RDN status

RDNs onboard like FDNs: the first presence message on `mc/rdn/status/{id}` creates the HA device `RDN {id}` and `sensor.data_node_nexus_rdn_{id}_presence`. Reports on `mc/rdn/status/{id}/pb` add the detail.

- `rdn_status.py` decodes a report as `RdnStatus` protobuf (JSON is not accepted). Schema copy: [`docs/rdn_status.proto`](docs/rdn_status.proto).
- The entity carries identity and tree position only. Counters change every 5 s and would fill the HA recorder, so the full report is served by `data_node_nexus/get_devices` under `rdns`.
- `last_report_at` is null for a retained report replayed after an HA restart, because its age is unknown.
- Page, LED and haptic still target FDNs only.

**LDNs** (registration stations) onboard the same way from `mc/ldn/status/{id}`, as `LDN {id}` and `sensor.data_node_nexus_ldn_{id}_presence`. They are listed under `ldns`. Registration follows this presence for its desks (`async_listen_presence`) instead of tracking LDNs itself, so its stations need Data Node Nexus.

---

## RDN settings

Admins change RDN settings in the panel, for all RDNs or for one. `rdn_config.py` merges them and publishes one retained `RdnConfig` per node on `mc/rdn/desired/device/{id}/config`. Schema copy: [`docs/rdn_config.proto`](docs/rdn_config.proto).

- The settings are freeze (all RDNs or one) and pinned parent (one). A node's own freeze setting wins over the one for all RDNs.
- Each message is the whole truth: a setting that is off or cleared here is off on the node.
- `time_server` is the host of the Net Time URL in Core Configurator. It must be an IPv4 address; a host name is not sent, because nodes cannot rely on DNS. With no address, a node uses the one its firmware was built with, if any.
- The panel shows when each node last synced its clock, and how far it is from Home Assistant's, in milliseconds. That difference includes the network delay.
- `event_id` is Game Master's active event.
- Configs go out when a node connects, and when a setting, the Net Time URL or the active event changes. Nothing is sent until Home Assistant has finished starting.
- `version` changes with the content. The panel compares it with `config_version` in the node's report to show **Current**, **Out of date** or **Not applied** (version 0).
- Labels ("Gate A") stay in Mission Control and are not sent.
- Removing an RDN from the fabric clears its config topic, settings and label.
- **LDNs** get the same message on `mc/ldn/desired/device/{id}/config`. They have a label and a pinned parent but no freeze, and freezing all RDNs does not affect them. Their settings are stored separately (`data_node_nexus.ldn_config`).

---

## Panel

Sidebar panel (`www/data_node_nexus/dnn-panel.js`):

- Sidebar: FDNs, RDNs, LDNs and Broadcast Groups, with live presence and a search box
- FDN: details, Area and group, then Page / LED / Haptic for that device
- RDN: connection, health, stability and PDN records from its latest report, Area and group, and its settings
- LDN: the same as an RDN, without freeze
- Broadcast Group: its FDNs, RDNs and LDNs, add or remove members, page the group's FDNs
- All FDNs: page everyone, one player, or a role|NeoCorp filter; LED and haptic for all
- All RDNs: side-by-side comparison table, and the settings for all RDNs
- Devices from websocket `data_node_nexus/get_devices` (fabric presence), polled every 5 s
- Areas and groups through Broadcast Group Controller's websocket and services, which still own them
- Roster from `registration/get_roster` (Registration SoR)
- Writes via `hass.callService`, and `data_node_nexus/set_rdn_config` for RDN and LDN settings (admin only) — no LAN `fetch`

---

## File structure

```
HA_Component/
├── custom_components/data_node_nexus/
│   ├── __init__.py
│   ├── config_flow.py
│   ├── const.py
│   ├── payloads.py
│   ├── rdn_config.py
│   ├── rdn_status.py
│   ├── services.yaml
│   ├── strings.json
│   └── manifest.json
├── www/data_node_nexus/
│   └── dnn-panel.js
└── tests/
docs/
├── dnn_commands.proto
├── rdn_config.proto
└── rdn_status.proto
```

---

## Deploy (HA)

1. Install **Mosquitto broker** add-on + **MQTT** integration — see Phase 5a in [`Docs/Home Assistant Config Steps.md`](../../Docs/Home%20Assistant%20Config%20Steps.md).
2. Copy the integration and panel:

```powershell
scp -r "Apps\Data_Node_Nexus\HA_Component\custom_components\data_node_nexus" root@<HA-IP>:/config/custom_components/
scp -r "Apps\Data_Node_Nexus\HA_Component\www\data_node_nexus" root@<HA-IP>:/config/www/
```

Also redeploy Shared HA Helpers if `fabric.py` / `mqtt.py` changed. Merge the `panel_custom` block from `HomeAssist/configuration.yaml`, then `ha core restart`, add **Data Node Nexus** from Devices & services, and hard-refresh the browser.

### Venue migration (from Digital Node Nexus)

HA domain and paths renamed: `digital_node_nexus` → `data_node_nexus`. On an existing venue:

1. Settings → Devices & services → remove the old **Digital Node Nexus** integration (if still present).
2. Delete `/config/custom_components/digital_node_nexus/` and `/config/www/digital_node_nexus/` on HA.
3. Deploy `data_node_nexus` (scp steps above) and merge the updated `HomeAssist/configuration.yaml` block (`data_node_nexus: {}`, panel `url_path: data-node-nexus`, module under `/local/data_node_nexus/`).
4. `ha core restart` → Add **Data Node Nexus** → hard-refresh.

MQTT kind `dnn` / topics `mc/dnn/…` are unchanged — FDN firmware does not need a topic cutover for this rename.

---

## Syntax

Stable identity strings for Ctrl+F rename / debug. Prefer changing the named
constant, then searching for leftover literals.

When you rename an identity string, update this section and `const.py` in the same PR.

### Rename blast radius

| Change this | Also touches |
|---|---|
| MQTT kind `dnn` | BGC `KIND_DNN` + `KIND_DOMAIN` map, fabric `mc/dnn/status/#` subscriptions, FDN firmware MQTT topics, all DNN MQTT command topics |
| Roster WS `registration/get_roster` | DNN panel page targets (Registration owns MCS roster poll) |
| Domain `data_node_nexus` | HA `custom_components/` folder, `manifest.json`, entity_id prefix, `www/data_node_nexus/` |
| Role strings (`hunter`, `bounty`, `unassigned`) | DNN `ROLES` tuple — display aliases of Central `team_name`; Registration has **no** `ROLES` |

### Identity checklist

| Kind | Exact string | Constant / source |
|---|---|---|
| HA domain | `data_node_nexus` | `DOMAIN` in `const.py` |
| MQTT fabric kind | `dnn` | `MQTT_KIND` in `const.py` |
| MQTT fabric kind (RDN) | `rdn` | `MQTT_KIND_RDN` in `const.py`; BGC `KIND_RDN`; `_PREFIXED_KINDS` in `fabric.py` |
| MQTT fabric kind (LDN) | `ldn` | `MQTT_KIND_LDN` in `const.py`; BGC `KIND_LDN`; `_PREFIXED_KINDS` in `fabric.py` |
| Roster (panel) | `registration/get_roster` | Registration WS — DNN does not own an MCS client |
| Extra field (MCS token) | `token` | `EXTRA_MCS_TOKEN` in `const.py` |
| Role values | `hunter`, `bounty`, `unassigned` | `ROLES` tuple in `const.py` — HA aliases only |
| NeoCorp values | `freelancer`, `helix`, `endline`, `reboot` | `NEOCORPS` tuple in `const.py` |
| WS namespace | `data_node_nexus/get_devices` | `WS_GET_DEVICES` in `const.py` |
| WS set RDN / LDN settings | `data_node_nexus/set_rdn_config` | `WS_SET_RDN_CONFIG` in `const.py`; `kind` is `rdn` (default) or `ldn` |
| Active event changed (HA event) | `game_master_active_event_changed` | `EVENT_ACTIVE_CHANGED` in Game Master, `GAME_MASTER_ACTIVE_CHANGED` in `shared_libraries/active_event.py` |
| Panel url_path | `data-node-nexus` | bare literal in `HomeAssist/configuration.yaml` |
| MQTT topic root | `mc/dnn/cmd/device/…`, `mc/dnn/status/…` | `mc_topic` + `resolve_cmd_segments` in `Shared_HA_Helpers` |
| Device cmd grammar | `mc/{kind}/cmd/device/{id}/…` | shared with AlleycatTV / BGC — FDN firmware must match |
