# Home Assistant Config Steps

Required configuration for Home Assistant integration.

For a **full venue one-liner** (HAOS + companions + secrets + update agent), see [`Docs/Venue Install.md`](Venue%20Install.md). This document remains the detailed manual / phase checklist.

This assumes you are using **Proxmox** (host install + free updates: [`Proxmox Config Steps.md`](Proxmox%20Config%20Steps.md)). Install **Home Assistant OS** as a virtual machine from the official KVM/Proxmox disk image. Do not install Home Assistant Container for Mission Control.

The installer script does the work shown in [Installing Home Assistant on Proxmox](https://youtu.be/CXBqeis7fgc) and uses the current image from [Home Assistant — Alternative installation](https://www.home-assistant.io/installation/alternative). The tables below are the Mission Control target (not the video’s minimums). The script applies them and picks the next free VM ID.

## Install

Run this on the **Proxmox node shell** (Datacenter → the host → **Shell**). Do not open a guest console.

1. Copy `ProxmoxInstallFiles/install-haos-proxmox.sh` onto the Proxmox host as `/root/install-haos-proxmox.sh` (USB, SCP, or paste into `nano`).
2. In the node Shell:

```bash
bash /root/install-haos-proxmox.sh
```

1. Wait for `Done. VM … is ready.` First boot takes a few minutes.
2. On any computer on the same LAN, open [http://homeassistant.local](http://homeassistant.local) or [http://homeassistant.local:8123](http://homeassistant.local:8123).

If those do not resolve, open the VM console in Proxmox and use the IP it prints, or try [http://homeassistant:8123](http://homeassistant:8123). Continue with [onboarding](https://www.home-assistant.io/getting-started/onboarding/).

The script names the VM `Home-Assistant`, uses 4 cores, 8 GB RAM, 32 GB on `local-lvm`, and bridge `vmbr0`.

## Virtual machine resources


| Setting     | Value   |
| ----------- | ------- |
| CPU         | 4 cores |
| RAM         | 8 GB    |
| Swap memory | 4 GB    |
| Disk size   | 32 GB   |


Home Assistant’s published minimum is 2 vCPUs and 2 GB RAM. Mission Control uses the table above. Swap is managed inside Home Assistant OS after first boot; Proxmox does not set it.

## Proxmox hardware


| Device                | Value                                         |
| --------------------- | --------------------------------------------- |
| Memory                | 8.00 GiB                                      |
| Processors            | 4 (1 socket, 4 cores) `[x86-64-v2-AES]`       |
| BIOS                  | OVMF (UEFI)                                   |
| EFI                   | `efitype=4m`, Pre-Enroll keys **off**         |
| Display               | Default                                       |
| Machine               | q35                                           |
| SCSI Controller       | VirtIO SCSI single                            |
| CD/DVD Drive (ide2)   | none, media=cdrom                             |
| Hard Disk (scsi0)     | `local-lvm`, discard=on, iothread=1, size=32G |
| Network Device (net0) | virtio, bridge=`vmbr0`, firewall=1            |
| EFI Disk              | `local-lvm`, efitype=4m, size=4M              |


The MAC address and disk IDs (`vm-*-disk-*`) are generated per VM. Do not copy them from another machine.

## Proxmox VM options

Name the VM `Home-Assistant`.


| Option                      | Value                         |
| --------------------------- | ----------------------------- |
| Start at boot               | Yes                           |
| Start/Shutdown order        | order=any                     |
| OS Type                     | Linux 7.x - 2.6 Kernel        |
| Boot Order                  | scsi0                         |
| Use tablet for pointer      | Yes                           |
| Hotplug                     | Disk, Network, USB            |
| ACPI support                | Yes                           |
| KVM hardware virtualization | Yes                           |
| Freeze CPU at startup       | No                            |
| Use local time for RTC      | Default (Enabled for Windows) |
| RTC start date              | now                           |
| QEMU Guest Agent            | Default (Disabled)            |
| Protection                  | No                            |
| Spice Enhancements          | none                          |
| VM State storage            | Automatic                     |
| AMD SEV                     | Default (Disabled)            |
| Intel TDX                   | Default (Disabled)            |


SMBIOS type1 UUID is generated per VM. Do not copy it from another machine.

## Enabling SSH for file transfers

SSH is how you copy Mission Control files onto the HA instance. Do this once after onboarding before deploying any integration.

### 1 — Enable Advanced Mode

SSH is hidden until Advanced Mode is on.

1. Click your username in the bottom-left of the HA sidebar.
2. Toggle **Advanced Mode** on.



### 2 — Install Terminal & SSH

1. **Settings → Apps → Install app**
2. Search for **Terminal & SSH** and install it.



### 3 — Generate an SSH key on your dev machine (Windows)

Run in PowerShell. Skip if you already have `~/.ssh/id_ed25519.pub`.

```powershell
ssh-keygen -t ed25519 -C "mission-control"
```

Press Enter three times to accept defaults (no passphrase). Then copy the public key to your clipboard:

```powershell
cat ~/.ssh/id_ed25519.pub | clip
```



### 4 — Configure the add-on

In the **Terminal & SSH** add-on:

1. Go to the **Options** tab.
2. Paste the clipboard contents into the **Authorized Keys** field and press Enter to create the chip. Confirm the full `ssh-ed25519 AAAA…` key is visible in the chip — not just a fingerprint.
3. Leave **Password** blank.
4. Click **Save** on the Options section.
5. Scroll to the **Network** section. Set the SSH port field to `22`. Click **Save**.
6. Go to the **Info** tab and click **Start** (or **Restart** if it was already running).

> The Options save and the Network save are two separate buttons. Both must be saved before restarting.



### 5 — Connect

The SSH username is always `root` regardless of your HA account name. Use the VM's LAN IP (visible in Proxmox or your router):

```powershell
ssh root@<HA-IP>
```

Accept the host fingerprint on first connect. You should land at a shell prompt inside the HA container.

---

## Deploy Mission Control files onto HA

SSH must already work (section above). Copy **into** `/config/` — never overwrite the whole `/config` tree with the repo `HomeAssist\` folder.

### What lands where

See [`File Structure.md` — On Home Assistant](File%20Structure.md#on-home-assistant) for the full map. Short version:

| From repo | To HA |
| --- | --- |
| `…\custom_components\<domain>\` | `/config/custom_components/<domain>/` |
| `…\www\<name>\` | `/config/www/<name>/` |
| Merge `HomeAssist/configuration.yaml` sections | `/config/configuration.yaml` |
| Secrets from `secrets.yaml.example` | `/config/secrets.yaml` |

### Phase 4 — Core Configurator + Shared Helpers + Registration + Game Master

From PowerShell on your PC (`<HA-IP>` = LAN address of the HA VM):

```powershell
scp -r "z:\CodingProjects\Alleycat\MissionControl\Libraries\Shared_HA_Helpers\HA_Component\custom_components\shared_libraries" root@<HA-IP>:/config/custom_components/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Libraries\Shared_HA_Helpers\HA_Component\www\shared_libraries" root@<HA-IP>:/config/www/

scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Core_Configurator\HA_Component\custom_components\core_configurator" root@<HA-IP>:/config/custom_components/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Core_Configurator\HA_Component\www\core_configurator" root@<HA-IP>:/config/www/

scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Registration\HA_Component\custom_components\registration" root@<HA-IP>:/config/custom_components/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Registration\HA_Component\www\registration" root@<HA-IP>:/config/www/

scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Game_Master\HA_Component\custom_components\game_master" root@<HA-IP>:/config/custom_components/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Game_Master\HA_Component\www\game_master" root@<HA-IP>:/config/www/
```

Then merge [`HomeAssist/configuration.yaml`](../HomeAssist/configuration.yaml) into `/config/configuration.yaml` (keep `default_config`, themes, automations includes; add `frontend.extra_module_url`, `core_configurator` seed, `registration` / `game_master` seeds, and their `panel_custom` entries). **One** `frontend:` block only — extend an existing `extra_module_url` list; do not paste a second `frontend:` / `themes:` / `extra_module_url:` underneath. Fill `/config/secrets.yaml` from [`secrets.yaml.example`](../HomeAssist/secrets.yaml.example) with MCS URL/token and Central URLs.

Restart and hard-refresh the browser:

```bash
ha core restart
```

### After restart

1. Core Configurator entry: delete + re-add (or first import) so YAML/secrets re-seed MCS URL + token.
2. Settings → Devices & Services → Add **Registration** and **Game Master** (install-only — no token field).
3. Confirm sidebar panels: Core Configurator, Registration, Game Master.
4. Registration **Sync Now** should load the roster (PDN / mode via MCS). Use **Game Master** to create an event and set it active before registering players (Central requires an active event; Registration is read-only for the active event).

MCS itself is deployed on Proxmox, not HA — see [`Master Control Server Config Steps.md`](Master%20Control%20Server%20Config%20Steps.md).

### Phase 5 — Mosquitto + Shared Helpers (fabric) + Data Node Nexus

MQTT for Mission Control uses the **official Mosquitto broker add-on** on Home Assistant OS (not a custom broker, not a Proxmox Mosquitto LXC). DNN and the fabric talk only through HA’s `mqtt` integration.

#### 5a. Install Mosquitto and connect the MQTT integration

1. **Settings → Add-ons → Add-on store** → search **Mosquitto broker** → **Install**.
2. Open the add-on → **Configuration**:
   - Under `logins`, add a local user (username + password), then **Save**.  
     Venue default used by AlleycatTV Pi flashes:

     ```yaml
     logins:
       - username: alleycatTV
         password: alleycat
     ```

     If you skip Save, Pis connect with blank/wrong creds and fail with MQTT **`rc=5` (Not authorized)** — they will not appear in AlleycatTV.
3. **Start** the add-on. Confirm it is running (Log tab shows Mosquitto started).
4. Enable **Start on boot** (and **Watchdog** if you want auto-restart).
5. **Settings → Devices & services → Add integration → MQTT**.
6. When asked how to connect, choose **Use the official Mosquitto Mqtt Broker app.**  
   HA should discover the add-on and finish the MQTT integration setup.  
   (If discovery fails: choose manual entry and use host `core-mosquitto`, port `1883`, and the user/password from step 2.)
7. Confirm **MQTT** appears under Devices & services and is not in an error state.

Official docs: [Mosquitto broker add-on](https://github.com/home-assistant/addons/tree/master/mosquitto) · [MQTT integration](https://www.home-assistant.io/integrations/mqtt/)

#### 5b. Deploy Shared Helpers + Data Node Nexus

Redeploy Shared HA Helpers (includes `fabric.py`), then DNN:

```powershell
scp -r "z:\CodingProjects\Alleycat\MissionControl\Libraries\Shared_HA_Helpers\HA_Component\custom_components\shared_libraries" root@<HA-IP>:/config/custom_components/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Libraries\Shared_HA_Helpers\HA_Component\www\shared_libraries" root@<HA-IP>:/config/www/

scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Data_Node_Nexus\HA_Component\custom_components\data_node_nexus" root@<HA-IP>:/config/custom_components/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Data_Node_Nexus\HA_Component\www\data_node_nexus" root@<HA-IP>:/config/www/
```

Merge the Data Node Nexus `panel_custom` block from [`HomeAssist/configuration.yaml`](../HomeAssist/configuration.yaml). Restart:

```bash
ha core restart
```

**Migrating from Digital Node Nexus:** remove the old integration, delete `/config/custom_components/digital_node_nexus/` and `/config/www/digital_node_nexus/`, then deploy `data_node_nexus` as above and merge yaml (`data_node_nexus: {}`, panel path `data-node-nexus`). MQTT `mc/dnn/…` is unchanged.

1. Settings → Devices & services → Add **Data Node Nexus** (install-only). If setup says MQTT is not ready, finish **5a** first; DNN will retry.
2. Confirm sidebar: Data Node Nexus.
3. Hard-refresh the browser. **Refresh** on the DNN panel should load the MCS roster (no “Unknown command”).
4. FDNs that publish `mc/dnn/status/{id}` (to the Mosquitto broker) appear as devices with presence sensors.
   RDNs that publish `mc/rdn/status/{id}` appear the same way (`RDN {id}`), with their status under **RDNs** in the Data Node Nexus sidebar. LDNs do the same from `mc/ldn/status/{id}`, under **LDNs**.
5. Page composer can target FDN / all / broadcast id / MCS player / role|NeoCorp filter.

FDN / Pi firmware must use the **HA host LAN IP** (or a DNS name that resolves to it) and Mosquitto’s listener port (**1883** by default), with the same credentials as the add-on `logins` entry.

### Phase 6 — AlleycatTV on the fabric

TV Pis join the same MQTT fabric as FDNs. Home Assistant is the **only** command publisher. The content server stays on Proxmox and does **not** open an MQTT client.

**Full deployment walkthrough (Proxmox LXC → HA → Pi SD flash):**  
[`AlleycatTV Config Steps.md`](AlleycatTV%20Config%20Steps.md)

#### 6a. Content server (Proxmox)

On the Proxmox **node** shell:

```bash
ATV_SRC=/root/MissionControl/Apps/AlleycatTV/Server_Component \
  bash /root/install-alleycattv-proxmox.sh
```

(Copy `ProxmoxInstallFiles/install-alleycattv-proxmox.sh` to `/root/` first.) Confirm `curl http://<IP>/health` returns `"mqtt": false`, then set Core Configurator **alleycattv** to `http://<IP>`.

#### 6b. Deploy AlleycatTV HA integration

```powershell
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\AlleycatTV\HA_Component\custom_components\alleycattv" root@<HA-IP>:/config/custom_components/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\AlleycatTV\HA_Component\www\alleycattv" root@<HA-IP>:/config/www/
```

Merge from [`HomeAssist/configuration.yaml`](../HomeAssist/configuration.yaml): the `alleycattv: {}` block **and** the AlleycatTV `panel_custom` entries. Restart:

```bash
ha core restart
```

1. Settings → Devices & services → Add **AlleycatTV** (install-only). MQTT must already be ready (Phase 5a). Sidebar panels without this entry → “Unknown command” / “Proxy not registered”.
2. Sidebar: **AlleycatTV** and **AlleycatTV Content**.
3. Pis that publish `mc/tv/status/{pi_id}` appear as devices; playback commands use `alleycattv.play_broadcast_group` / `stop_broadcast_group`.
4. Content **+ Poster cycle** (after Phase 8 / Core Configurator `gbn`) adds `{gbn}/poster-cycle` as a webpage playlist item for **active-event** posters — see [`GBN Config Steps.md` § C](GBN%20Config%20Steps.md#c-poster-display-urls). Set the active Event in Game Master so GBN’s cache is seeded.

#### 6c. Flash TV Pi SD cards (prep PC)

Plug-and-play flash (Trixie Lite `.img.xz`, cloud-init, player bundle, MQTT presence):

```powershell
cd z:\CodingProjects\Alleycat\MissionControl\Apps\AlleycatTV\Client_Component\distro
py -3 flash.py --image .\2026-09-15-raspios-trixie-arm64-lite.img.xz
```

Venue flash prompts (must match Phase 5a Mosquitto `logins`):

| Field | Venue example |
| --- | --- |
| Content server | `http://<content-LXC-IP>` |
| MQTT broker | HA LAN IP (e.g. `192.168.1.11`) — no `http://` |
| MQTT user / pass | `alleycatTV` / `alleycat` |
| Pi OS user / pass | `alleycat` / `alleycat` |

Confirm inject lands on `bootfs` (e.g. `D:\`), not a Temp folder. First boot installs the player; AlleycatTV panel chips appear when `mc/tv/status/{pi_id}` is published (MQTT `rc=5` means bad/missing Mosquitto login).

Do **not** flash Broadcast Group membership — assign it in the **Broadcast Groups** panel after the Pi appears.

Full procedure + troubleshooting: [`AlleycatTV Config Steps.md` § D](AlleycatTV%20Config%20Steps.md#d-flash-tv-pi-sd-cards-prep-pc) · App README: [`Apps/AlleycatTV/README.md`](../Apps/AlleycatTV/README.md)

### Phase 7 — Broadcast Group Controller

One placement service for the venue. Physical = HA Area. Membership = Broadcast Group (not Labels — see app README). Also retires inactive fabric device ids so a name can be reused.

Redeploy Shared HA Helpers first when `fabric.py` changed (required for `remove_device`):

```powershell
scp -r "z:\CodingProjects\Alleycat\MissionControl\Libraries\Shared_HA_Helpers\HA_Component\custom_components\shared_libraries" root@<HA-IP>:/config/custom_components/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Broadcast_Group_Controller\HA_Component\custom_components\broadcast_group_controller" root@<HA-IP>:/config/custom_components/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Broadcast_Group_Controller\HA_Component\www\broadcast_group_controller" root@<HA-IP>:/config/www/
```

Merge from [`HomeAssist/configuration.yaml`](../HomeAssist/configuration.yaml): `broadcast_group_controller: {}` and the Broadcast Groups `panel_custom` entry. Redeploy AlleycatTV panels/www if you have not already (full Content + Player panels). **Always** copy both BGC `custom_components/` and `www/`, then `ha core restart` — a www-only refresh leaves `list_broadcast_groups` unregistered (`Unknown command` / empty dropdown).

1. Settings → Devices & services → Add **Broadcast Group Controller**.
2. In **AlleycatTV Content**, create the playlist bucket(s) you need (e.g. `lobby`) if they do not exist yet.
3. Sidebar **Broadcast Groups**: select a TV Pi or FDN → pick its Area and Broadcast Group → **Save**.
4. Pi receives `mc/tv/cmd/device/{id}/membership` and resubscribes to `cmd/broadcast/{id}/#`.
5. AlleycatTV Content owns playlist buckets for that id; Player panel owns play/stop/interrupt.
6. To drop an unused device id: power it off (or wait until presence is not online) → **Remove from fabric** (or service `broadcast_group_controller.remove_device`). That clears the HA device and retained MQTT status/membership so the name can be reused or retired.

App README: [`Apps/Broadcast_Group_Controller/README.md`](../Apps/Broadcast_Group_Controller/README.md)

### Phase 8 — Galactic Bounty Network consumes identity

Posters own media, flavor, and chrome templates. `player_id` is a foreign key to MCS. HA proxies the poster API; panels do not fetch LAN URLs.

**Proxmox:** [`GBN Config Steps.md`](GBN%20Config%20Steps.md) · [`install-gbn-proxmox.sh`](../ProxmoxInstallFiles/install-gbn-proxmox.sh)

```powershell
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Galactic_Bounty_Network\HA_Component\custom_components\gbn" root@<HA-IP>:/config/custom_components/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Galactic_Bounty_Network\HA_Component\www\gbn" root@<HA-IP>:/config/www/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Registration\HA_Component\www\registration" root@<HA-IP>:/config/www/
```

Merge from [`HomeAssist/configuration.yaml`](../HomeAssist/configuration.yaml): `gbn: {}` and the Galactic Bounty Network `panel_custom` entry. Ensure Core Configurator key `gbn` points at the poster server. Restart HA. Hard-refresh after `www/gbn/` updates.

1. Settings → Devices & services → Add **Galactic Bounty Network**.
2. Sidebar **Galactic Bounty Network**: roster pick → Generate → record/upload → create poster.
3. Hunter/Bounty auto-select built-in poster templates; other roles pick from the dropdown. **Poster templates** creates/edits/deletes customs (Create poster does not auto-save templates). Affiliation control is labeled **Allegiance/NeoCorp**.
4. Poster HTML overlays live MCS name/role/neocorp/faction on every read; chrome comes from the poster snapshot (or role built-in).
5. Registration **Poster** column shows thumb + open link via `/api/gbn/proxy`.
6. Smoke: `GET http://<gbn-ip>:8100/api/poster-templates` returns hunter + bounty (not 404).
7. Smoke: set active Event in Game Master; `GET http://<gbn-ip>:8100/api/events/active` shows that event; `GET http://<gbn-ip>:8100/poster-cycle` rotates its posters; AlleycatTV Content **+ Poster cycle** adds that URL to a broadcast group playlist.

App README: [`Apps/Galactic_Bounty_Network/README.md`](../Apps/Galactic_Bounty_Network/README.md)

### Phase 9 — Bug Buster + Core Proxmox VE

Monitoring = HA Core **Proxmox VE**. Bug Buster = console + MQTT spy + companion health + Central device crash logs (via MCS). Proxmox tokens, MCS Bearer, and Live RTSP live in Core Configurator.

**Walkthrough:** [`Bug Buster Config Steps.md`](Bug%20Buster%20Config%20Steps.md)

```powershell
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Bug_Buster\HA_Component\custom_components\bug_buster" root@<HA-IP>:/config/custom_components/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Bug_Buster\HA_Component\www\bug_buster" root@<HA-IP>:/config/www/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Core_Configurator\HA_Component\custom_components\core_configurator" root@<HA-IP>:/config/custom_components/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Core_Configurator\HA_Component\www\core_configurator" root@<HA-IP>:/config/www/
```

Merge from [`HomeAssist/configuration.yaml`](../HomeAssist/configuration.yaml): `bug_buster: {}`, Bug Buster `panel_custom`, and Core Configurator Proxmox token / RTSP secrets. Restart HA.

1. Set Proxmox URL + token (+ Live RTSP) in **Core Configurator** — this one-shots Core **Proxmox VE** for sensors/buttons when credentials are complete.
2. Add **Bug Buster** — confirm console, MQTT spy, companion health, and Device logs (needs MCS URL + Bearer).
3. AlleycatTV / AlleycatTV Content do not edit server IP or RTSP — use Core Configurator only.

App README: [`Apps/Bug_Buster/README.md`](../Apps/Bug_Buster/README.md)

### Phase 10 — Lit+TS panel kit, then Alleycat shell

Two ordered slices:

- **10a** — Lit + TypeScript McPanel kit (build + scp `www/`)
- **10b** — **HACS** install → **custom-sidebar** + **card-mod** → Alleycat theme → sidebar title **Mission Control**

Look-at decisions: [`Look At Decisions.md`](Look%20At%20Decisions.md)

#### 10a — Build and deploy Lit panels

On a workstation (Node 20+), build static `www/` bundles (HAOS does not run Node):

```powershell
cd z:\CodingProjects\Alleycat\MissionControl\Libraries\Shared_HA_Helpers\panel_kit
npm install
npm run build
```

Deploy rebuilt panel assets (and Shared Helpers www):

```powershell
scp -r "z:\CodingProjects\Alleycat\MissionControl\Libraries\Shared_HA_Helpers\HA_Component\www\shared_libraries" root@<HA-IP>:/config/www/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Core_Configurator\HA_Component\www\core_configurator" root@<HA-IP>:/config/www/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Registration\HA_Component\www\registration" root@<HA-IP>:/config/www/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Data_Node_Nexus\HA_Component\www\data_node_nexus" root@<HA-IP>:/config/www/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Broadcast_Group_Controller\HA_Component\www\broadcast_group_controller" root@<HA-IP>:/config/www/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\AlleycatTV\HA_Component\www\alleycattv" root@<HA-IP>:/config/www/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Galactic_Bounty_Network\HA_Component\www\gbn" root@<HA-IP>:/config/www/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\Bug_Buster\HA_Component\www\bug_buster" root@<HA-IP>:/config/www/
```

Hard-refresh the browser. Smoke every sidebar panel (Core Configurator through Bug Buster). Panel kit source: [`Libraries/Shared_HA_Helpers/panel_kit/README.md`](../Libraries/Shared_HA_Helpers/panel_kit/README.md).

#### 10b — Install HACS (HAOS)

Mission Control runs **Home Assistant OS**. Install HACS via the official add-on path ([HACS download docs](https://www.hacs.xyz/docs/use/download/download/)). Skip if HACS is already installed and authorized.

1. **Settings → Add-ons → Add-on store** (⋮) → **Repositories**.
2. Add `https://github.com/hacs/addons` → Close.
3. Install **Get HACS** → **Start**.
4. Open the add-on **Log** and follow the instructions printed there (it downloads HACS into `/config/custom_components/hacs`).
5. **Restart Home Assistant**.
6. **Settings → Devices & services → Add integration** → **HACS**.
7. Accept the terms → authorize with GitHub when prompted (device-code flow).
8. Confirm **HACS** appears in the sidebar.

#### 10b — Install custom-sidebar and card-mod

1. Open **HACS** in the sidebar → **Frontend**.
2. Search **custom-sidebar** → **Download** (needed to rename the sidebar to Mission Control).
3. Search **card-mod** (Thomas Lovén) → **Download** (needed for Alleycat theme header / card extras; scanlines come from `alleycat-scanlines.js`).
4. Restart Home Assistant after both downloads (or at least hard-refresh after the config merge below).

#### 10b — Deploy Alleycat theme + Mission Control title

The upper-left sidebar name (default **Home Assistant**) is set by custom-sidebar. Two pieces are required:

1. Config file `/config/www/custom-sidebar-config.yaml` (repo: [`HomeAssist/www/custom-sidebar-config.yaml`](../HomeAssist/www/custom-sidebar-config.yaml)):

```yaml
title: "Mission Control"
order:
  # Overview → Registration → Game Master → … → Broadcast Groups
  # (plus hide: Map / Media / History / Activity / Energy / To-do)
```

Full order lives in the repo file above; the venue installer copies it to HA.

2. Plugin loaded in `/config/configuration.yaml` via `frontend.extra_module_url` (YAML alone does nothing).

Deploy theme + www chrome:

```powershell
scp -r "z:\CodingProjects\Alleycat\MissionControl\HomeAssist\themes" root@<HA-IP>:/config/
scp "z:\CodingProjects\Alleycat\MissionControl\HomeAssist\www\alleycat-scanlines.js" root@<HA-IP>:/config/www/
scp "z:\CodingProjects\Alleycat\MissionControl\HomeAssist\www\custom-sidebar-config.yaml" root@<HA-IP>:/config/www/
```

Then edit `/config/configuration.yaml`. Keep a **single** `frontend:` block. If Phase 4 already added `mc-panel` / `core-configurator-client`, **prepend** the three shell URLs — do not duplicate `frontend:`, `themes:`, or a second `extra_module_url:` list (that breaks YAML and blocks restart):

```yaml
frontend:
  themes: !include_dir_merge_named themes
  extra_module_url:
    - /hacsfiles/custom-sidebar/custom-sidebar-plugin.js
    - /hacsfiles/lovelace-card-mod/card-mod.js
    - /local/alleycat-scanlines.js
    - /local/shared_libraries/mc-panel.js
    - /local/core_configurator/core-configurator-client.js
```

Order matters: custom-sidebar → card-mod → alleycat-scanlines → mc-panel → core-configurator-client. Use `custom-sidebar-plugin.js` (not `custom-sidebar.js`). Do not add these only as Lovelace dashboard resources.

1. Restart Home Assistant. Hard-refresh the browser (Ctrl+Shift+R).
2. Profile → Themes → **Alleycat**.
3. Confirm the upper-left sidebar header reads **Mission Control** (`title` in `custom-sidebar-config.yaml` + plugin in `extra_module_url`).
4. Confirm Lovelace Overview shows CRT scanlines at the same level as the Mission Control panels, and dark form fields (not white inputs).

