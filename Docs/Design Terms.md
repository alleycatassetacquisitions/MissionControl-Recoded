# Design Terms

Shared vocabulary for Mission Control. Use these names in docs, conversations, **and code** so everyone is talking about the same thing.

In the rewrite, use the **final product name** everywhere: sidebar, docs, folders, Home Assistant `domain`, Python packages, JS globals, MQTT namespaces, and tests. Do not keep a second internal nickname.

## Canonical names

Write the product name in prose. In code, use the snake_case form in the table. Abbreviations (DNN, ATV, GBN, MCS) are allowed after the full name has been used, or in MQTT topic prefixes that are already fixed (`mc/dnn`, `mc/tv`).

| Product name | Code (`domain`, package, folder) | Do not use |
| --- | --- | --- |
| Core Configurator | `core_configurator` | Directory, `alleycat_directory`, AlleycatDirectory |
| Data Node Nexus | `data_node_nexus` | — |
| AlleycatTV | `alleycattv` | ATV as a folder or domain |
| Galactic Bounty Network | `gbn` | Photobooth, Bounty, `bounty`, ProjectBounty |
| Master Control Server | `master_control_server` | PPS, Player Proxy Service |
| Registration | `registration` | — |
| Bug Buster | `bug_buster` | ProjectBuggy, `bugbuster` |
| Net Time | `net_time` | NTP Server (as product name) |
| Broadcast Group | `broadcast_group` | Zone |
| Broadcast Group Controller | `broadcast_group_controller` | Zone Controller, `zone_controller`, `alleycat_zone` |
| Neon Grid | `neon_grid` | Meru Visualizer |
| Meru | `meru` | — |
| Shared HA Helpers | `shared_libraries` | — |

Poster capture is part of **Galactic Bounty Network**. It is not a separate Mission Control app named Photobooth. Third-party tools (for example photobooth-app) may be researched for cameras; our product is still GBN.

The endpoint catalog is **Core Configurator**. Say “Core Configurator URL” or `core_configurator` helpers, not “Directory.” Shared API tokens also live in Core Configurator.

Physical place is a Home Assistant **Area**. A content and command membership set is a **Broadcast Group**. Do not call that set a Zone — people will mix it up with Area.

## Devices and systems

### PDN — Portable Data Node

A device players carry and use to play the overall game.

- **Communication:** ESP-Now

### FDN — Fixed Data Node

A device at a fixed location. Players interact with it, and it also acts as a mesh communication hub.

FDNs talk to PDNs, the Central Server, and Home Assistant.

- **Communication:** ESP-Now, HTTP, MQTT

### RDN — Relay Data Node

A device that extends the network. RDNs form a wireless tree whose root is on Ethernet, and report their status to Data Node Nexus.

- **Communication:** ESP-Now, MQTT

### LDN — Linking Data Node

The registration station. It reads and writes players' NFC bands. It runs the RDN firmware and joins the RDN tree, but Mission Control treats it as its own device. An RDN and an LDN never share a node ID.

- **Communication:** ESP-Now, MQTT

### Core Configurator

The Mission Control app that stores service URLs **and** shared API tokens/auth in one place. Other integrations read `get_url` / `get_extra` instead of keeping their own IPs or credentials.

- **Communication:** Home Assistant config entry + helpers
- **Code:** `core_configurator`

### DNN — Data Node Nexus

The Mission Control dashboard for sending messages to FDNs and gathering information from them. Phase 5 focuses on **paging** (MQTT page starts an FDN state machine). LED and haptic remain secondary tools. Roster targeting reads Registration (`registration/get_roster`); mode/NeoCorp chrome uses MCS-derived overlays when present.

- **Communication:** MQTT — `.proto` field numbers are SoR; default wire UTF-8 JSON with dual-read for `MC\x01` protobuf (`shared_libraries.mc_codec`)
- **Used for:** paging, mini-bosses, quests, and virus
- **Code:** `data_node_nexus`



### AlleycatTV (ATV)

The media player app used to play content across the event. Phase 6: HA integration on the `mc/tv` fabric; content files on Proxmox; Pis subscribe to HA-published commands only.

- **Communication:** MQTT (HA ↔ Pi), HTTP (HA ↔ content server)
- **Language:** Python
- **Key tools and formats:** MPV, JSON, IPC
- **Used for:** premade content, scoreboards, GBN poster pages / poster-cycle, and RTSP streams to displays around the event
- **Code:** `alleycattv`
- **Deploy:** `Docs/AlleycatTV Config Steps.md`

### GBN — Galactic Bounty Network

The Mission Control app for creating and updating posters that players see on AlleycatTV. Capture hardware and poster intake belong here.

Poster **chrome** (headline, optional subtitle, amount label, list label, accent color) comes from **poster templates**: built-in Hunter / Bounty seeds auto-apply from roster role; other players pick or save a custom template at intake. Chrome is snapshotted onto each poster. Capture affiliations are typeaheads from the active event’s affiliation catalog; legacy poster fields `neocorp` / `faction` still snapshot Allegiance/Faction-like choices when those categories exist.

Capture **clips** and poster metadata are stored **per Event** (active Event from Game Master / MCS): `media/events/{event_id}/videos/{player_id}.*`, `data/events/{event_id}/posters.json`, and `data/events/{event_id}/meta.json` (display name). GBN also keeps `data/active_event.json` so AlleycatTV kiosks know the active Event when MCS is briefly unreachable. Game Master **set active** pushes that pointer to GBN. Operators can export a zip of clips (player-id filenames) or delete an event’s media from the GBN panel.

Display URLs: single poster `/poster/player/{id}` (resolved against the active Event); **poster-cycle** `/poster-cycle` rotates **that Event’s** posters every 30s (AlleycatTV Content **+ Poster cycle**); **active-players** is a separate game-server curated list.

- **Communication:** HTTP
- **Code:** `gbn`
- **Deploy:** `Docs/GBN Config Steps.md`

### Net Time

The Proxmox companion that is the LAN NTP authority for venues (chrony on UDP 123). Online it syncs to a public NTP pool; offline it keeps serving with a local stratum. A host clock agent on the Proxmox node (TCP 8721) backs **Offline Sync** when the LXC cannot set the shared host clock. Core Configurator stores the management URL + token and exposes Attempt Online Sync, a timezone dropdown, and Offline Sync (manual date/time) via the `net_time` Home Assistant integration. NTP is UTC; the UI shows wall time in the configured timezone.

- **Communication:** NTP/SNTP (UDP 123), HTTP management API (8720), host clock agent (8721)
- **Code:** `net_time`
- **Deploy:** `Docs/Net Time Config Steps.md`

### MCS — Master Control Server

The Proxmox companion that is the only Central HTTP adapter. It owns Mission Control’s Player and Event JSON, proxies Central game-state / scoring / teams / device crash logs, and derives HA `mode`/`role` from Central `team_name` when helpful.

MCS is also the **venue peer-config hub**: on Core Configurator Save **and** on `registration.sync_now`, Registration pushes one peer snapshot to MCS `POST /config` (Central URLs plus companion URLs/tokens). MCS fans out HTTP `POST /config` to LXC companions (GBN, Net Time). Fan-out is soft-fail (MCS still returns 204); inspect peers and last results with Bearer `GET /config/status`. Empty Central secondary from HA clears MCS secondary (omit the field to leave it unchanged). AlleycatTV Pis get year-1 network config via retained MQTT from the AlleycatTV HA integration (HA is the only MQTT publisher). MAC/IP rediscovery for Pis is out of year 1.

Registration is its Home Assistant face for players (event create/edit/set-active lives on **Game Master**). **Game Master** is also the face for gameplay toggles (scoring live/off, delayed scores) and affiliation catalog CRUD. Bug Buster reads device logs through MCS. GBN overlays Player data from MCS. Home Assistant does not talk to the Central Server itself.

MCS proxies Central affiliation catalog routes live (no durable affiliation cache). Player `affiliations[]` come from each Central `PlayerResponse`. Legacy `neocorp` / `faction` overlays are derived from Allegiance/NeoCorp and Faction category names when present.

- **Communication:** HTTP
- **Code:** `master_control_server`

### Registration

The Mission Control dashboard for **player** registration (Phase 1c: event create/edit/set-active moved to **Game Master**). Registration (name ≤ 32 characters + optional email, team assign, event affiliations via dropdowns, soft-deactivate). It talks to MCS (services + panel), not to the Central Server on its own. Gameplay scoring toggles and affiliation **catalog** CRUD (plus HA-only defaults) are on **Game Master**, not here. Registration’s form uses one dropdown per category; **Faction** may create a new choice on type. Edit player switches the same form into edit mode (does not stack below Register). Roster still shows affiliation tags as chips.

- **Code:** `registration`

### Bug Buster

The Mission Control ops tools for Proxmox console (termproxy), companion `/health` checks, MQTT debug, and Central **device crash logs** (via MCS). It reads Proxmox URL/credentials and the MCS Bearer from Core Configurator. Monitoring sensors and power controls are HA Core Proxmox VE. It does not own players, Broadcast Groups, posters, or API tokens.

- **Code:** `bug_buster`

### Broadcast Group Controller

Controls Broadcast Group membership for devices across apps, including AlleycatTV endpoints, FDNs, and lighting. It also writes the Home Assistant Area for physical placement, and can remove inactive fabric devices so a device id can be reused or retired.

- **Code:** `broadcast_group_controller`

### Neon Grid

Controls LED lighting: WLED light strips and the Govee curtain. A **mode** is what the lights do until told otherwise. A **look** is what strips show in a mode. A **cue** is a short reaction over the current mode. WLED controllers are Home Assistant devices owned by its WLED integration.

- **Code:** `neon_grid`

### Endpoint

An AlleycatTV Pi connected to the network. In Home Assistant it is a device, not a Player.

### Area

Physical placement in Home Assistant (`area_registry`). An FDN or AlleycatTV endpoint belongs to an Area. Lighting and “this room” automations target Areas.

Area is **not** a playlist, interrupt, or command-membership group.

### Broadcast Group

Which endpoints, FDNs, and other devices share the same interrupt, playlist, or command. Playlist *buckets* (the operator-facing ids) live on the AlleycatTV content server; Broadcast Group Controller assigns devices to those ids (panel dropdown) and writes membership onto Home Assistant devices (`area_id` plus a `broadcast_group_id` attribute).

Do not call this a Zone. Do not store membership as a Home Assistant Area.

### MQTT fabric

Shared presence and command routing for FDNs and AlleycatTV endpoints, using Home Assistant’s `mqtt` integration against the official **Mosquitto** broker add-on. Status and LWT become presence entities. Commands target this device, `all`, or a Broadcast Group. Operators remove unused offline devices via Broadcast Group Controller so retained status does not keep a retired id alive.

Data Node Nexus and AlleycatTV own payloads (LED, haptic, playback). They do not each open a private MQTT client.

## Players and identity

### Event

A venue session on Central Server. Players register into the **active** event. Mission Control creates/edits/activates events via Master Control Server (`POST` / `PATCH` / `PUT …/active`) from **Game Master**. Active event is read from Central `GET /game-state` (MCS `GET /events/active`). Game Master also pushes the active Event to GBN so poster capture and `/poster-cycle` stay scoped to that session’s clips and posters.

Central owns an event's name, venue and which event is active. **MCS owns the event details**: start date, per-day open hours (`schedule`), timezone, notes and `app_settings` (an opaque `<app>.<key>` → value map apps read their own settings from). Details are merged into every MCS event response, and a new event can **start from** an earlier one (hours pattern moved to the new dates; the earlier event is never changed). See [`Apps/Master_Control_Server/docs/README.md`](../Apps/Master_Control_Server/docs/README.md#event-details-mcs-owned).

### Player

A person playing the game. A Player is a Central Server record, served locally by Master Control Server.

Current Central-aligned fields: `id`, `event_id`, `name`, `pdn_code`, `email`, `team_id`, `team_name`, `active`, `created_at`, `affiliations[]`. Registration writes **name** (max 32 characters for PDN/other device UIs) + optional **email** on create; update may set name/email/team/`active`/affiliations. Hard delete is not offered — deactivate sets `active: false`.

Players are **not** Home Assistant devices. Registration exposes connectivity and a roster summary as entities, plus services for operator workflows. Do not create one `device_tracker` (or similar) per Player.

### Game Master

The Mission Control dashboard for **gameplay** controls on the active event: scoring on/off (“game live”), accept delayed scores, event details (per-day hours of operation, timezone, notes, app settings; stored by MCS), and (later) special-event triggers. It also owns the **affiliation catalog** (create/rename categories and choices) and **HA-only default choice per category** (prefill Registration create; never written to Central), with an event-keyed HA cache cleared when the active event changes. Panels (Game Master, Registration, GBN) poll `game_master/get_affiliation_catalog`. It owns event create / edit / set-active (Phase 1c) so registration-desk staff cannot mis-click set-active. It talks to MCS only.

### Affiliation

Central’s umbrella for **non-scoring** membership a player can belong to. Hierarchy (all **per event**, like teams):

```text
Event
 └── Affiliation category   (operator-named bucket; e.g. Allegiance, Faction)
      └── Affiliation       (choice within that category; e.g. Helix Industries)
           └── Player affiliation  (0 or 1 choice per category)
```

Creating an event does **not** copy categories/choices. Names have no gameplay or scoring meaning. Mission Control registers/assigns via MCS → Central. **Game Master** owns catalog CRUD and optional HA-only defaults per category; **Registration** assigns choices via dropdowns (Faction may create-on-type); GBN selects from the catalog at intake (no create-on-type). The HA catalog cache and defaults store are not MCS durable stores and are not pushed to Central.

**Allegiance** is **not** a Central type — it is a common **category name** in Neo-themed seed/events. **Faction** is another common category name. Casual “sub affiliation” means an affiliation **choice** under a category.

### NeoCorp

Mission Control **legacy** label / GBN poster field `neocorp` for Allegiance-like choices. Prefer Central category + choice names in Registration. When the category is Allegiance/NeoCorp, MCS may derive a logo slug (`reboot` / `helix` / `endline` / `freelancer`) from the choice name for older poster assets; unknown names are stored as-is.

### Faction

Common affiliation **category name** (and legacy GBN poster string field). Choices under that category are event-specific affiliations (e.g. Corvid Alliance).

### Role / Mode

Legacy HA alias for hunter/bounty assignment. Central SoT is **teams** (`team_id` / `team_name`); MCS derives `mode`/`role` from team names containing Hunter/Bounty (else `unassigned`). Legacy Central `hunter` int map is `1→hunter`, `2→bounty` (same in GBN panel). GBN must not define Role; it overlays live Player data from MCS. Poster chrome: hunter → built-in Hunter template, bounty → Bounty, anything else → manually chosen custom template.

### ID

A unique identifier for a player, issued by the Central Server.

### Neo ID

A unique identifier for a player, issued by the NeoBand Server.

### Central Server

The server that stores player data and game data.

### NeoBand Server

The server that stores player data separately from the Central Server.

### Meru

The LLM we are building as an interactive storytelling device for players.

- **Code:** `meru`

## Naming in code

Home Assistant `domain`, Python packages, JS custom elements, websocket APIs, and test module names must match the **Code** column above.

**Example:** `custom_components/core_configurator/`, `hass.data["core_configurator"]`, `window.CoreConfigurator.getUrl`.

**Not:** `alleycat_directory`, `AlleycatDirectory`, `directory-client.js` as the product name.

**Example:** GBN integration domain is `gbn`. Poster capture code lives under GBN, not under a `photobooth` package.

Do **not** use product terms as vague, generic names.

**Example:** an AlleycatTV video player should not be named `player`. Name it something like `alleycattv_media_player`.

**Example:** instead of `ESP32_status`, use something like `FDN_{ID}_status`. That makes it obvious which device on the network is talking.