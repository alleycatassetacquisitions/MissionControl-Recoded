# Shared HA Helpers

Infrastructure library for Mission Control integrations. Not an operator-facing app — no sidebar, no config flow, no UI.

**Code:** `shared_libraries`  
**Path:** `Libraries/Shared_HA_Helpers/HA_Component/`  
**HA shape:** `custom_component`, `config_flow: false`, no sidebar

---

## What this ships

Modules other integrations import directly:

| Module | What it provides |
|---|---|
| `http.py` | `async_request` + `get_mcs_token` — bearer-auth HTTP via HA's managed session + Core Configurator URL/token |
| `proxy.py` | `async_proxy_lan` / `proxy_request_parts` — authenticated HA→LAN companion forward (GBN / AlleycatTV) |
| `mqtt.py` | `mc_topic`, `resolve_cmd_segments`, `async_subscribe` / `async_publish` / `async_subscribe_presence` |
| `fabric.py` | Presence tracking: `mc/{kind}/status/#` → device_registry + `online`/`offline`/`unknown` sensor; `async_forget_device` clears tracker + retained status; `async_listen_presence` lets other apps follow a kind's presence |
| `active_event.py` | The one active-event lookup. `async_resolve_active_event_id` asks MCS (`GET /events/active`) and falls back to Game Master's stored id; `async_fetch_active_event` returns MCS's whole answer. From Game Master's `hass.data` alone: `active_event_id`, `active_event_hex` (32 hex, for `RdnConfig`) and `active_band_tag` (12 hex, as a band holds it). Also the Game Master key and event names, which Game Master itself imports |
| `mc_codec.py` | MQTT payload encode/decode — `.proto` field numbers SoR; default wire UTF-8 JSON; dual-read `MC\x01` + proto3 |
| `protobuf.py` | `async_request_pb` + `PbResponse`: plain protobuf over HTTP (bare proto3 bodies, `application/protobuf` both ways) through the same session as `async_request` |
| `mcs_pb2.py` | Generated MCS contract (`alleycat.mcs.v1`, source `Apps/Master_Control_Server/docs/mcs.proto`). Do not edit; regenerate with MCS `scripts/gen_proto.py` |
| `www/shared_libraries/mc-panel.js` | Lit + TypeScript McPanel kit (`window.McPanel`) — build from `panel_kit/` |

**Codec sync:** `HA_Component/custom_components/shared_libraries/mc_codec.py` and the Pi mirror `Apps/AlleycatTV/Client_Component/alleycattv_player/mc_codec.py` must stay **byte-identical**. Change one → copy to the other in the same PR.

Declared deps (`core_configurator`, `shared_libraries`) are hard-imported — missing packages fail import/setup loudly.

---

## Using this in an integration

### 1. Declare the dependency

In your integration's `manifest.json`:

```json
{
  "dependencies": ["http", "mqtt", "core_configurator", "shared_libraries"]
}
```

### 2. HTTP requests

```python
from custom_components.shared_libraries.http import async_request, get_mcs_token

# GET with no auth — returns None if no URL is configured (fail-closed)
response = await async_request(hass, "gbn", "GET", "/api/posters")
if response is None:
    return  # no URL set, fail cleanly — never fall back to a hardcoded IP

data = await response.json()

# POST with MCS Bearer from Core Configurator (single reader — do not copy get_extra)
token = get_mcs_token(hass)
response = await async_request(
    hass, "master_control_server", "POST", "/players",
    token=token,
    json={"name": "Player One"},
)
```

`async_request` signature:

```python
async def async_request(
    hass,
    service_key: str,       # Core Configurator key, e.g. "gbn", "master_control_server"
    method: str,            # "GET", "POST", "PUT", "DELETE", …
    path: str,              # starts with "/", e.g. "/api/posters"
    *,
    token: str | None = None,       # adds Authorization: Bearer {token}
    headers: dict | None = None,    # merged after bearer header
    json: Any | None = None,        # JSON body
    timeout: ClientTimeout = ...,   # default 10 s total
) -> ClientResponse | None
```

**Fail-closed contract:** returns `None` when Core Configurator has no URL stored for `service_key`. Never falls back to a hardcoded IP. Never opens a bare `aiohttp.ClientSession`.

### 2b. Protobuf over HTTP

Mission Control HTTP calls are moving to plain protobuf (the firmware ↔ Central convention): bare proto3 bytes, `Content-Type` / `Accept: application/protobuf`, HTTP status for success or failure, plain-text error detail. MCS answers protobuf on its event and player endpoints (see [`Apps/Master_Control_Server/docs/README.md`](../../Apps/Master_Control_Server/docs/README.md)).

```python
from custom_components.shared_libraries import mcs_pb2 as pb
from custom_components.shared_libraries.http import get_mcs_token
from custom_components.shared_libraries.protobuf import async_request_pb

resp = await async_request_pb(
    hass, "master_control_server", "GET", "/events/active", token=get_mcs_token(hass),
)
if resp.status == 0:
    ...  # no URL configured or transport failure (fail-closed, like async_request)
elif not resp.ok:
    raise HomeAssistantError(resp.error_detail())  # plain text; FastAPI JSON detail unwrapped
else:
    state = resp.decode(pb.ActiveEventState)       # ValueError on a non-protobuf or bad body

# Requests send a message; the helper sets Content-Type and serializes it.
await async_request_pb(hass, "master_control_server", "POST", "/events",
                       token=get_mcs_token(hass), message=pb.EventCreate(name="Neo"))
```

Convert to the panel's websocket shape with `google.protobuf.json_format.MessageToDict(msg, preserving_proto_field_name=True)`. The manifest declares `protobuf>=6.31.1`. Generated code is 6.31.1 gencode (`grpcio-tools==1.75.1`), so it loads under HA's pinned protobuf (6.32.0 on HA 2026.7.2).

### 3. MQTT

```python
from custom_components.shared_libraries.mqtt import (
    mc_topic,
    resolve_cmd_segments,
    async_subscribe,
    async_publish,
    async_subscribe_presence,
)

segments = resolve_cmd_segments(device_id=device_id)
# → ["cmd", "device", "<id>"]
topic = mc_topic("dnn", *segments, "page")
# → "mc/dnn/cmd/device/<id>/page"

mc_topic("tv", "cmd", "all")
# → "mc/tv/cmd/all"

mc_topic("dnn", "cmd", "broadcast", group_id)
# → "mc/dnn/cmd/broadcast/<group_id>"

unsub = await async_subscribe(hass, "dnn", *segments, "#", callback=handle_msg)
await async_publish(hass, "tv", "cmd", "all", "stop", payload=json.dumps(cmd))
unsub = await async_subscribe_presence(hass, "dnn", device_id, callback=on_presence)
```

**Rules:**
- Build command paths with `resolve_cmd_segments` + `mc_topic`. Never hard-code topic strings.
- Device scope is always `cmd/device/{id}` (TV and DNN). Use `"broadcast"` for groups — never `"zone"`.
- Never open a private MQTT client inside an integration. These wrappers delegate to HA's `mqtt` component.

### 4. Fabric presence

```python
from custom_components.shared_libraries.fabric import (
    async_start_presence_tracking,
    async_stop_presence_tracking,
    get_presence_tracker,
)

tracker = await async_start_presence_tracking(
    hass,
    "dnn",
    config_entry_id=entry.entry_id,
    domain="data_node_nexus",
    name_prefix="FDN",
)
# Status on mc/dnn/status/{device_id} → HA device + sensor.*_presence
devices = tracker.list_devices()
```

On unload call `async_stop_presence_tracking(hass, "dnn")`.

Pass `telemetry_parser=` to also read reports on `mc/{kind}/status/{device_id}/pb` (RDNs and LDNs do). `list_devices()` then includes `telemetry` and `last_report_at`; `telemetry_attributes=` picks the slow-changing fields to show on the entity. `on_presence=` is called with `(device_id, presence)` on every status message, and with `None` when the device is forgotten.

Only one app tracks a kind. Another app that needs the same presence follows it instead of subscribing to the status topic again:

```python
from custom_components.shared_libraries.fabric import async_listen_presence

unsub = async_listen_presence(hass, "ldn", on_presence)  # same arguments as on_presence=
online = get_presence_tracker(hass, "ldn").devices        # current state, if tracked
```

The listener keeps working when the tracking app reloads. When tracking stops, it is told `unknown` for every device. A listener that raises is logged and does not stop the others.

### 5. Panel kit (frontend)

Load `mc-panel.js` via `extra_module_url` before your feature panel:

```yaml
panel_custom:
  - name: my-app-panel
    module_url: /local/my_app/my-panel.js
    config:
      extra_module_url:
        - /local/shared_libraries/mc-panel.js
```

`window.McPanel` is then available to your panel:

```js
class MyPanel extends window.McPanel.Base {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
  }

  // hass setter is inherited — triggers _render() + _boot() on first call
  set hass(hass) { super.hass = hass; }
  get hass()      { return super.hass; }

  _render() {
    this.shadowRoot.innerHTML = `
      <style>${window.McPanel.Base.sharedStyles()}</style>
      <div class="wrap">
        <header class="page-header">
          <h1>My App</h1>
          <div class="header-actions">
            <span id="feedback" class="feedback"></span>
          </div>
        </header>
        <div id="cards"></div>
      </div>`;
  }

  async _boot() {
    // this._feedback("Saved", "ok")  — auto-clears after 3 s
    // this._feedback("Error", "err") — stays until cleared
  }
}
customElements.define("my-app-panel", MyPanel);
```

Inherited utilities:
- `this._esc(str)` — HTML-escape a value for safe `innerHTML`
- `this._feedback(msg, kind)` — `"ok"` / `"err"` / `"warn"` in `#feedback`
- `this._clearFeedback()` — immediately clear the feedback element
- `window.McPanel.Base.sharedStyles()` — full CSS string for shadow DOM

Copy the `www/` file into your HA config directory:

```
www/shared_libraries/   ← Libraries/Shared_HA_Helpers/HA_Component/www/shared_libraries/
```

---

## File structure

```
Libraries/Shared_HA_Helpers/HA_Component/
├── pyproject.toml
├── custom_components/shared_libraries/
│   ├── manifest.json      domain shared_libraries, deps: http, mqtt, core_configurator; requirements: protobuf
│   ├── __init__.py        async_setup only — no config flow
│   ├── const.py           DOMAIN, MC_TOPIC_ROOT = "mc"
│   ├── http.py            async_request
│   ├── protobuf.py        async_request_pb, PbResponse (plain protobuf over HTTP)
│   ├── mcs_pb2.py(i)      generated from Apps/Master_Control_Server/docs/mcs.proto
│   ├── mqtt.py            mc_topic, async_subscribe, async_publish, async_subscribe_presence
│   ├── fabric.py          status/# → device_registry + presence sensors, async_listen_presence
│   └── active_event.py    the active event: MCS then Game Master, and as RdnConfig and bands carry it
├── www/shared_libraries/
│   └── mc-panel.js        Lit McPanelBase + CSS tokens (built from panel_kit/)
├── panel_kit/             TypeScript sources — `npm run build` writes www/ outputs
└── tests/
    ├── conftest.py
    ├── test_http.py        fail-closed, URL assembly, bearer auth, errors
    ├── test_protobuf.py    protobuf headers, decode / error detail, fail-closed
    ├── test_mqtt.py        mc_topic pure unit + subscribe/publish/presence
    ├── test_fabric.py      presence parse + device/entity creation + listeners
    └── test_active_event.py  MCS-then-Game-Master lookup, hex and band tag
```

Panel kit build:

```powershell
cd Libraries/Shared_HA_Helpers/panel_kit
npm install
npm run build
```

See `panel_kit/README.md`.
---

## Syntax

Stable identity strings for Ctrl+F rename / debug. Prefer changing the named
constant, then searching for leftover literals.

This README is the **fabric SoT** for `mc/{kind}/…` topic patterns. Apps that use the
fabric link here rather than duplicating the schema.

When you rename an identity string, update this section and `const.py` in the same PR.

### Rename blast radius

| Change this | Also touches |
|---|---|
| Domain `shared_libraries` | HA `custom_components/` folder, `manifest.json`, every integration `manifest.json` `dependencies` list |
| `MC_TOPIC_ROOT` (`mc`) | Every `mc_topic()` call site — changes all MQTT topics venue-wide |
| Fabric kind `tv` | AlleycatTV `MQTT_KIND`, BGC `KIND_TV`, Pi firmware, all `mc/tv/…` topics |
| Fabric kind `dnn` | DNN `MQTT_KIND`, BGC `KIND_DNN`, FDN firmware, all `mc/dnn/…` topics |
| Presence payload strings (`online`/`offline`/`unknown`) | `fabric.py` `PRESENCE_*` constants; FDN / Pi LWT payloads must match |

### Identity checklist

| Kind | Exact string | Constant / source |
|---|---|---|
| HA domain | `shared_libraries` | `DOMAIN` in `const.py` |
| MQTT topic root | `mc` | `MC_TOPIC_ROOT` in `const.py` |
| TV fabric kind | `tv` | used in `mc_topic("tv", …)`; named in AlleycatTV `MQTT_KIND` |
| DNN fabric kind | `dnn` | used in `mc_topic("dnn", …)`; named in DNN `MQTT_KIND` |
| Topic: device command | `mc/{kind}/cmd/device/{device_id}` | `resolve_cmd_segments(device_id=…)` → `mc_topic(kind, *segments, action)` |
| Topic: all / broadcast | `mc/{kind}/cmd/all/…`, `mc/{kind}/cmd/broadcast/{id}/…` | same helper — always `broadcast`, never `zone` |
| Topic: presence / LWT | `mc/{kind}/status/{device_id}` | `mc_topic(kind, "status", device_id)` |
| RDN fabric kind | `rdn` | named in DNN `MQTT_KIND_RDN`, BGC `KIND_RDN` |
| LDN fabric kind | `ldn` | named in DNN `MQTT_KIND_LDN`, BGC `KIND_LDN` |
| Topic: status report | `mc/{kind}/status/{device_id}/pb` | `TELEMETRY_SEGMENT` in `fabric.py` |
| Topic: desired state | `mc/{kind}/desired/…` | `mc_topic(kind, "desired", …)` |
| Presence: online | `online` | `PRESENCE_ONLINE` in `fabric.py` |
| Presence: offline | `offline` | `PRESENCE_OFFLINE` in `fabric.py` |
| Presence: unknown | `unknown` | `PRESENCE_UNKNOWN` in `fabric.py` |
| Kind names | `tv` vs `dnn` | different kind segments; **same** `cmd/device/{id}` address grammar |

---

## Running tests

```powershell
cd Libraries/Shared_HA_Helpers/HA_Component
pytest
```

Or with coverage:

```powershell
pytest --cov=custom_components/shared_libraries --cov-report=term-missing
```

Requires `requirements_test.txt` installed at repo root. CI runs both this suite and the Core Configurator suite on every push.

**Coverage:** run with `--cov` as above. `core_configurator` is hard-imported (declared dependency); Shared Helpers tests add its HA_Component path in `tests/conftest.py`.
