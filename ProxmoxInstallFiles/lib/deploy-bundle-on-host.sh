#!/usr/bin/env bash
# Runs on the Proxmox HOST. Started by deploy-from-pc.ps1 — you normally do not
# run this by hand.
#
# Takes an unpacked copy of the repo, works out which parts differ from what is
# installed, backs those parts up, then applies them with update-mission-control.sh.
# It never creates guests and never touches configuration.yaml, secrets.yaml or
# the /etc/*.env tokens.
#
# Usage: deploy-bundle-on-host.sh --ha-ip IP --release NAME --commit SHA
#          [--only mcs,alleycattv,gbn,net_time,ha,scripts] [--check] [--yes] [--no-restart]

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(cd "${SCRIPT_DIR}/../.." && pwd)"
# shellcheck source=mc-install-common.sh
source "${SCRIPT_DIR}/mc-install-common.sh"

HA_IP="" ONLY="" RELEASE="local" COMMIT="unknown"
CHECK=0 YES=0 NO_RESTART=0
while [[ $# -gt 0 ]]; do
  case "$1" in
    --ha-ip) HA_IP="$2"; shift 2 ;;
    --only) ONLY="$2"; shift 2 ;;
    --release) RELEASE="$2"; shift 2 ;;
    --commit) COMMIT="$2"; shift 2 ;;
    --check) CHECK=1; shift ;;
    --yes) YES=1; shift ;;
    --no-restart) NO_RESTART=1; shift ;;
    *) mc_die "Unknown arg: $1" ;;
  esac
done
[[ -n "$HA_IP" ]] || mc_die "--ha-ip is required"
mc_require_proxmox

TMP="$(mktemp -d /tmp/mc-deploy.XXXXXX)"
trap 'rm -rf "$TMP"' EXIT
STATE="$TMP/state.json"   # working copy; the real file is only written on apply
PROBLEMS=()

# component → "systemd unit|folder in the container"
declare -A CT_INFO=(
  [mcs]="mcs|/opt/mcs"
  [alleycattv]="alleycattv-server|/opt/alleycattv/server"
  [gbn]="gbn|/opt/gbn"
  [net_time]="net-time|/opt/net_time"
)
declare -A CT_ID=()

wanted() { [[ -z "$ONLY" || ",${ONLY}," == *",$1,"* ]]; }
in_list() { [[ ",$1," == *",$2,"* ]]; }

ct_has() { # ctid unit dir
  pct exec "$1" -- sh -c "test -d '$3' && systemctl cat '$2' >/dev/null 2>&1" </dev/null >/dev/null 2>&1
}

# ─── What is installed here? ─────────────────────────────────────────────────
if [[ -f "$MC_STATE_FILE" ]]; then
  cp "$MC_STATE_FILE" "$STATE"
else
  mc_say "No install state at $MC_STATE_FILE — looking for the containers instead"
  printf '%s\n' '{"version":1,"components":{},"services":{}}' >"$STATE"
fi

ELIGIBLE=()
for key in mcs alleycattv gbn net_time; do
  wanted "$key" || continue
  IFS='|' read -r unit dir <<<"${CT_INFO[$key]}"
  id="$(python3 -c 'import json,sys; print(((json.load(open(sys.argv[1])).get("services") or {}).get(sys.argv[2]) or {}).get("ctid") or "")' "$STATE" "$key")"
  if [[ -z "$id" ]] || ! ct_has "$id" "$unit" "$dir"; then
    id=""
    for cand in $(pct list | awk 'NR>1 && $2=="running"{print $1}'); do
      if ct_has "$cand" "$unit" "$dir"; then id="$cand"; break; fi
    done
  fi
  if [[ -z "$id" ]]; then
    PROBLEMS+=("$key skipped: no running container has the $unit service")
    continue
  fi
  if [[ "$key" == net_time ]] && ! systemctl cat net-time-host-clock >/dev/null 2>&1; then
    PROBLEMS+=("net_time skipped: this host has no net-time-host-clock service (run upgrade-net-time-host-clock.sh)")
    continue
  fi
  CT_ID[$key]="$id"
  ELIGIBLE+=("$key")
done

if wanted scripts && systemctl cat mc-venue-update >/dev/null 2>&1; then
  ELIGIBLE+=(scripts)
fi

if wanted ha; then
  mc_ensure_ha_keypair
  if ! ssh -i "$MC_HA_KEY" -o BatchMode=yes -o ConnectTimeout=10 \
      -o StrictHostKeyChecking=accept-new -o UserKnownHostsFile=/root/.ssh/mc-ha-known_hosts \
      "root@${HA_IP}" true </dev/null; then
    cat >&2 <<MSG

Proxmox cannot log in to Home Assistant at ${HA_IP}.
In Home Assistant: Settings → Apps → Terminal & SSH → Configuration, add this line to
Authorized Keys, Save, restart the app, then deploy again:

$(cat "${MC_HA_KEY}.pub")

MSG
    mc_die "No SSH access to Home Assistant — nothing was changed"
  fi
  mc_ha_ssh "$HA_IP" "test -d /config/custom_components/core_configurator" </dev/null \
    || mc_die "Mission Control is not installed on ${HA_IP} yet — run install-mission-control.sh first"
  ELIGIBLE+=(ha)
fi
[[ ${#ELIGIBLE[@]} -gt 0 ]] || mc_die "Nothing on this host matches the requested components"

OLD_HA_IP="$(python3 -c 'import json,sys; print(json.load(open(sys.argv[1])).get("ha_ip") or "")' "$STATE")"
ids=""
for key in "${!CT_ID[@]}"; do ids+="${key}=${CT_ID[$key]} "; done
# shellcheck disable=SC2086
python3 - "$STATE" "$HA_IP" $ids <<'PY'
import json, sys
path, ha_ip, *pairs = sys.argv[1:]
with open(path, encoding="utf-8") as f:
    st = json.load(f)
st["ha_ip"] = ha_ip
svc = st.setdefault("services", {})
svc.setdefault("haos", {})["ip"] = ha_ip
for p in pairs:
    key, ctid = p.split("=", 1)
    svc.setdefault(key, {})["ctid"] = ctid
with open(path, "w", encoding="utf-8") as f:
    json.dump(st, f, indent=2)
    f.write("\n")
PY

# ─── What differs? ───────────────────────────────────────────────────────────
mc_write_manifest "$ROOT" "$COMMIT" "$RELEASE" >/dev/null
updater() {
  MC_STATE_FILE="$STATE" BUNDLE="$ROOT" ONLY="" \
    bash "$ROOT/ProxmoxInstallFiles/update-mission-control.sh" "$@"
}
ELIGIBLE_CSV="$(IFS=,; printf '%s' "${ELIGIBLE[*]}")"
updater --check --json --only "$ELIGIBLE_CSV" >"$TMP/check.json" || true   # exits 1 when there are changes
CHANGED="$(python3 -c 'import json,sys; print(",".join(json.load(open(sys.argv[1]))["changed_components"]))' "$TMP/check.json")" \
  || mc_die "Could not work out what changed — nothing was changed"

# Snapshot the Home Assistant folders this deploy writes to. It doubles as the backup.
HA_RESTART=0
if in_list "$CHANGED" ha; then
  paths="themes www/mc-shell www/alleycat-scanlines.js www/custom-sidebar-config.yaml"
  for d in "$ROOT"/{Apps,Libraries}/*/HA_Component/{custom_components,www}/*/; do
    [[ -d "$d" ]] || continue
    paths+=" $(basename "$(dirname "$d")")/$(basename "$d")"
  done
  mc_say "Reading the current files from Home Assistant"
  mc_ha_ssh "$HA_IP" "cd /config && set -- && for p in $paths; do if [ -e \"\$p\" ]; then set -- \"\$@\" \"\$p\"; fi; done && tar -czf - \"\$@\"" \
    </dev/null >"$TMP/ha.tar.gz" || mc_die "Could not read the current files from Home Assistant — nothing was changed"
  mkdir "$TMP/ha"
  tar -xzf "$TMP/ha.tar.gz" -C "$TMP/ha" || mc_die "The Home Assistant backup is unreadable — nothing was changed"

  # Python and theme changes only load after a restart; panel files do not need one.
  same() { # new live — files that exist only on the live side do not count
    local out
    [[ -d "$2" ]] || return 1
    out="$(diff -rq --strip-trailing-cr -x __pycache__ "$1" "$2" 2>&1 | grep -vF "Only in $2" || true)"
    [[ -z "$out" ]]
  }
  same "$ROOT/HomeAssist/themes" "$TMP/ha/themes" || HA_RESTART=1
  for d in "$ROOT"/{Apps,Libraries}/*/HA_Component/custom_components/*/; do
    [[ -d "$d" ]] || continue
    same "${d%/}" "$TMP/ha/custom_components/$(basename "$d")" || HA_RESTART=1
  done
fi

# ─── Plan ────────────────────────────────────────────────────────────────────
{
  printf '\n════ Deploy plan ════\n'
  printf '  Version:  %s (%s)\n' "$RELEASE" "$COMMIT"
  if [[ -n "$OLD_HA_IP" && "$OLD_HA_IP" != "$HA_IP" ]]; then
    printf '  NOTE: this host has Home Assistant recorded at %s; it will be changed to %s\n' "$OLD_HA_IP" "$HA_IP"
  fi
  if [[ -z "$CHANGED" ]]; then
    printf '  Everything is already up to date.\n'
  fi
  for key in ${CHANGED//,/ }; do
    case "$key" in
      ha)
        if [[ $HA_RESTART -eq 0 ]]; then note="no restart needed"
        elif [[ $NO_RESTART -eq 1 ]]; then note="needs a restart, which you turned off"
        else note="Home Assistant WILL RESTART"; fi
        printf '  - Home Assistant %s: components, panels, themes (%s)\n' "$HA_IP" "$note" ;;
      scripts) printf '  - Proxmox host: update agent and scripts\n' ;;
      *) printf '  - Container %s: %s (service restarts)\n' "${CT_ID[$key]}" "${CT_INFO[$key]%%|*}" ;;
    esac
  done
  for p in "${PROBLEMS[@]}"; do printf '  ! %s\n' "$p"; done
  printf '\n'
} >&2

[[ -n "$CHANGED" ]] || exit 0
if [[ $CHECK -eq 1 ]]; then
  echo "Check only — nothing was changed." >&2
  exit 0
fi
if [[ $YES -ne 1 ]]; then
  read -r -p "Deploy now? [y/N] " answer </dev/tty
  [[ "$answer" == [yY]* ]] || { echo "Cancelled — nothing was changed." >&2; exit 0; }
fi

# ─── Back up ─────────────────────────────────────────────────────────────────
BK="/root/mission-control-backups/$(date +%Y%m%d-%H%M%S)"
mc_say "Backing up to $BK"
(umask 077; mkdir -p "$BK")
RESTORE="$BK/restore.sh"
{
  echo '#!/usr/bin/env bash'
  echo '# Puts back the files saved before this deploy. Run on the Proxmox host.'
  echo 'set -euo pipefail'
  echo 'cd "$(dirname "${BASH_SOURCE[0]}")"'
} >"$RESTORE"
if [[ -f "$MC_STATE_FILE" ]]; then
  cp -p "$MC_STATE_FILE" "$BK/state.json"
  echo "cp -p state.json '$MC_STATE_FILE'" >>"$RESTORE"
fi
if [[ -d "$MC_SRC_ROOT" ]]; then
  tar -C "$MC_SRC_ROOT" -czf "$BK/src.tar.gz" .
  echo "rm -rf '$MC_SRC_ROOT' && mkdir -p '$MC_SRC_ROOT' && tar -C '$MC_SRC_ROOT' -xzf src.tar.gz" >>"$RESTORE"
fi
for key in ${CHANGED//,/ }; do
  [[ -n "${CT_INFO[$key]:-}" ]] || continue
  IFS='|' read -r unit dir <<<"${CT_INFO[$key]}"
  # Code only: posters, videos and playlists are not touched by a deploy.
  pct exec "${CT_ID[$key]}" -- tar -C "$dir" --exclude=./.venv --exclude=./data --exclude=./media \
    --exclude=__pycache__ -czf - . </dev/null >"$BK/$key.tar.gz"
  tar -tzf "$BK/$key.tar.gz" >/dev/null || mc_die "Backup of $key is unreadable — nothing was changed"
  echo "pct exec ${CT_ID[$key]} -- tar -C $dir -xzf - < $key.tar.gz && pct exec ${CT_ID[$key]} -- systemctl restart $unit" >>"$RESTORE"
done
if in_list "$CHANGED" ha; then
  cp "$TMP/ha.tar.gz" "$BK/ha.tar.gz"
  ha_ssh="ssh -i $MC_HA_KEY -o UserKnownHostsFile=/root/.ssh/mc-ha-known_hosts root@$HA_IP"
  echo "$ha_ssh 'tar -C /config --no-same-owner -xzf -' < ha.tar.gz && $ha_ssh 'ha core restart'" >>"$RESTORE"
fi
if in_list "$CHANGED" scripts && [[ -f /usr/local/sbin/mc-venue-update ]]; then
  cp -p /usr/local/sbin/mc-venue-update "$BK/"
  echo "cp -p mc-venue-update /usr/local/sbin/ && systemctl restart mc-venue-update" >>"$RESTORE"
fi
echo 'echo "Restored."' >>"$RESTORE"

# ─── Apply ───────────────────────────────────────────────────────────────────
FAILED=()
updater --yes --only "$CHANGED" </dev/null || FAILED+=("the updater reported an error (see above)")
(umask 077; cp "$STATE" "$MC_STATE_FILE")

if in_list "$CHANGED" gbn; then
  # The push can leave new files owned by root; the service runs as its own user.
  pct exec "${CT_ID[gbn]}" -- bash -c '
    u=$(systemctl show gbn -p User --value); u=${u:-gbn}
    chown -R "$u:$u" /opt/gbn/data /opt/gbn/media 2>/dev/null || true' </dev/null
fi

# ─── Verify ──────────────────────────────────────────────────────────────────
declare -A CT_PORT=([mcs]=8700 [alleycattv]=80 [gbn]=8100 [net_time]=8720)
for key in ${CHANGED//,/ }; do
  [[ -n "${CT_INFO[$key]:-}" ]] || continue
  url="$(python3 -c 'import json,sys; print((json.load(open(sys.argv[1]))["services"][sys.argv[2]].get("url") or "").rstrip("/"))' "$STATE" "$key")"
  if [[ -z "$url" ]]; then
    ip="$(pct exec "${CT_ID[$key]}" -- hostname -I </dev/null | awk '{print $1}')"
    url="http://${ip}:${CT_PORT[$key]}"
  fi
  ok=0
  for _ in $(seq 1 20); do
    if curl -fs -m 3 -o /dev/null "$url/health"; then ok=1; break; fi
    sleep 2
  done
  if [[ $ok -eq 1 ]]; then mc_say "$key answers at $url"
  else FAILED+=("$key does not answer at $url/health"); fi
done

if in_list "$CHANGED" ha; then
  if [[ $HA_RESTART -eq 1 && $NO_RESTART -eq 0 ]]; then
    mc_say "Checking the Home Assistant configuration"
    if [[ ${#FAILED[@]} -gt 0 ]]; then
      FAILED+=("Home Assistant was not restarted because of the errors above")
    elif mc_ha_ssh "$HA_IP" "ha core check" </dev/null; then
      mc_say "Restarting Home Assistant"
      mc_ha_ssh "$HA_IP" "ha core restart" </dev/null || FAILED+=("the Home Assistant restart command failed")
      sleep 5
    else
      FAILED+=("Home Assistant's configuration check failed, so it was not restarted")
    fi
  fi

  base=""
  for _ in $(seq 1 60); do
    for cand in "http://${HA_IP}:8123" "http://${HA_IP}"; do
      if curl -fs -m 3 -o /dev/null "$cand/manifest.json"; then base="$cand"; break 2; fi
    done
    sleep 5
  done
  if [[ -z "$base" ]]; then
    FAILED+=("Home Assistant's web page did not come back within 5 minutes")
  else
    bad=0 total=0
    for f in "$ROOT"/{Apps,Libraries}/*/HA_Component/www/*/*.js; do
      [[ -f "$f" ]] || continue
      total=$((total + 1))
      rel="$(basename "$(dirname "$f")")/$(basename "$f")"
      curl -fs -m 15 "$base/local/$rel" | cmp -s - "$f" || { bad=1; FAILED+=("Home Assistant is not serving the new $rel"); }
    done
    [[ $bad -eq 1 ]] || mc_say "Home Assistant is up at $base and serving all $total new panel files"
  fi
fi

if [[ ${#FAILED[@]} -gt 0 ]]; then
  printf '\nDEPLOY FINISHED WITH PROBLEMS:\n' >&2
  printf '  - %s\n' "${FAILED[@]}" >&2
  printf '\nTo undo it, on the Proxmox host:  bash %s\n' "$RESTORE" >&2
  exit 1
fi
printf '\nDeployed %s.\nBrowsers keep old panels for up to 31 days: press Ctrl+Shift+R on each one.\nTo undo it, on the Proxmox host:  bash %s\n' "$RELEASE" "$RESTORE" >&2
