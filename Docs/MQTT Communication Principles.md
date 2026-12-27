# MQTT Communication Principles

Rules for MQTT communication between Mission Control and other devices.

Topics are **not** hardcoded per device at flash time. Each device builds its own ID topic, shares the same `all` topic, and subscribes to a Broadcast Group topic only after Broadcast Group Controller assigns that group.

## Ownership

- **Broker:** official Mosquitto broker add-on on Home Assistant OS. HA’s `mqtt` integration is the only Mission Control MQTT client path.
- Home Assistant is the **only** MQTT command publisher. The AlleycatTV server must not publish the same commands.
- Apps use Home Assistant’s `mqtt` integration (`async_subscribe` / `async_publish`). Do not open a second broker client inside Data Node Nexus, AlleycatTV, or Bug Buster.
- Status and LWT create a Home Assistant device and a presence entity (`online` / `offline` / `unknown`). Status topics are retained; retiring a device requires clearing that retain (Broadcast Group Controller **Remove from fabric** / `remove_device` on offline devices only).
- Commands target this device, `all`, or a Broadcast Group. Membership comes from Broadcast Group Controller, not from firmware flash and not from a scrape of another app. Membership assign topics are also retained; remove clears them. Delivery policy (D8): (1) retain on assign, (2) republish on offline→online, (3) operator `force_republish_membership` with tv status-JSON ack — no silent periodic watchdog.
- Data Node Nexus owns FDN payloads (LED, haptic, page, protobuf) reads RDN and LDN status reports and publishes their settings. AlleycatTV owns playback payloads. The MQTT fabric owns presence and routing.

Bug Buster’s MQTT spy is debug-only. It does not become a second command path.

New code uses the `broadcast` topic segment. Do not add `zone` to new topics, attributes, or services.

## Fixed Data Nodes (FDNs)

FDN hardware uses the Data Node Nexus (`dnn`) topic namespace.


| Who it is for | Topic | How it is assigned |
| --- | --- | --- |
| This device | `mc/dnn/cmd/device/{DEVICE_ID}/#` | Built from the node's own ID (same `device` scope as TV) |
| Every FDN | `mc/dnn/cmd/all/#` | The same constant on every FDN, not a per-device list |
| Active alert | `mc/dnn/desired/alert` | One shared name for all nodes |
| This Broadcast Group | `mc/dnn/cmd/broadcast/{id}/#` | Not hardcoded. Broadcast Group Controller assigns the group after the node appears |

**Firmware:** pdn/FDN must subscribe to `mc/dnn/cmd/device/{id}/#` (not the old flat `mc/dnn/cmd/{id}/#`). HA publishers already use the unified grammar.


When a node is moved to a new Broadcast Group, firmware subscribes to the new `cmd/broadcast/{id}/#` topic and unsubscribes from the old one.

Command action segments under those wildcards (Phase 5 DNN):

| Action | Topic suffix | Payload |
| --- | --- | --- |
| Page | `…/page` | JSON `PageCmd` (`text`, `duration`, `scroll`, optional `player_id` / `role` / `neocorp`) |
| LED | `…/led` | JSON `LedCmd` |
| Haptic | `…/haptic` | JSON `HapticCmd` |

Schema SoR: [`Apps/Data_Node_Nexus/docs/dnn_commands.proto`](../Apps/Data_Node_Nexus/docs/dnn_commands.proto) and [`Apps/AlleycatTV/docs/alleycattv.proto`](../Apps/AlleycatTV/docs/alleycattv.proto). HA publishers go through `shared_libraries.mc_codec` (field numbers from those protos). **Default wire is UTF-8 JSON** so current FDN firmware keeps working. **Binary wire** is `MC\x01` + proto3 bytes; Pi (and future FDN) **dual-read** JSON or binary. Flip DNN/ATV publish to `wire="protobuf"` when the fleet is ready — do not dual-publish two payloads on one topic.

## Relay Data Nodes (RDNs)

RDN hardware uses its own `rdn` topic namespace. Data Node Nexus tracks it beside `dnn`. Mission Control reads their reports and publishes each node's settings.

| What | Topic | Retained | Payload |
| --- | --- | --- | --- |
| Presence | `mc/rdn/status/{id}` | yes | plain `online`; Last Will `offline` |
| Status report | `mc/rdn/status/{id}/pb` | yes | `RdnStatus` protobuf, about every 5 s |
| Settings | `mc/rdn/desired/device/{id}/config` | yes | `RdnConfig` protobuf, published by Data Node Nexus |

`{id}` is the node id as two digits (`07`).

- **Presence decides whether the device exists.** A status report adds detail to a device; it never creates one or marks it online.
- **Protobuf only:** the report is an encoded `RdnStatus`, with or without the `MC\x01` prefix. JSON is rejected with a log warning. HA subscribes without text decoding because it would otherwise drop binary payloads.
- **Schema SoR:** `lib/alleycat-server/proto/rdn-status.proto` in the pdn firmware repo. Copy: [`rdn_status.proto`](../Apps/Data_Node_Nexus/docs/rdn_status.proto).
- **Settings:** each message is the whole truth: version, active event, Net Time address, freeze and pinned parent. Data Node Nexus merges the settings for all RDNs with the node's own before publishing. It is plain protobuf with no `MC\x01` prefix. Schema copy: [`rdn_config.proto`](../Apps/Data_Node_Nexus/docs/rdn_config.proto).
  - The node carries nothing over from the message before. A field that is missing or zero is off: not frozen, not pinned, no event. The exception is `time_server`: empty means the address the firmware was built with, if any.
  - An empty payload means everything off, reported as version 0.
  - The node applies whatever is retained and never compares versions. It echoes the version in `RdnStatus.config_version`, and keeps the last message across restarts.
  - `RdnConfig` is the only source for the event id, freeze and pinned parent. There is no `mc/rdn/desired/event` topic and no `freeze` or `pin` command. `reboot` is still a command.
  - Child limit (4), depth limit (3 hops) and report interval (5 s) are firmware constants.
- **Time:** Mission Control sends Net Time's IPv4 address in `time_server` for the node to ask over SNTP. No time is sent over MQTT. The node reports the result in `RdnStatus`: `time_synced`, `time_sync_age_s` and `utc_ms`. Needs firmware newer than pdn `01baddf`.
- **Broadcast Groups:** a group can hold RDNs and FDNs together. Broadcast Group Controller stores RDN membership and publishes it, retained, to `mc/rdn/cmd/device/{id}/membership`, as for every other kind. RDN firmware does not act on it yet.
- **Removal:** removing an offline RDN from the fabric clears its status, report, settings and membership topics.

**Open: command topics differ.** Mission Control publishes on `mc/rdn/cmd/device/{id}/…`, as for every other kind. As of pdn `01baddf` the firmware subscribes to the flat `mc/rdn/cmd/{id}/#` and ignores retained commands, so neither a per-node command nor the retained `membership` reaches it. To follow its group it must subscribe to `mc/rdn/cmd/device/{id}/#`, accept the retained `membership` message, and then subscribe to `mc/rdn/cmd/broadcast/{group}/#`.

## Linking Data Nodes (LDNs)

An LDN is a registration station. It runs the RDN firmware in the same tree, but uses its own `ldn` topic namespace. Data Node Nexus tracks it beside `rdn`.

| What | Topic | Retained | Payload |
| --- | --- | --- | --- |
| Presence | `mc/ldn/status/{id}` | yes | plain `online`; Last Will `offline` |
| Status report | `mc/ldn/status/{id}/pb` | yes | `RdnStatus` protobuf, as for RDNs |
| Settings | `mc/ldn/desired/device/{id}/config` | yes | `RdnConfig` protobuf, published by Data Node Nexus |

- **Node IDs are written to the device** when it is flashed. RDNs and LDNs share one set of IDs because they share one tree. The Data Node Nexus overview warns when an ID appears as both.
- **Settings:** the rules are the RDN's. Mission Control never freezes an LDN, so `frozen` is not sent. Without an `event_id` the station refuses to write a band.
- **Commands** are on `mc/ldn/cmd/device/{id}/#` and `mc/ldn/cmd/all/#`. A command to `mc/rdn/cmd/all` does not reach an LDN.
- **Broadcast Groups and removal** work as for RDNs. LDN firmware does not act on groups yet.

Registration owns what a station scans and writes. Presence stays with Data Node Nexus: Registration follows its fabric tracker and does not subscribe to `mc/ldn/status` itself. All are QoS 1, plain protobuf with no `MC\x01` prefix. Schema copy: [`rdn_registration.proto`](../Apps/Registration/docs/rdn_registration.proto).

| What | Topic | Direction | Payload |
| --- | --- | --- | --- |
| Band on the reader, PDN on the cable | `mc/ldn/registration/{id}/scan` | station → MC | `BandScan`, on every change and after a reconnect |
| Write a player code | `mc/ldn/cmd/device/{id}/registration` | MC → station | `RegistrationApply`, **never retained** |
| How a write went | `mc/ldn/registration/{id}/result` | station → MC | `RegistrationResult` |

- `scan_id` names one placement of a band. The station writes nothing for any other placement. A scan repeated with the same `scan_id` means the PDN changed, not the band.
- With `write_pdn` the station writes the band, then the PDN, and sends one result after both. That takes up to about 4 seconds. The message must then carry `player`, the server's protobuf body for that code, byte for byte (at most 1024 bytes). Without it the station answers `bad_request` and writes nothing. `pdn_removed` and `pdn_write_failed` mean the band, if there was one, was written.
- With `write_pdn` and no band on the reader, the station writes only the PDN (pdn `dff23f96` or later).
- **Asked of the firmware:** publish `scan` retained, so Home Assistant sees a band that is already there after it restarts. Mission Control accepts it either way and clears the topic when the station is removed.
- Desk sessions exist only in Mission Control. Stations are not told about them.

## AlleycatTV devices

AlleycatTV Pis use the `tv` topic namespace.


| Who it is for | Topic | How it is assigned |
| --- | --- | --- |
| This device | `mc/tv/cmd/device/{PI_ID}/#` | Built from the Pi's own ID |
| Every Pi | `mc/tv/cmd/all/#` | The same constant on every Pi |
| This Broadcast Group | `mc/tv/cmd/broadcast/{id}/#` | Assigned by Broadcast Group Controller after the Pi is placed, not flashed in |
| Broadcast Group playback | `mc/tv/desired/broadcast/{id}/playback` | Shared desired state for that Broadcast Group |


**Desired vs cmd (D4):** Retained `mc/tv/desired/broadcast/{id}/playback` is the authority for play/stop/volume after reconnect or membership change. `cmd/.../play|stop|volume` remain optional nudges for already-online Pis (HA still publishes both). Interrupt, reload, and cache are cmd-only nudges and do not write desired. On connect / membership resubscribe, the Pi prefers retained desired for a short window and drops duplicate play/stop/volume cmds. Volume updates merge into the retained desired body and must not force `state=playing` on a stopped group.

Command action segments under those wildcards (Phase 6 AlleycatTV):

| Action | Topic suffix | Payload |
| --- | --- | --- |
| Play | `…/play` | JSON `{}` |
| Stop | `…/stop` | JSON `{}` |
| Interrupt | `…/interrupt` | JSON `{"file_url": "…"}` |
| Reload | `…/reload` | JSON `{}` |
| Volume | `…/volume` | JSON `{"volume": 0-100}` |
| Cache | `…/cache_delete` etc. | JSON |

Presence: plain `online` / `offline` (or empty LWT) on `mc/tv/status/{PI_ID}` (**retain=True**). Optional playback telemetry on `mc/tv/status/{PI_ID}/json` (includes `broadcast_group_id` for membership ack). To reuse or drop a Pi ID that no longer publishes, remove it from the fabric while offline (clears the retained status + membership topics).
