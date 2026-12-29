# File Structure for Mission Control

This is the **source of truth** for how Mission Control is organized on disk.

If you need to change the file structure:

1. Request the change.
2. Get team approval.
3. Make the change.
4. Update this document so it still matches reality.

**Root directory:** `Z:\CodingProjects\Alleycat\MissionControl\`

Mission Control has **three** on-disk layouts you must keep straight:

| Layout | Where | Purpose |
| --- | --- | --- |
| **Repo (GitHub / hard drive)** | This tree under `MissionControl\` | Source of truth for development |
| **Home Assistant runtime** | HAOS `/config/` (see [On Home Assistant](#on-home-assistant)) | What operators actually run |
| **MCS runtime** | Proxmox LXC `/opt/mcs/` | Companion FastAPI service (not HA) |

Copying from repo → HA flattens `HA_Component\custom_components\<domain>\` and `HA_Component\www\<name>\` into `/config/custom_components/` and `/config/www/`. Tests and READMEs stay in the repo only.

## How apps are organized (repo)

Most apps live under `Apps\` and follow the same layout:


| Folder                            | What it is for                               |
| --------------------------------- | -------------------------------------------- |
| `HA_Component\`                   | Home Assistant files for the app             |
| `HA_Component\www\`               | Web files served by Home Assistant           |
| `HA_Component\custom_components\` | Custom Home Assistant components             |
| `HA_Component\tests\`             | pytest tests for the HA component            |
| `Server_Component\`               | Backend or server code, when the app has one |
| `Server_Component\tests\`         | pytest / TestClient tests for the server     |
| `Client_Component\`               | Client code, when the app has one            |
| `docs\`                           | Documentation that belongs only to that app  |

Tests live next to the code they cover. A `tests\` folder is added to the relevant component when that phase ships tests. Do not keep a second copy of URLs, Player types, or MQTT clients outside these folders.

`requirements_test.txt` lives at repo root and is shared by all HA integration test suites. It is developer and CI tooling — it is never deployed to the HA machine.




## Directory tree (repo)

```text
MissionControl\
├── requirements_test.txt              ← dev/CI only; never deployed to the HA machine
├── .github\
│   └── workflows\
│       └── test.yml
├── Apps\
│   ├── AlleycatTV\
│   │   ├── HA_Component\
│   │   │   ├── www\
│   │   │   └── custom_components\
│   │   ├── Server_Component\
│   │   ├── Client_Component\
│   │   └── docs\
│   ├── Bug_Buster\
│   │   └── HA_Component\
│   │       ├── www\
│   │       └── custom_components\
│   ├── Game_Master\
│   │   ├── README.md
│   │   └── HA_Component\
│   │       ├── www\
│   │       └── custom_components\
│   ├── Core_Configurator\
│   │   ├── README.md
│   │   └── HA_Component\
│   │       ├── www\
│   │       ├── custom_components\
│   │       └── tests\
│   ├── Data_Node_Nexus\
│   │   ├── README.md
│   │   ├── docs\
│   │   │   └── dnn_commands.proto
│   │   └── HA_Component\
│   │       ├── www\
│   │       ├── custom_components\
│   │       └── tests\
│   ├── Galactic_Bounty_Network\
│   │   ├── HA_Component\
│   │   │   ├── www\
│   │   │   └── custom_components\
│   │   └── Server_Component\
│   ├── Registration\
│   │   ├── README.md
│   │   └── HA_Component\
│   │       ├── www\registration\
│   │       ├── custom_components\registration\
│   │       └── tests\
│   ├── Master_Control_Server\
│   │   ├── Server_Component\          ← deploys to LXC /opt/mcs/ (not HA)
│   │   │   ├── main.py
│   │   │   ├── models.py
│   │   │   ├── player_normalize.py  ← Central mode/pdn/email → MCS Player (role alias)
│   │   │   ├── central_client.py
│   │   │   ├── event_details.py     ← MCS-owned event details (SQLite /opt/mcs/event_details.db)
│   │   │   ├── mcs_wire.py          ← protobuf content negotiation
│   │   │   ├── mcs_pb\              ← generated from docs\mcs.proto
│   │   │   ├── scripts\gen_proto.py
│   │   │   └── tests\
│   │   └── docs\
│   │       ├── README.md
│   │       └── mcs.proto            ← MCS wire contract (alleycat.mcs.v1)
│   ├── Meru\
│   │   ├── HA_Component\
│   │   │   ├── www\
│   │   │   └── custom_components\
│   │   └── Server_Component\
│   ├── Net_Time\
│   │   ├── README.md
│   │   ├── Server_Component\          ← deploys to LXC /opt/net_time/
│   │   └── HA_Component\
│   │       ├── custom_components\net_time\
│   │       └── tests\
│   ├── Neon_Grid\
│   │   ├── README.md
│   │   └── HA_Component\
│   │       ├── www\neon_grid\
│   │       ├── custom_components\neon_grid\
│   │       └── tests\
│   └── Broadcast_Group_Controller\
│       └── HA_Component\
│           ├── www\
│           └── custom_components\
├── Libraries\
│   └── Shared_HA_Helpers\
│       ├── README.md
│       ├── panel_kit\               ← Lit + TypeScript sources; npm run build → www/
│       │   ├── package.json
│       │   ├── src\mc-panel\
│       │   └── src\panels\
│       └── HA_Component\
│           ├── custom_components\
│           │   └── shared_libraries\
│           ├── www\
│           │   └── shared_libraries\
│           └── tests\
├── HomeAssist\                        ← merge fragments for /config (not a full HA install)
│   ├── configuration.yaml
│   ├── secrets.yaml.example
│   ├── themes\
│   │   └── alleycat.yaml
│   └── www\
│       ├── alleycat-scanlines.js
│       └── custom-sidebar-config.yaml
├── ProxmoxInstallFiles\               ← one-shot host scripts (copy to Proxmox /root/)
│   ├── install-haos-proxmox.sh
│   ├── install-mcs-proxmox.sh
│   ├── install-alleycattv-proxmox.sh
│   ├── install-gbn-proxmox.sh
│   ├── install-net-time-proxmox.sh
│   └── upgrade-net-time-host-clock.sh
└── Docs\
```

## On Home Assistant

After deploy, Mission Control lives under HAOS **`/config/`** (SSH as `root` to the HA host). Repo paths map as follows:

| Repo path | On HA |
| --- | --- |
| `Apps\Core_Configurator\HA_Component\custom_components\core_configurator\` | `/config/custom_components/core_configurator/` |
| `Apps\Core_Configurator\HA_Component\www\core_configurator\` | `/config/www/core_configurator/` |
| `Apps\Registration\HA_Component\custom_components\registration\` | `/config/custom_components/registration/` |
| `Apps\Registration\HA_Component\www\registration\` | `/config/www/registration/` |
| `Apps\Game_Master\HA_Component\custom_components\game_master\` | `/config/custom_components/game_master/` |
| `Apps\Game_Master\HA_Component\www\game_master\` | `/config/www/game_master/` |
| `Apps\Data_Node_Nexus\HA_Component\custom_components\data_node_nexus\` | `/config/custom_components/data_node_nexus/` |
| `Apps\Data_Node_Nexus\HA_Component\www\data_node_nexus\` | `/config/www/data_node_nexus/` |
| `Apps\Net_Time\HA_Component\custom_components\net_time\` | `/config/custom_components/net_time/` |
| `Apps\Neon_Grid\HA_Component\custom_components\neon_grid\` | `/config/custom_components/neon_grid/` |
| `Apps\Neon_Grid\HA_Component\www\neon_grid\` | `/config/www/neon_grid/` |
| `Libraries\Shared_HA_Helpers\HA_Component\custom_components\shared_libraries\` | `/config/custom_components/shared_libraries/` |
| `Libraries\Shared_HA_Helpers\HA_Component\www\shared_libraries\` | `/config/www/shared_libraries/` |
| `HomeAssist\configuration.yaml` (merge sections) | `/config/configuration.yaml` |
| `HomeAssist\secrets.yaml.example` → real secrets | `/config/secrets.yaml` |
| `HomeAssist\themes\` | `/config/themes/` |
| `HomeAssist\www\alleycat-scanlines.js` | `/config/www/alleycat-scanlines.js` |
| `HomeAssist\www\custom-sidebar-config.yaml` | `/config/www/custom-sidebar-config.yaml` |

Runtime tree (Phase 10 Mission Control shell):

```text
/config/
├── configuration.yaml          ← default_config + frontend.themes + extra_module_url + panel_custom + seeds
├── secrets.yaml                ← cc_master_control_server, token, central_*, etc.
├── automations.yaml            ← HA defaults (keep)
├── scripts.yaml
├── scenes.yaml
├── themes/
│   └── alleycat.yaml
├── custom_components/
│   ├── core_configurator/
│   ├── shared_libraries/
│   ├── registration/
│   ├── game_master/
│   ├── data_node_nexus/
│   ├── alleycattv/
│   ├── broadcast_group_controller/
│   ├── gbn/
│   └── bug_buster/
└── www/                        ← served as /local/...
    ├── alleycat-scanlines.js
    ├── custom-sidebar-config.yaml
    ├── core_configurator/
    ├── shared_libraries/
    │   └── mc-panel.js         ← Lit kit (built from panel_kit/)
    ├── registration/
    ├── game_master/
    ├── data_node_nexus/
    ├── broadcast_group_controller/
    ├── alleycattv/
    ├── gbn/
    └── bug_buster/
```

`frontend.extra_module_url` load order (required). One `frontend:` block only — merge into the existing list; never paste a second `frontend:` / `themes:` / `extra_module_url:` underneath:

```yaml
frontend:
  themes: !include_dir_merge_named themes
  extra_module_url:
    - /hacsfiles/custom-sidebar/custom-sidebar-plugin.js   # HACS — renames upper-left title
    - /hacsfiles/lovelace-card-mod/card-mod.js             # HACS — Alleycat theme extras
    - /local/alleycat-scanlines.js
    - /local/shared_libraries/mc-panel.js
    - /local/core_configurator/core-configurator-client.js
```

Sidebar title text lives in `/config/www/custom-sidebar-config.yaml` (`title: "Mission Control"`). That file is ignored until custom-sidebar is on `extra_module_url` (not Lovelace resources alone).

Master Control Server is **not** under `/config/`. It runs on Proxmox LXC as `/opt/mcs/` (see [`Master Control Server Config Steps.md`](Master%20Control%20Server%20Config%20Steps.md)). HA talks to it over HTTP using the URL + token from Core Configurator.

## Apps



### AlleycatTV

Media distribution system for playing content on many displays during events.
Phase 6: HA integration on the MQTT fabric (`mc/tv`), Proxmox content server
(no MQTT), Pi client, and PC SD distro tool.

**Path:** `Apps\AlleycatTV\`  
**On HA:** `/config/custom_components/alleycattv/` + `/config/www/alleycattv/`  
**App README:** [`Apps/AlleycatTV/README.md`](../Apps/AlleycatTV/README.md)  
**Deploy:** [`Docs/AlleycatTV Config Steps.md`](AlleycatTV%20Config%20Steps.md) · [`ProxmoxInstallFiles/install-alleycattv-proxmox.sh`](../ProxmoxInstallFiles/install-alleycattv-proxmox.sh)

### Bug Buster

Proxmox guest console (termproxy), MQTT spy, companion health, and Central device crash logs via MCS. Ops only — it does not own players, Broadcast Groups, or posters. Monitoring sensors/power buttons are HA Core Proxmox VE. In code this is `bug_buster`.

**Path:** `Apps\Bug_Buster\`  
**On HA:** `/config/custom_components/bug_buster/` + `/config/www/bug_buster/`  
**App README:** [`Apps/Bug_Buster/README.md`](../Apps/Bug_Buster/README.md)  
**Deploy:** [`Docs/Bug Buster Config Steps.md`](Bug%20Buster%20Config%20Steps.md)

### Core Configurator

Single source of truth for Alleycat service **URLs and API tokens** (MCS URL + Bearer, Central primary/secondary, AlleycatTV, GBN, Net Time URL + Bearer, Proxmox URL/node/token, Live RTSP). Other apps call `get_url` / `get_extra`. In code this is `core_configurator` — not Directory.

**Path:** `Apps\Core_Configurator\`  
**On HA:** `/config/custom_components/core_configurator/` + `/config/www/core_configurator/`

### Data Node Nexus

Manages communications with FDNs (Fixed Data Nodes). Mission Control talks to FDNs here first, and later to PDNs (Portable Data Nodes) as well. Phase 5 ships a paging-first HA integration on the MQTT fabric; roster targeting comes from Registration (`registration/get_roster`). Legacy NeoCorp/mode chrome can use MCS-derived overlays when present.

**Path:** `Apps\Data_Node_Nexus\`  
**On HA:** `/config/custom_components/data_node_nexus/` + `/config/www/data_node_nexus/`  
**App README:** [`Apps/Data_Node_Nexus/README.md`](../Apps/Data_Node_Nexus/README.md)

### Galactic Bounty Network

Manages bounty posters, bounty boards, and poster capture. In code this is `gbn` — not Photobooth or `bounty`. Poster chrome templates (hunter/bounty built-ins + customs) live on the guest as `data/poster_templates.json`; clips/posters are **per Event** under `data/events/{id}/` and `media/events/{id}/videos/`; `data/active_event.json` caches the active Event for kiosks (Game Master `PUT /api/events/active`). Public poster links follow the request Host (Core Configurator `gbn` URL). Kiosk pages: `/poster-cycle` (**active-event** posters, 30s) and `/active-players` (game-server list). AlleycatTV Content **+ Poster cycle** plays the former as a webpage playlist item.

**Path:** `Apps\Galactic_Bounty_Network\`  
**On HA:** `/config/custom_components/gbn/` + `/config/www/gbn/`  
**On LXC:** `/opt/gbn/` (uvicorn `gbn`, media + `data/posters.json` + `data/poster_templates.json`)  
**App README:** [`Apps/Galactic_Bounty_Network/README.md`](../Apps/Galactic_Bounty_Network/README.md)  
**Deploy:** [`Docs/GBN Config Steps.md`](GBN%20Config%20Steps.md) · [`ProxmoxInstallFiles/install-gbn-proxmox.sh`](../ProxmoxInstallFiles/install-gbn-proxmox.sh)

### Registration

Home Assistant face of Master Control Server for **players**: roster sensor, services (`sync_now`, `register_player`, `update_player`, soft-deactivate `delete_player`), and sidebar panel. Active event is **read-only** here (`get_active` / coordinator); event create/edit/set-active lives on **Game Master**. Never opens a Central socket. MCS URL/token and GBN URL come from Core Configurator.

**Path:** `Apps\Registration\`  
**On HA:** `/config/custom_components/registration/` + `/config/www/registration/`  
**App README:** [`Apps/Registration/README.md`](../Apps/Registration/README.md)

### Game Master

Home Assistant gameplay panel: event create/edit/set-active (Phase 1c), active-event status from MCS `GET /game-state`, toggle scoring (“game live”) and delayed scores, affiliation catalog CRUD. **set_active_event** (and restore-on-start) pushes the active Event to GBN (`PUT /api/events/active`) so AlleycatTV `/poster-cycle` stays in sync. Create / Edit include an **Event details** box (start date, per-day open hours, timezone, notes, app settings) stored by MCS, with a **Start from** picker that copies an earlier event's details moved to the new dates. Event calls to MCS are protobuf. Specials stay gated until Central APIs exist.

**Path:** `Apps\Game_Master\`  
**On HA:** `/config/custom_components/game_master/` + `/config/www/game_master/`  
**App README:** [`Apps/Game_Master/README.md`](../Apps/Game_Master/README.md)

### Master Control Server

Proxmox companion FastAPI service. The only Central HTTP adapter. Players (JSON create/PATCH; soft-deactivate), events list + game-state active, MCS-owned event details (schedule, timezone, notes, `app_settings`; SQLite `/opt/mcs/event_details.db`; copy from an earlier event), teams, scoring/delayed-scores, device logs (`GET /device-logs`). Venue peer-config hub: `POST /config` (Central + peer snapshot; soft-fail fan-out to GBN/Net Time) and Bearer `GET /config/status`. Not a Home Assistant process. Event and player endpoints answer plain protobuf (`alleycat.mcs.v1`, [`docs/mcs.proto`](../Apps/Master_Control_Server/docs/mcs.proto)) when asked with `Accept: application/protobuf`, JSON otherwise.

**Path:** `Apps\Master_Control_Server\`  
**On LXC:** `/opt/mcs/` (uvicorn via systemd `mcs`)  
**App docs:** [`Apps/Master_Control_Server/docs/README.md`](../Apps/Master_Control_Server/docs/README.md)

### Net Time

LAN NTP authority (chrony) plus management API for Attempt Online Sync, timezone, and Offline Sync. Privileged Proxmox LXC plus a **host clock agent** on the Proxmox node (Offline Sync fallback). Core Configurator holds URL + token; the `net_time` HA integration proxies websocket commands used by the Core Configurator Net Time card (timezone dropdown, local wall-time status). MCS peer fan-out can update `host_clock_url` via Bearer `POST /config` (DEST `/opt/net_time`, underscore).

**Path:** `Apps\Net_Time\`  
**On LXC:** `/opt/net_time/` (uvicorn via systemd `net-time`) + chrony  
**On Proxmox host:** `/usr/local/sbin/net-time-host-clock` (systemd `net-time-host-clock`, port 8721)  
**On HA:** `/config/custom_components/net_time/`  
**App README:** [`Apps/Net_Time/README.md`](../Apps/Net_Time/README.md)  
**Deploy:** [`Docs/Net Time Config Steps.md`](Net%20Time%20Config%20Steps.md) · [`ProxmoxInstallFiles/install-net-time-proxmox.sh`](../ProxmoxInstallFiles/install-net-time-proxmox.sh) · [`upgrade-net-time-host-clock.sh`](../ProxmoxInstallFiles/upgrade-net-time-host-clock.sh)

### Meru

Talks to Meru, our local LLM agent. Meru is a story component in the overall event narrative.

**Path:** `Apps\Meru\`

### Neon Grid

LED lighting: WLED strips (through Home Assistant's own WLED integration) and the Govee H70B1 curtain. Operator modes, and cues that other apps trigger.

**Path:** `Apps\Neon_Grid\`  
**On HA:** `/config/custom_components/neon_grid/` + `/config/www/neon_grid/`  
**App README:** [`Apps/Neon_Grid/README.md`](../Apps/Neon_Grid/README.md)

### Broadcast Group Controller

Controls Broadcast Group membership and writes Home Assistant Areas for physical placement. In code this is `broadcast_group_controller`. Membership SoR is BGC Store (not HA Labels); devices learn group over MQTT. Panel dropdown lists AlleycatTV Content playlist buckets via `list_broadcast_groups`. Offline fabric devices can be removed (`remove_device`) so an id can be reused or retired.

**Path:** `Apps\Broadcast_Group_Controller\`
**On HA:** `/config/custom_components/broadcast_group_controller/` + `/config/www/broadcast_group_controller/`

## Other top-level folders



### Libraries

Shared infrastructure that is not an operator-facing product. These are `custom_component` integrations other apps list in their manifest `dependencies`. They have no sidebar, no config flow, and no operator UI.

The same `HA_Component\` layout applies. Tests live in `HA_Component\tests\`.

**Path:** `Libraries\`

#### Shared HA Helpers

Bearer-auth HTTP helper, plain-protobuf HTTP helper (`protobuf.py`) plus the generated MCS contract (`mcs_pb2.py`), MQTT fabric helpers (topic builder, subscribe/publish/presence wrappers, status/# → device + presence entity, `async_forget_device` to clear retained status), and a panel CSS/JS kit loaded via `extra_module_url`. Other integrations import helpers directly after declaring `"shared_libraries"` as a manifest dependency.

- **Code:** `shared_libraries`
- **Path:** `Libraries\Shared_HA_Helpers\`
- **On HA:** `/config/custom_components/shared_libraries/` + `/config/www/shared_libraries/`

### HomeAssist

Merge fragments for Mission Control’s HA config (not a complete Home Assistant install). Copy/merge into `/config/` on the appliance.

**Path:** `HomeAssist\`  
**On HA:** see [On Home Assistant](#on-home-assistant)

### Docs

Shared documentation for the Mission Control system. That is this folder.

Standing law:

- `Design Principles.md` — nine principles plus Home Assistant as control plane
- `Design Terms.md` — canonical names
- `Home Assistant Mapping.md` — how Home Assistant is used
- `MQTT Communication Principles.md` — topics and MQTT ownership
- `File Structure.md` — this file (repo **and** HA/LXC layouts)
- `Proxmox Config Steps.md` — bare-metal ISO install, subscription nag removal, free (no-subscription) updates
- `Home Assistant Config Steps.md` — Proxmox VM bootstrap + deploying files onto HA
- `Master Control Server Config Steps.md` — Proxmox LXC bootstrap for Master Control Server
- `AlleycatTV Config Steps.md` — Proxmox content server + HA integration + Pi SD flash (Phase 6)
- `GBN Config Steps.md` — Proxmox poster server + HA integration
- `Net Time Config Steps.md` — Proxmox Net Time LXC + host clock agent + Core Configurator Attempt Online Sync / timezone / Offline Sync
- `Bug Buster Config Steps.md` — Proxmox monitoring companion on HA
- `Phase 10 Look At Decisions.md` — community/tools used vs rejected for Lit kit + Alleycat shell

**Path:** `Docs\`

### ProxmoxInstallFiles

One-shot scripts run on the **Proxmox node** shell (copy to `/root/` first). Config Steps stay in `Docs\`; these scripts only create VMs/LXCs.

- `install-haos-proxmox.sh` — downloads the official HAOS KVM image and creates the Home Assistant VM
- `install-mcs-proxmox.sh` — Ubuntu 24.04 LXC for Master Control Server; prints URL + token for Core Configurator
- `install-alleycattv-proxmox.sh` — AlleycatTV content LXC (no MQTT); prints the Core Configurator URL
- `install-gbn-proxmox.sh` — Galactic Bounty Network poster-server LXC
- `install-net-time-proxmox.sh` — Net Time LXC (chrony + API) + host clock agent; prints URL + token for Core Configurator
- `upgrade-net-time-host-clock.sh` — retrofit host clock agent + updated API onto an existing Net Time CT (needed for Offline Sync when the LXC cannot set the clock)

Companion services on Proxmox follow the same pattern going forward: `install-<app>-proxmox.sh` in this folder plus a matching `* Config Steps.md` in `Docs\`. The MQTT broker is an exception — use the official **Mosquitto** Home Assistant add-on (see Phase 5a in `Home Assistant Config Steps.md`), not a Proxmox Mosquitto LXC.

The build-phase sequence stays on the Mission Control Build Plan canvas, not in these files.

**Path:** `ProxmoxInstallFiles\`
