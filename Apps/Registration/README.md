# Registration

Home Assistant face of **Master Control Server** for **player roster** management. Operators register and manage players here. Event management (create / edit / set-active) lives on **Game Master** to prevent registration-desk staff from accidentally changing the active event.

**Code:** `registration`  
**Path:** `Apps/Registration/HA_Component/`  
**HA shape:** config entry + sidebar panel + services (no Proxmox companion)

---

## Dependencies

| Dependency | Why |
|---|---|
| Core Configurator | MCS URL (`master_control_server`), MCS Bearer (`extra.token`), `central_primary` / `central_secondary`, GBN URL (`gbn`) for peer snapshot |
| Shared HA Helpers | `async_request`, `mc-panel.js` |
| Master Control Server | Roster + players + teams |
| Game Master | Active-event cache (read-only); affiliation catalog ownership. Stations read the active event through `shared_libraries.active_event` |
| HA `mqtt` integration | Registration stations (LDNs). The roster works without it |
| Data Node Nexus | Needed for stations: its fabric tracker says which LDNs exist and are online, and it holds their labels. It also sends each station the active event, without which a station refuses to write. The roster works without it |

Registration never stores the MCS token in its own config entry.

---

## Services

| Service | MCS call |
|---|---|
| `registration.sync_now` | Push `/config` + refresh coordinator (`GET /players`) + affiliation catalog |
| `registration.register_player` | `POST /players` JSON (`name` ≤ 32 chars, optional `email`, optional `affiliations`) |
| `registration.update_player` | `PUT /players/{id}` → Central PATCH (`name`/`email`/`team_id`/`active`/`affiliations`) |
| `registration.delete_player` | `DELETE /players/{id}` → soft-deactivate (`active: false`) |

**Event services (create / update / set_active_event) are on Game Master**, not Registration.

Affiliation **catalog** CRUD and HA-only defaults live on **Game Master** (`game_master.create_affiliation_*`, `set_default_affiliation`). Registration reads the catalog via `game_master/get_affiliation_catalog`.

Register payload: `name` (max 32 characters for device displays) + optional `email` + optional `affiliations` map (category UUID → affiliation UUID). Catalog is **per active event**; HA keeps an event-keyed cache for panels (GBN polls the same WS).

**409** errors from Central (especially `No active event`) are raised as `HomeAssistantError` so the panel can show them.

---

## Websocket

| Type | Purpose |
|---|---|
| `registration/get_roster` | Coordinator-cached players (incl. `affiliations[]`) |
| `registration/subscribe_roster` | The same, sent now and after every refresh from MCS (every 60 s, and after each player change), so the panel shows changes made anywhere |
| `registration/get_active_event` | Active event from MCS (`async_fetch_active_event` in Shared HA Helpers) — read-only; name enriched from Game Master's event cache |
| `registration/get_teams` | Teams for active (or given) event. The active event is MCS's, else Game Master's (`async_resolve_active_event_id`) |
| `registration/subscribe_stations` | Stations, desk sessions, and the band and PDN at the given `session_id`, sent now and on every change. It outlasts a reload of Registration: the desk is sent `ready: false`, then the new state |
| `registration/start_session` / `end_session` | Start (optional `label`) or end a desk session |
| `registration/assign_station` | Give a session a `station`, or null. `take: true` takes one another session has |
| `registration/write_band` | Write `player_code` on the band with that `scan_id`, and on the PDN if one without a player is plugged in. The outcome arrives on the subscription |
| `registration/clear_band` | Take the player code off the band with that `scan_id`. Refused while a PDN is plugged in. The outcome arrives on the subscription |
| `registration/create_and_write` | Create `player` (`name`, `email`, `affiliations`) and write them to the band and PDN of that `scan_id`, or only the PDN with `write_band: false`. Returns `name`, `pdn_code`, and `error` when the write did not start |

Affiliation catalog: `game_master/get_affiliation_catalog` (includes HA-only `default_affiliation_id` per category).

Event list: `game_master/get_events` (not Registration).

---

## Bands

An operator starts a **desk session**, gives it a station (LDN), and sees the band on its reader and the PDN on its cable as they change. They can write a four-digit player code to them. `stations.py` holds all of this. Messages: [`docs/rdn_registration.proto`](docs/rdn_registration.proto).

- Sessions exist only in Mission Control. Topics carry the station's node ID, and each desk is sent only its own station's bands.
- Which stations exist and whether they are online comes from Data Node Nexus's fabric tracker (`async_listen_presence` in Shared HA Helpers). Registration does not subscribe to `mc/ldn/status` itself. Removing an LDN from the fabric in Data Node Nexus frees its session and clears its retained scan.
- A session has at most one station and a station at most one session. Sessions and their stations survive a Home Assistant restart. Only an operator ends one.
- A write names the scan the operator was looking at. If the band has changed since, nothing is written.
- The PDN decides what a write does. With no player it gets the player after the band does. If it already has that code, only the band is written. If it has another player, the write is refused with "PDN already registered". With no PDN, or one still starting up, only the band is written.
- **A band registered in this event writes the PDN by itself.** When a band holds a code with the active event's tag and a PDN with no player is plugged in, Registration sends that player to the PDN. No operator, panel or desk session is needed. Each pairing is tried once; plugging the PDN in again retries it. Setting the active event in Game Master also tries every station that has a band and an empty PDN on it. The station cannot do this alone, because it has no link to the server and does not store players.
- **Write PDN only** is offered while a PDN with no player is plugged in and no band is on the reader. It sends the same message with `write_pdn` for the current `scan_id`. It needs pdn `dff23f96` or later on the station and the PDN; older station firmware answers `band_removed` and writes nothing.
- When there was a band, `pdn_removed` and `pdn_write_failed` mean it **was** written.
- For a PDN write, Registration first gets the player from Master Control Server (`GET /device/players/by-pin/{code}`) and sends the bytes to the station unchanged. If the player does not load, is over 1024 bytes, or the band or PDN changes meanwhile, nothing is written.
- **+ PDN only** (under **Create player**) does the next steps for a PDN alone. The reader must be empty, because the station writes any band that is there.
- **+ Band & PDN** (under **Create player**) checks that both are ready, creates the player, then writes the new code to both. Nothing is created when something is missing. If the band or PDN changes meanwhile, the player exists but nothing is written, and the code is left in the Band station box.
- **Clear band** is offered for a band with a player code while no PDN is plugged in. It sends `clear_band`, which makes the band blank. The player stays on the roster. The station needs firmware with that field; older firmware answers `bad_request` and leaves the band as it was.
- The player to write is picked by name or code from the active players of this event. Four digits typed in full also work when the roster does not have them.
- With no answer 10 seconds after sending, the panel says so. A late answer still counts, but not while the same code is being written again: the answer then belongs to the earlier write.
- **Not built yet:** linking a band to a player on the server ([ticket](../../Docs/Server%20Ticket%20-%20Link%20Bands%20to%20Players.md)). Writing puts the code and the active event on the band, and the full player on the PDN.
- After a Home Assistant restart, a band already on the reader shows only once it is lifted and placed again, until the firmware publishes scans retained.

---

## Panel

Sidebar panel (`www/registration/registration-panel.js`):

- **Active Event** — read-only display; "open Game Master to manage events" hint
- **Register / Edit player** — same form switches mode; Name + Email + affiliation dropdowns (Faction creatable); edit adds Team + Active
- Create mode prefills category defaults from Game Master when set
- Roster: Player (name + email), **PDN**, **Team**, Affiliations, **Status**, Created, Poster; **Edit** + **Deactivate**
- **Band station** — the desk session, its station, the band on the reader, the PDN beside it, and writing a code. The browser remembers its session across a reload
- Follows the roster (`registration/subscribe_roster`): a player created or changed anywhere, including their team, shows within a minute, and the Players live and Bounties vs Hunters counts with it
- Bounties vs Hunters: each side's colour drifts slowly, bounties through blue and green, hunters through red and orange. It holds still when the system asks for reduced motion
- Loads again whenever the page is seen again or Home Assistant reconnects, and retries every 5 seconds until it works (`shared/stay-synced.ts`). Home Assistant closes the connection of a page hidden for 5 minutes
- Reads via websocket; player writes via HA services; band commands via websocket

Load order in `configuration.yaml` `frontend.extra_module_url` (panel kit only — full shell order including custom-sidebar is in [`HomeAssist/configuration.yaml`](../../HomeAssist/configuration.yaml)):

1. `/local/shared_libraries/mc-panel.js`
2. `/local/core_configurator/core-configurator-client.js`

---

## File structure

```
HA_Component/
├── custom_components/registration/
│   ├── __init__.py        setup, services (players only), websocket
│   ├── coordinator.py     polls MCS GET /players
│   ├── stations.py        desk sessions, band scans and writes (MQTT)
│   ├── sensor.py          roster count + attributes
│   ├── config_flow.py     install-only
│   ├── const.py
│   ├── services.yaml
│   ├── strings.json
│   └── manifest.json
├── www/registration/
│   └── registration-panel.js
└── tests/
```

Panel TypeScript source: `Libraries/Shared_HA_Helpers/panel_kit/src/panels/registration-panel.ts` (rebuild with `npm run build` in `panel_kit`).

---

## Syntax

Stable identity strings for Ctrl+F rename / debug. Prefer changing the named
constant, then searching for leftover literals.

When you rename an identity string, update this section and `const.py` in the same PR.

### Rename blast radius

| Change this | Also touches |
|---|---|
| Domain `registration` | HA `custom_components/` folder, `manifest.json`, WS namespace `registration/*`, `www/registration/` |
| CC key `master_control_server` | Registration `KEY_MCS`, Game Master, Bug Buster, DNN, install scripts |
| CC key `gbn` | Registration `KEY_GBN`, Game Master, GBN integration, Core Configurator catalog |
| CC keys `central_primary` / `central_secondary` | Registration `KEY_CENTRAL_PRIMARY` / `KEY_CENTRAL_SECONDARY`; MCS reads these from the peer snapshot |
| Player name max (32) | `PLAYER_NAME_MAX_LEN` — device displays truncate at this boundary; Central also enforces it |

### Identity checklist

| Kind | Exact string | Constant / source |
|---|---|---|
| HA domain | `registration` | `DOMAIN` in `const.py` |
| CC key (MCS) | `master_control_server` | `KEY_MCS` in `const.py` |
| CC key (GBN) | `gbn` | `KEY_GBN` in `const.py` |
| CC key (Central primary) | `central_primary` | `KEY_CENTRAL_PRIMARY` in `const.py` |
| CC key (Central secondary) | `central_secondary` | `KEY_CENTRAL_SECONDARY` in `const.py` |
| CC key (AlleycatTV) | `alleycattv` | `KEY_ALLEYCATTV` in `const.py` — peer snapshot only |
| CC key (Net Time) | `net_time` | `KEY_NET_TIME` in `const.py` — peer snapshot only |
| CC key (Proxmox) | `proxmox` | `KEY_PROXMOX` in `const.py` — host-clock URL derivation |
| Extra field (MCS token) | `token` | `EXTRA_MCS_TOKEN` in `const.py` |
| WS (roster) | `registration/get_roster`, `subscribe_roster` | `WS_GET_ROSTER`, `WS_SUBSCRIBE_ROSTER` in `const.py` |
| Dispatcher signal (roster) | `registration_roster_changed` | `SIGNAL_ROSTER_CHANGED` in `const.py` |
| WS (active event — read only) | `registration/get_active_event` | `WS_GET_ACTIVE_EVENT` in `const.py` |
| WS (teams) | `registration/get_teams` | `WS_GET_TEAMS` in `const.py` |
| MQTT fabric kind (LDN) | `ldn` | `MQTT_KIND_LDN` in `const.py` |
| WS (stations) | `registration/subscribe_stations`, `start_session`, `end_session`, `assign_station`, `write_band`, `clear_band`, `create_and_write` | `WS_*` in `const.py` |
| Dispatcher signal (stations) | `registration_stations_changed` | `SIGNAL_STATIONS_CHANGED` in `const.py` |
| Active event changed (HA event) | `game_master_active_event_changed` | `GAME_MASTER_ACTIVE_CHANGED` in `shared_libraries/active_event.py` |
| Session storage key | `registration.sessions` | `SESSION_STORE` in `const.py` |
| Player name max len | `32` | `PLAYER_NAME_MAX_LEN` in `const.py` |
| Panel url_path | `registration` | bare literal in `HomeAssist/configuration.yaml` |
| **Note — no event CRUD** | Registration does **not** own events | Event create/edit/set-active → `Game Master`; event list → `game_master/get_events` |
| **Note — no ROLES** | Registration has **no** `ROLES` constant | Role values come from MCS roster (`hunter` / `bounty` defined in DNN `const.py`) |
