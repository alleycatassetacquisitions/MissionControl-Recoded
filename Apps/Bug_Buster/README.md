# Bug Buster

Mission Control ops panel: Proxmox guest console (termproxy), MQTT spy,
companion `/health` checks, and Central device crash logs (via MCS).
**Monitoring sensors and power buttons belong to HA Core
[Proxmox VE](https://www.home-assistant.io/integrations/proxmoxve)** — not this
integration.

**Code:** `bug_buster`  
**Path:** `Apps/Bug_Buster/`  
**HA shape:** config entry + sidebar panel (no Proxmox companion process)

## What it owns

| Feature | Notes |
|---|---|
| Guest list (console picker) | Thin Proxmox API poll — vmid / node / kind / status |
| Termproxy console | xterm.js via HA websocket; select a guest in the sidebar; the session stays open while you view other pages |
| MQTT spy | Debug-only subscribe (default `mc/#`); topic filter presets; decodes protobuf (below) |
| Companion health | `GET /health` on MCS, AlleycatTV, GBN via `shared_libraries.http` |
| Device logs | WS `bug_buster/device_logs` → MCS `GET /device-logs` (Central crash logs; read-only) |

## Protobuf decoding

Fabric protobuf mostly has no type marker, so `mqtt_decode.py` picks the message from the topic: RDN and LDN status and settings, LDN registration messages, and FDN / AlleycatTV commands sent with the `MC\x01` prefix. Schemas come from `shared_libraries/mc_codec.py`. For a new protobuf topic, add the schema there and the topic to `mqtt_decode.py`.

- Fields missing from the payload show as zero, as proto3 defines.
- Fields that are not in our schema are listed with their numbers. That usually means the firmware is newer than our copy of its `.proto`.
- A payload that does not decode shows the error and its hex.
- The `player` bytes in `RegistrationApply` are the server's own message and are not decoded.
- Match and crash records are raw radio frames, not protobuf, and show as hex.

Each message is one line with its main values. Open it to see every field; objects and lists inside it open separately. Open messages are the last to drop out of the list, and the list follows new messages only while it is scrolled to the bottom.

RDN and LDN status reports arrive every 5 s per node. They have their own buffer, and **Hide status reports** hides them. Messages reach the panel over an admin-only websocket subscription, not the event bus, so the recorder does not store them.

## Credentials

Proxmox URL, node, `token_id`, and `token_secret` live in **Core Configurator**
only. Saving those credentials one-shots HA Core Proxmox VE for monitoring
(manual Add Integration only if bootstrap skips). Device logs use the **MCS
Bearer** (`master_control_server` → API token) — same token Registration uses.
Bug Buster never talks to Central directly and does not POST logs (devices do
that themselves).

## Deploy

```
custom_components/bug_buster/  ← HA_Component/custom_components/bug_buster/
www/bug_buster/                ← HA_Component/www/bug_buster/
```

See [`Docs/Bug Buster Config Steps.md`](../../Docs/Bug%20Buster%20Config%20Steps.md).

---

## Syntax

Stable identity strings for Ctrl+F rename / debug. Prefer changing the named
constant, then searching for leftover literals.

When you rename an identity string, update this section and `const.py` in the same PR.

### Rename blast radius

| Change this | Also touches |
|---|---|
| Domain `bug_buster` | HA `custom_components/` folder, `manifest.json`, entity_id prefix, `www/bug_buster/` |
| CC key `master_control_server` | Bug Buster `KEY_MCS`, Registration `KEY_MCS`, Game Master `KEY_MCS`, DNN `KEY_MCS`, install scripts, secrets |
| MQTT spy default topic `mc/#` | Only `DEFAULT_MQTT_TOPIC` in `const.py` — operator can override at config time; panel filter presets are display-only |

### Identity checklist

| Kind | Exact string | Constant / source |
|---|---|---|
| HA domain | `bug_buster` | `DOMAIN` in `const.py` |
| CC key (MCS) | `master_control_server` | `KEY_MCS` in `const.py` |
| MQTT spy default | `mc/#` | `DEFAULT_MQTT_TOPIC` in `const.py` |
| MQTT buffer size | 200 messages, plus 100 status reports | `MQTT_BUFFER_SIZE`, `MQTT_REPORT_BUFFER_SIZE` in `const.py`; also `_trimMqtt` in `bug-buster-panel.ts` |
| WS (live MQTT) | `bug_buster/mqtt_subscribe` | `WS_MQTT_SUBSCRIBE` in `const.py` |
| WS (device logs) | `bug_buster/device_logs` | `WS_DEVICE_LOGS` in `const.py` |
| Health probe keys | `master_control_server`, `alleycattv`, `gbn`, `net_time` | `HEALTH_KEYS` tuple in `const.py` |
| Panel url_path | `bug-buster` | bare literal in `HomeAssist/configuration.yaml` |
| Poll interval | 30 s | `POLL_INTERVAL` in `const.py` |
