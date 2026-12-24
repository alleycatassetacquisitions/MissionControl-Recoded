# AlleycatTV Config Steps

Deploy AlleycatTV as three pieces in **dependency order**:

1. **Proxmox content server** (media + playlists — no MQTT)
2. **Home Assistant integration** (fabric presence + MQTT commands + Content Manager proxy)
3. **TV Pi SD cards** (distro tool on a prep PC)

Prerequisites: Home Assistant OS with **Mosquitto** + HA `mqtt` already working (Phase 5a in [`Home Assistant Config Steps.md`](Home%20Assistant%20Config%20Steps.md)). Shared HA Helpers must be on HA before AlleycatTV.

Home Assistant is the **only** MQTT command publisher. The content LXC must not open a Mosquitto client.

---

## Deployment order (checklist)

| Step | Where | Done when |
| --- | --- | --- |
| A. Content LXC | Proxmox host | `curl http://<IP>/health` → `"status":"ok","mqtt":false` |
| B. Core Configurator URL | HA | `alleycattv` = `http://<IP>` |
| C. HA integration + panels | HA | AlleycatTV + AlleycatTV Content in sidebar |
| D. Flash Pis | Prep PC | Each Pi publishes `mc/tv/status/{pi_id}` |
| E. Smoke test | HA | Play/stop Broadcast Group service publishes; Pi reacts |

---

## A. Install content server (Proxmox)

Run this on the **Proxmox node shell** (not inside a guest).

1. Copy `ProxmoxInstallFiles/install-alleycattv-proxmox.sh` onto the host as `/root/install-alleycattv-proxmox.sh`.
2. Prefer a local checkout (no GitHub login). The host script seeds `Server_Component` to `/root/alleycattv-src`, then runs guest bootstrap via `pct exec … SKIP_CONFIRM=1 bash setup/install-server.sh` (D19).

```bash
chmod +x /root/install-alleycattv-proxmox.sh
ATV_SRC=/root/MissionControl/Apps/AlleycatTV/Server_Component \
  bash /root/install-alleycattv-proxmox.sh
```

3. Wait for `Done. CT … is ready.` Note the printed LAN IP.
4. Confirm from any PC on the LAN:

```bash
curl http://<printed-IP>/health
# → {"status":"ok","media_base":"…","mqtt":false}
```

5. Open `http://<printed-IP>/manage` for the content UI (ops). Operator day-to-day content work should go through the HA **AlleycatTV Content** panel (proxy).

### Defaults

| Setting | Default |
| --- | --- |
| Template | Ubuntu 24.04 standard |
| CPU / RAM / disk | 2 cores / 2 GB / 60 GB on `local-lvm` |
| Bridge | `vmbr0` (DHCP) |
| HTTP | nginx → uvicorn `:8000` on port **80** |
| Root password | `alleycat` |

### Optional overrides

| Variable | Default | Purpose |
| --- | --- | --- |
| `CTID` | next free | Container ID |
| `STORAGE` | `local-lvm` | Root disk |
| `DISK_SIZE` | `60` | GiB (raise for large libraries) |
| `ATV_SRC` | _(empty)_ | Host path to `Server_Component` (recommended) |
| `REPO_URL` | Mission Control git URL | Used only if `ATV_SRC` unset |
| `ROOT_PASSWORD` | `alleycat` | Console / SSH |
| `SKIP_CONFIRM` | `0` | `1` to skip countdown |

### Updating content-server code later

From your PC, sync `Server_Component` to the Proxmox host, then into the LXC (CT id from install output):

```powershell
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\AlleycatTV\Server_Component" root@<PROXMOX-IP>:/root/alleycattv-src
```

On the Proxmox host:

```bash
tar -C /root/alleycattv-src -cf - . | pct exec <CTID> -- tar -C /opt/alleycattv/server -xf -
pct exec <CTID> -- chown -R alleycattv:alleycattv /opt/alleycattv/server
pct exec <CTID> -- systemctl restart alleycattv-server nginx
curl http://<IP>/health
```

---

## B. Point Core Configurator at the content server

| Field | Value |
| --- | --- |
| Core Configurator key `alleycattv` / secret `cc_alleycattv` | `http://<printed-IP>` (no path) |

Seed via [`HomeAssist/secrets.yaml.example`](../HomeAssist/secrets.yaml.example) on first boot, or edit the Core Configurator sidebar after the entry exists.

Content / bumper lists stamp absolute media URLs from the **request Host** (HA proxy uses this CC `alleycattv` URL). Panels no longer pass `base_url=` or Directory-fetch a second LAN base for proxied APIs. Live RTSP still comes from the CC `rtsp` key via the HA overlay.

If the content LXC IP moves: update CC `alleycattv` → Save (see [`Venue Install.md`](Venue%20Install.md#venue-lan-ip-moved)). Pis pick up `server_url` from retained MQTT after that Save.

On Core Configurator Save for `alleycattv` or `master_control_server` (and on AlleycatTV setup), the HA integration publishes a **retained** MQTT config to `mc/tv/cmd/all/config` (`server_url`, `mqtt_host`, `mqtt_port`) so Pis pick up year-1 network settings without a separate MCS MQTT client.

---

## C. Deploy AlleycatTV onto Home Assistant

Mosquitto + Shared Helpers must already be installed (Phases 5a–5b).

```powershell
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\AlleycatTV\HA_Component\custom_components\alleycattv" root@<HA-IP>:/config/custom_components/
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\AlleycatTV\HA_Component\www\alleycattv" root@<HA-IP>:/config/www/
```

Merge from [`HomeAssist/configuration.yaml`](../HomeAssist/configuration.yaml) into `/config/configuration.yaml`:

- the `alleycattv: {}` block (loads the custom component / proxy on start; bare `alleycattv:` is YAML null and will not load)
- the AlleycatTV `panel_custom` blocks

Restart:

```bash
ha core restart
```

1. On first boot with `alleycattv: {}`, the install-only config entry is imported automatically. You can also **Settings → Devices & services → Add integration → AlleycatTV**.
2. Confirm sidebar: **AlleycatTV** and **AlleycatTV Content**.
3. Hard-refresh the browser. Content panel Refresh should list media/groups via the HA proxy (no LAN `fetch`).

If Content shows “Proxy not registered” or AlleycatTV shows “Unknown command”, the Python package is not loaded: use `alleycattv: {}` (not a bare key), redeploy `custom_components/alleycattv`, restart HA, then confirm **AlleycatTV** appears under Devices & services.

**Webpage playlist items** (scoreboards, GBN posters) use Chromium on the Pi for a duration, then the playlist advances:

| Button | Requires | Playlist item |
|---|---|---|
| **+ Scoreboard URL** | Manual URL | `webpage` with label, URL, duration |
| **+ Poster cycle** | Core Configurator key `gbn` | Upserts `GBN Poster Cycle` → `{gbn}/poster-cycle`, duration **86400s (24h)** — GBN rotates inside the page every 30s; AlleycatTV leaves the slot after `duration` |

GBN’s `/poster-cycle` page rotates **active-event** posters every 30s inside that slot (not the legacy global store). Game Master must have an active Event (it pushes that to GBN). If the Pi shows a blank cycle, check `GET {gbn}/api/events/active` and `GET {gbn}/api/posters` — then set active in Game Master once. Details: [`GBN Config Steps.md` § C](GBN%20Config%20Steps.md#c-poster-display-urls). Ops fallback `/manage` has the same **+ Poster cycle** button (paste the cycle URL).

Playback services (examples):

- `alleycattv.play_broadcast_group` / `stop_broadcast_group` with `broadcast_group_id`
- `alleycattv.interrupt_pi` with `pi_id` + `file_url`

Topics: `mc/tv/…` — see [`MQTT Communication Principles.md`](MQTT%20Communication%20Principles.md).

---

## D. Flash TV Pi SD cards (prep PC)

Operators run the distro CLI on a Windows (or Linux) prep PC. Do **not** flash Broadcast Group membership — assign it in the **Broadcast Groups** panel after the Pi appears.

A successful flash is **plug-and-play**: after first boot the Pi joins Wi‑Fi (preferred over Ethernet), creates the Pi OS user, enables SSH password login, installs the AlleycatTV player from a bootfs bundle, and publishes MQTT presence so **Endpoint** chips appear in the AlleycatTV panel.

### Prerequisites

| Need | Notes |
| --- | --- |
| Raspberry Pi OS **Lite 64-bit** (Trixie) | Official `.img.xz` is fine — do **not** convert to ISO |
| [Raspberry Pi Imager](https://www.raspberrypi.com/software/) | Required on Windows (`rpi-imager.exe`; flash tool locates it under `Program Files\Raspberry Pi Ltd\Imager`) |
| Elevated PowerShell | Imager needs admin to write disks |
| OpenSSL | Git for Windows provides `openssl` (used to hash the Pi OS password for `userconf.txt`) |
| Mosquitto login (Phase 5a) | **Must be saved** in the add-on Configuration → `logins`. Venue default: user `alleycatTV` / password `alleycat` |

### Flash command

```powershell
cd z:\CodingProjects\Alleycat\MissionControl\Apps\AlleycatTV\Client_Component\distro
py -3 flash.py --image .\2026-09-15-raspios-trixie-arm64-lite.img.xz
```

Dry run (no disk write):

```powershell
py -3 flash.py --dry-run --inject-only
```

### Session prompts (venue defaults)

Enter once per flash session (reused for every card):

| Prompt | Example / venue default | Rules |
| --- | --- | --- |
| Content server URL | `http://192.168.1.173` | Must include `http://` |
| MQTT broker | `192.168.1.11` | HAOS LAN IP — **no** `http://` |
| MQTT port | `1883` | |
| MQTT username | `alleycatTV` | Exact Mosquitto `logins` user |
| MQTT password | `alleycat` | Exact Mosquitto `logins` password — blank → Pi gets MQTT `rc=5` and never appears in HA |
| Net Time host | Net Time LXC IP | LAN NTP. chrony on the Pi uses **only** this source (required for video walls). Blank → internet pool |
| Pi OS username | `alleycat` | SSH / kiosk user |
| Pi OS password | `alleycat` | SSH password |

Per card:

| Prompt | Example |
| --- | --- |
| Pi ID | `Endpoint-1` (becomes fabric device id / panel chip) |
| Hostname | defaults to Pi ID |
| Wi‑Fi SSID / PSK | venue Wi‑Fi (required for headless TV Pis). Video walls work on Wi‑Fi (install turns off Wi‑Fi power save for steadier NTP); for wired/PoE wall Pis leave blank — Wi‑Fi is preferred over Ethernet when both are set |

Confirm disk erase with exact `YES` (case-sensitive).

### What the tool writes

After Imager finishes, the tool waits for `bootfs` (often `D:\`) and injects:

| Bootfs artifact | Purpose |
| --- | --- |
| `user-data` + `meta-data` | cloud-init: hostname, user, `enable_ssh`, `ssh_pwauth`, first-boot install |
| `userconf.txt` + empty `ssh` | Legacy fallbacks |
| `network-config` | Netplan v2 — Wi‑Fi preferred (route metric 100) over Ethernet (700) |
| `alleycattv.env` | Per-unit MQTT / content server / Pi ID / Net Time (`ALLEYCATV_NTP`) |
| `alleycattv-client.tgz` | Player sources |
| `alleycattv-firstboot.sh` | Runs `install.sh --from-env` once |

**Success line must look like:** `Injected config for Endpoint-1 into D:\` (a real drive letter).  
**Failure:** inject into a Temp path means config never reached the card — reseat the reader and re-run, or `py -3 flash.py --inject-only` and enter `D:\` when asked.

### First boot

1. Safely eject, insert SD in the Pi, power on. First boot can take **several minutes** (apt + player install).
2. Pi should skip the OS setup wizard and land on a login / kiosk path.
3. SSH: `ssh alleycat@<pi-ip>` (password from flash). After a reflash, clear a stale host key if OpenSSH complains:

```powershell
ssh-keygen -R <pi-ip>
ssh alleycat@<pi-ip>
```

4. Confirm player + MQTT:

```bash
systemctl is-active alleycattv-player   # active
journalctl -u alleycattv-player -n 30 --no-pager
# expect MQTT connected — NOT "MQTT connect failed rc=5"
curl http://192.168.1.173/health
chronyc sources                         # one line, the Net Time IP, marked ^*
chronyc tracking                        # System time offset in µs, not ms
journalctl -u alleycattv-player | grep hwdec   # after a video plays
```

Expect `mpv hwdec-current: v4l2m2m` for H.264 video. The player uses zero-copy output (`dmabuf-wayland`): the hardware decoder's frames go straight to the compositor — on a Pi 4 at 1080p this measured 0 dropped frames vs ~4–9/s with the old `gpu` output. Photos switch mpv to the `gpu` output automatically (dmabuf-wayland cannot show still images). Override with `ALLEYCATV_MPV_VO` / `ALLEYCATV_HWDEC` in `/etc/alleycattv.env`.

**Content format:** encode videos as **H.264** (or HEVC). Codecs the Pi decodes in software (VP9, AV1) will not display on the zero-copy output.

5. In HA **AlleycatTV** panel, hard-refresh — chip for the Pi ID (e.g. `Endpoint-1`) should appear from `mc/tv/status/{pi_id}`.

Empty playlist / “Zone playlist has no playable items” is normal until Part E / Phase 7 assigns a broadcast group.

### Troubleshooting

| Symptom | Likely cause | Fix |
| --- | --- | --- |
| Setup wizard on first boot | Missing / ignored cloud-init user | Full reflash with current `flash.py` (Trixie needs `user-data`, not only `userconf.txt`) |
| Online but IP `127.0.1.1` | Wi‑Fi never applied | Trixie ignores `wpa_supplicant.conf`; need `network-config` **before** first boot, or `nmcli` on console |
| Host key verification failed | Reflashed Pi, new SSH host key | `ssh-keygen -R <ip>` then reconnect |
| SSH password rejected | User/SSH not applied by cloud-init | Reflash with current tool; or set password on HDMI console |
| `MQTT connect failed rc=5` | Mosquitto rejected auth | Save `logins` in Mosquitto add-on, then put the same user/pass in `/etc/alleycattv.env` and `sudo systemctl restart alleycattv-player` |
| Inject to Temp / “no boot mount” | Windows slow to remount `bootfs` | Wait for `bootfs` in Explorer; enter `D:\` at prompt; tool now polls up to 90s |
| Panel “No devices yet” | No presence publish | Fix MQTT `rc=5` first; confirm `alleycattv-player` is `active` |
| Poster cycle goes black; Reload does nothing | Old player slept full webpage `duration` after Chromium died; reload skipped restart while webpage active | Update client (`player.py` + `web_display.py`) under `/opt/alleycattv/`, then `sudo systemctl restart alleycattv-player`. Confirm playlist poster-cycle `duration` is **86400** (re-click **+ Poster cycle** if still 3600) |
| Stale Pi chip / want to reuse a Pi ID | Device still in fabric after flash rename or retirement | Broadcast Groups panel → select offline chip → **Remove from fabric** (must not be online) |
| BGC dropdown empty / “Unknown command” | Panel www newer than BGC Python, or no Content buckets | Redeploy `custom_components/broadcast_group_controller` **and** `www/…`, then `ha core restart`; create buckets in AlleycatTV Content and Refresh |
| Pi online but never in panel; firstboot log has `Not live until …` then `404 Not Found` | Pi 4 has no RTC — first boot ran apt with the image's old date, signatures rejected, stale package lists | Fixed in current `install.sh` (waits for clock sync via Net Time). On an old card: once `timedatectl` says synchronized, `sudo bash /boot/firmware/alleycattv-firstboot.sh` |
| Pi connects to MQTT once, then logs `MQTT reconnecting to core-mosquitto` | HA's retained `config` advertised its internal add-on hostname | Fixed both sides: HA no longer advertises `core-mosquitto`/loopback, and the Pi ignores broker names it can't resolve. On an affected Pi set `ALLEYCATV_MQTT=<HA LAN IP>` in `/etc/alleycattv.env` and restart the player |
| `chronyc sources` shows pool servers / `?` | Flashed without Net Time host, or Net Time unreachable | Set `ALLEYCATV_NTP=<net-time-ip>` in `/etc/alleycattv.env`, re-run `sudo /opt/alleycattv-src/install.sh --from-env`; check UDP 123 to the Net Time LXC |
| Video stutters / `mpv hwdec-current: no` | Software decode, or old player using the `gpu` output | Update player (current defaults: `v4l2m2m` + `dmabuf-wayland`). Black screen on a video → likely VP9/AV1; re-encode to H.264, or set `ALLEYCATV_MPV_VO=gpu` + `ALLEYCATV_HWDEC=v4l2m2m-copy` |
| Imager: destination not removable | USB reader looks like fixed disk | Tool passes `--enable-writing-system-drives`; own picker still blocks system disks |

### Update player code on a live Pi (no reflash)

From the prep PC (replace `<pi-ip>`):

```powershell
scp -r "z:\CodingProjects\Alleycat\MissionControl\Apps\AlleycatTV\Client_Component\alleycattv_player" alleycat@<pi-ip>:/tmp/alleycattv_player
ssh alleycat@<pi-ip> "sudo rm -rf /opt/alleycattv/alleycattv_player && sudo mv /tmp/alleycattv_player /opt/alleycattv/ && sudo chown -R alleycat:alleycat /opt/alleycattv/alleycattv_player && sudo systemctl restart alleycattv-player"
```

Confirm: `journalctl -u alleycattv-player -n 20 --no-pager` should show version `2026.10.19-web-reload` (or newer) and MQTT connected.

### Notes

- Pi MQTT broker must be the **Home Assistant Mosquitto** host (Phase 5a), not a Proxmox Mosquitto LXC.
- Rewriting bootfs after first boot does **not** re-run cloud-init — full re-flash for identity/network/user changes that must apply at first boot. Per-unit MQTT tweaks can be edited live in `/etc/alleycattv.env`.
- Optional golden-image shortcut: bake once, clone `.img`, then `flash.py --inject-only` for per-unit identity only.

---

## E. Smoke test

1. Confirm the Pi chip is online in the **AlleycatTV** panel (Part D). Playlist warnings alone are OK at this stage.
2. Content: upload a short video via **AlleycatTV Content**; create a broadcast group playlist bucket (e.g. `lobby`) — this is what fills the BGC dropdown.
3. In the **Broadcast Groups** panel (Broadcast Group Controller): set the Pi’s Area, then pick `lobby` from the **Broadcast Group ID** dropdown and **Set broadcast group**. The Pi learns membership over MQTT (`mc/tv/cmd/device/{pi_id}/membership`) and resubscribes — do **not** flash membership on the SD card. If the dropdown is empty after Content create, redeploy BGC Python + www and `ha core restart`.
4. From HA / AlleycatTV Player panel: Play group `lobby` (or call `alleycattv.play_broadcast_group`).
5. Pi plays; `media_player` / status JSON shows `broadcast_group_id: lobby`.
6. Call `stop_broadcast_group` — playback stops; retained desired topic updates.
7. (Optional, needs GBN) **+ Poster cycle** on a broadcast group → playlist shows `GBN Poster Cycle`; Pi opens `{gbn}/poster-cycle` and rotates **active-event** posters every 30s (set active Event in Game Master first).

Lab-only override (optional): set `ALLEYCATV_BROADCAST_GROUP_ID` in `/etc/alleycattv.env` and restart `alleycattv-player`. Prefer BGC assign for venue ops.

---

## Ownership reminder

| Piece | Owns |
| --- | --- |
| HA `alleycattv` | MQTT commands, presence via fabric, Content Manager proxy |
| Proxmox content server | Files + playlists only |
| Pi client | mpv + subscribe `mc/tv/cmd/…` |
| Broadcast Group Controller | Membership + area placement (dropdown of Content buckets); remove offline fabric devices |

App overview: [`Apps/AlleycatTV/README.md`](../Apps/AlleycatTV/README.md)  
HA phase slice: [`Home Assistant Config Steps.md` — Phase 6](Home%20Assistant%20Config%20Steps.md#phase-6--alleycattv-on-the-fabric)
