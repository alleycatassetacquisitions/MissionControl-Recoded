# Venue Install (one-line)

Install Home Assistant OS, Mission Control companion LXCs, HA components, and Core Configurator secrets from the **Proxmox node shell**.

## Online (preferred)

Run this from an **SSH session** into the Proxmox host (not the web UI → Shell). Host prep used to restart `pveproxy`, which drops the browser shell and aborts the install; prefer SSH anyway so a long `apt dist-upgrade` cannot lose the session.

```bash
bash <(curl -fsSL https://github.com/alleycatassetacquisitions/MissionControl-Recoded/releases/latest/download/install-mission-control.sh)
```

Private release: `GH_TOKEN=…` in the environment before the curl.

The bootstrap downloads `mission-control-venue.tar.gz`, verifies `SHA256SUMS` when present, stages `/root/mission-control-src`, then runs the orchestrator. After host prep, hard-refresh the Proxmox UI (`Ctrl+Shift+R`) if the subscription nag is still visible.

## Offline / USB / SCP (Windows PowerShell)

`bash` is **not** available in PowerShell by default. Package with Git Bash (or WSL), then copy to Proxmox with PowerShell `scp`. The install script itself runs **only on the Proxmox host shell**, not on your PC.

If the venue Proxmox host has **no internet**, stage the Linux CT template and (optionally) the Home Assistant OS image **before** running the installer. Without the CT template the installer stops early with an error.

### Where to put offline files on the Proxmox host

| What | Exact path on Proxmox | Notes |
| --- | --- | --- |
| **Ubuntu 24.04 LXC template** (required offline) | `/var/lib/vz/template/cache/` | File looks like `ubuntu-24.04-standard_24.04-2_amd64.tar.zst`. This is Proxmox “local” storage template cache — **not** an ISO for bare-metal install. |
| **Home Assistant OS image** (required if HAOS cannot download) | `/root/` (recommended) | File looks like `haos_ova-16.2.qcow2.xz` (or `.qcow2`). Pass the full path with `HAOS_IMAGE=…` when starting the installer. |
| **Venue install bundle** | `/root/mission-control-venue/` | From `package-venue-bundle.sh` / SCP (see below). |

Confirm the CT template is visible to Proxmox:

```bash
ls -lh /var/lib/vz/template/cache/ubuntu-24.04*
pveam list local
```

### Offline — Linux CT template (required)

Companion LXCs need an **Ubuntu 24.04** container template. On a machine that *does* have internet (lab Proxmox, or download then USB/SCP):

```bash
# On any networked Proxmox node:
pveam update
pveam available --section system | grep ubuntu-24.04-standard
pveam download local ubuntu-24.04-standard_24.04-2_amd64.tar.zst   # use the exact name from the list
```

Copy the resulting `.tar.zst` onto the **venue** host:

```powershell
# From Windows → venue Proxmox (PowerShell scp is fine)
scp "ubuntu-24.04-standard_24.04-2_amd64.tar.zst" root@10.10.50.205:/var/lib/vz/template/cache/
```

Or on the venue host shell after USB copy:

```bash
cp /media/usb/ubuntu-24.04-standard_*.tar.zst /var/lib/vz/template/cache/
pveam list local
```

### Offline — Home Assistant OS image

Download the KVM/Proxmox image from [Home Assistant OS releases](https://github.com/home-assistant/operating-system/releases) (`haos_ova-*.qcow2.xz`). Copy it to the venue host:

```powershell
scp "haos_ova-16.2.qcow2.xz" root@10.10.50.205:/root/
```

Run the installer with that path:

```bash
HAOS_IMAGE=/root/haos_ova-16.2.qcow2.xz bash /root/mission-control-venue/install-mission-control.sh
```

(Use the real filename/version you copied.)

### Package and copy

**1 — Package on the PC** (Git Bash or WSL — not PowerShell; needs network once to fetch sidebar plugins):

```bash
# Git Bash:
cd /z/CodingProjects/Alleycat/MissionControl   # or your repo path
bash ProxmoxInstallFiles/package-venue-bundle.sh
```

Or from PowerShell, call Git Bash explicitly:

```powershell
& "C:\Program Files\Git\bin\bash.exe" -lc "cd /z/CodingProjects/Alleycat/MissionControl && bash ProxmoxInstallFiles/package-venue-bundle.sh"
```

**2 — Copy to Proxmox** (PowerShell is fine):

```powershell
scp -r "z:\CodingProjects\Alleycat\MissionControl\dist\mission-control-venue" root@10.10.50.205:/root/
```

**3 — Run the installer on Proxmox** (Proxmox UI → host → Shell, or SSH into Proxmox):

```bash
bash /root/mission-control-venue/install-mission-control.sh
```

Do **not** run that last `bash /root/...` line in Windows PowerShell — `/root/` only exists on the Proxmox host.

## What the orchestrator does

1. **Proxmox host prep** — switches APT to **pve-no-subscription**, disables enterprise repos, patches the “No valid subscription” UI nag (APT hook so it sticks), then **`apt-get update` + `dist-upgrade`** so the node is on current patches ([Proxmox Config Steps](Proxmox%20Config%20Steps.md) § B + § C). Skip prep with `SKIP_PVE_HOST_PREP=1`, or skip only the upgrade with `SKIP_PVE_UPGRADE=1`.
2. Checks for an Ubuntu CT template under `/var/lib/vz/template/cache/` (or internet to download one) — fails early offline with instructions if missing.
3. Creates the **Home Assistant OS** VM (unless one named `Home-Assistant` already exists).
4. **Prints the detected HA LAN IP** (QEMU guest agent / DNS / ARP) and pauses for onboarding + Terminal & SSH (paste the printed deploy public key, port 22; Enter accepts the detected IP).
5. Creates **MCS**, **AlleycatTV**, **GBN**, **Net Time** LXCs (captures URLs/tokens).
6. Installs the **venue update agent** on the Proxmox host (`:8722`).
7. Creates a Proxmox API token (`hass@pve!missioncontrol`, role `PVEVMUser`) unless `PROXMOX_TOKEN_SECRET` is already set.
8. Prompts for **Central** primary/secondary URLs (or use `CENTRAL_PRIMARY` / `CENTRAL_SECONDARY` env). Secondary is optional — press Enter to leave it empty when there is no LAN mirror (do not keep a dead IP).
9. Copies all `custom_components` / `www` / themes / **mc-shell** (custom-sidebar + card-mod) into HA, writes `secrets.yaml`, merges configuration seed, force-reseeds Core Configurator.
10. During the HA onboarding pause (after SSH works): unpacks **HACS** into `/config/custom_components/hacs` and prints UI finish steps. Later: **Mosquitto** + **MQTT** integration, **Alleycat** default theme, sidebar title **Mission Control** plus panel order/visibility from `HomeAssist/www/custom-sidebar-config.yaml`.

After HA is up, Registration auto-pushes the peer snapshot to MCS on Core Configurator Save (peer keys) and on `registration.sync_now`; MCS fans out to GBN / Net Time. See [`Master Control Server Config Steps.md`](Master%20Control%20Server%20Config%20Steps.md#peer-push--fan-out-smoke-test-on-proxmox-host).

State is stored at `/root/mission-control-install-state.json`.

## Remaining operator steps (after Done)

Do these before AlleycatTV / Data Node Nexus / Broadcast Groups will leave “Failed setup”:

1. **MQTT** — Confirm Mosquitto is **started** (Start on boot), Configuration `logins` Saved as `alleycatTV` / `alleycat`, and **MQTT** integration is connected (official Mosquitto broker, or manual `core-mosquitto:1883` with those creds). If the installer printed `MQTT: INCOMPLETE`, finish this in the UI then **Restart Home Assistant**. Details: [`Home Assistant Config Steps.md`](Home%20Assistant%20Config%20Steps.md) Phase 5a.
2. **HACS** — Component is unpacked at the HA pause. Settings → Devices & services → Add **HACS** → GitHub device-code once. Sidebar title already works without HACS (vendored mc-shell). Details: Phase 10b in the same doc.
3. **Proxmox VE** monitoring — usually created automatically when Core Configurator has Proxmox URL + token (`hass@pve!missioncontrol`). If sensors are missing: Add Integration → **Proxmox VE** (host IP, user `hass`, realm PVE, token id `missioncontrol`, same secret). See [`Bug Buster Config Steps.md`](Bug%20Buster%20Config%20Steps.md).
4. Hard-refresh the browser (Ctrl+Shift+R). Confirm sidebar says **Mission Control** and Profile theme is **Alleycat** (or Backend-selected).
5. Flash AlleycatTV Pis / point FDN firmware at HA MQTT (`alleycatTV` / `alleycat`).
6. **Central URLs** — with `SKIP_CENTRAL_PROMPT=1` the install leaves MCS without Central, so `/events` and player calls fail with "Central Server unreachable". Set Central online / local in Core Configurator.
7. **Event details** — create the event in **Game Master** and fill the **Event details** box (start date, hours per day, timezone, app settings), or use **Start from** to copy last year's event moved to the new dates. MCS stores these in `/opt/mcs/event_details.db`.

**Check the HA web port.** The installer and these docs assume HA on `:8123`. HA 2026.11 lets onboarding / Settings → System → Network change the port, and the choice is saved in `/config/.storage/http` (`server_port`). If `http://<ha-ip>:8123` refuses connections after the install but `ha core info` shows `state: running`, run `grep server_port /config/.storage/http` over the HA SSH add-on and use that port. The installer's 8123 probes will report HA as unreachable even though it is fine.

Redeploy into an existing HA (after pulling a newer bundle):

```bash
RESUME=ha-deploy bash /root/mission-control-venue/install-mission-control.sh
```

## Updates

**UI:** Core Configurator → **Venue updates** → **Check for updates** → **Install update** if one is offered.

The card shows what is installed in plain terms: **Build N** for a GitHub release (N is the release workflow's run number), or **Test build** for one sent with `deploy-from-pc.ps1`. When an update is offered it shows the build, when it was released, which parts it updates, and **See what changed** (the commit, or the comparison with the installed build, on GitHub). Errors show a short sentence; the technical text is under **Show details**. Once releases are tagged `vX.Y.Z`, the card shows that name instead (`versionLabel` in `core-configurator-panel.ts`).

The check downloads the latest GitHub release and compares it, component by component, with what this venue is running (as recorded by the last install, update or PC deploy). If the venue runs a local build from `deploy-from-pc.ps1`, it says so and lists the parts that differ from the release; installing then replaces that local work with the release.

**CLI:**

```bash
bash /root/mission-control-src/ProxmoxInstallFiles/update-mission-control.sh --check
bash /root/mission-control-src/ProxmoxInstallFiles/update-mission-control.sh --yes
```

Offline update: `BUNDLE=/path/to/mission-control-venue bash …/update-mission-control.sh --yes`

Updates preserve CT IDs, IPs, and API tokens (in-place code push).

An update also removes files the new release no longer ships: before replacing `/root/mission-control-src` it compares that previous release with the new one, folder by folder, and deletes from the containers and from Home Assistant only the files that were dropped or renamed. Data, databases, Python environments and themes Mission Control never shipped are never listed, so they are never removed. If a release would remove more than half of a folder (a sign it was restructured), that folder is skipped and the update log says to check it by hand. `deploy-from-pc.ps1` does the same.

### From a Windows PC (your working copy)

Deploys what is in your repo folder, including uncommitted changes, to a venue that is already installed. In PowerShell, from the repo folder:

```powershell
# Show what would change
powershell -ExecutionPolicy Bypass -File ProxmoxInstallFiles\deploy-from-pc.ps1 -Check
# Deploy (shows the plan and asks first)
powershell -ExecutionPolicy Bypass -File ProxmoxInstallFiles\deploy-from-pc.ps1
```

The default addresses are Proxmox `192.168.1.10` and Home Assistant `192.168.1.182`; change them with `-ProxmoxHost` and `-HomeAssistantHost`. Add `-Only ha` to deploy only Home Assistant. Home Assistant restarts only when its components or themes changed.

Before uploading, it compares the commit the venue last recorded with your branch. If the venue runs commits your branch does not have (work deployed from another app's branch, or a newer `main`), it lists them with the parts a deploy would put back to an older copy, and stops. Rebase onto that work first (`git pull --rebase origin main`), narrow the deploy with `-Only`, or pass `-AllowRevert` if you mean it. Apps that are not on your branch at all are left alone.

Each deploy first saves the files it replaces in `/root/mission-control-backups/<time>/` on Proxmox. Run `restore.sh` in that folder to undo the deploy. Old backups are not removed automatically.

After deploying unreleased work, do not run **Install update** until that work is in a release: it would replace it with the released version.

## Building a release locally

Same as Offline step 1 (Git Bash / WSL). Output:

- `dist/mission-control-venue/` (folder to SCP)
- `dist/mission-control-venue.tar.gz`
- `dist/install-mission-control.sh`
- `dist/SHA256SUMS`

CI publishes the same artifacts on every push to `main` (workflow `venue-release.yml`). Packaging fetches `custom-sidebar` + `card-mod` into `HomeAssist/www/mc-shell/`.

## Venue LAN IP moved

When a companion LXC or host IP changes, update **Core Configurator** only (then Save / `registration.sync_now` so MCS fans out). Panels use HA proxies; media stamps follow the proxied Host.

| CC key | What breaks if stale |
|---|---|
| `alleycattv` | Content proxy, stamped media URLs, Pi retained `server_url` (`mc/tv/cmd/all/config`) |
| `gbn` | GBN proxy, poster/media stamps, MCS→GBN `public_base` fan-out |
| `master_control_server` (+ token) | Registration / Game Master / Bug Buster / peer hub |
| `net_time` (+ token) | Net Time card + MCS→Net Time fan-out |
| `proxmox` | Host clock URL derivation, Bug Buster console |
| `venue_updater` | Venue update agent |
| `rtsp` | Live interrupt overlay (not content-server media base) |
| `central_primary` / `central_secondary` | Central only (not venue CT DHCP) |

**Residual:** playlist webpage rows that baked an absolute `{old-gbn}/poster-cycle` URL need **+ Poster cycle** re-clicked (or edit the item) after a GBN IP change.

## Per-app scripts

Individual installers remain available under [`ProxmoxInstallFiles/`](../ProxmoxInstallFiles/) for partial installs. Prefer the venue orchestrator for a full site.
