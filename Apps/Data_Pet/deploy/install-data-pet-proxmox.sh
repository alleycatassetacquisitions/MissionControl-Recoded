#!/usr/bin/env bash
# Create (or update) a DataPet LXC on this Proxmox node.
#
# DataPet is the creature server for the Data Node family (FastAPI, protobuf).
# Laid out like Net Time / MCS: /opt/data_pet/, systemd unit data-pet, env tokens.
#
# DataPet is not in the public MissionControl repo, so this script ships the
# code from a local copy (DATA_PET_SRC, default: ../Server_Component next to
# this script). Copy Apps/Data_Pet/ to the Proxmox host first, e.g.:
#   scp -r Apps/Data_Pet root@<proxmox>:/root/data_pet-src
#   bash /root/data_pet-src/deploy/install-data-pet-proxmox.sh
#
# Update an existing CT (code only; tokens, DB and live rulesets are kept):
#   UPDATE_CTID=140 bash install-data-pet-proxmox.sh
#
# Optional environment overrides:
#   CTID=140 STORAGE=local-lvm TEMPLATE_STORAGE=local BRIDGE=vmbr0
#   CORES=1 MEMORY_MB=512 DISK_SIZE=4 START_CT=1
#   DATA_PET_PORT=8730 DATA_PET_API_TOKEN=... DATA_PET_DEVICE_TOKEN=...
#   DATA_PET_TIMEZONE=America/Los_Angeles   (when an event has hours but no timezone)
#   NET_TIME_HOST=192.168.1.203              (clock check against Net Time over SNTP)
#   ROOT_PASSWORD=alleycat TEMPLATE=ubuntu-24.04-standard SKIP_CONFIRM=0
# CTID is optional. If omitted (or already in use), the next free ID is used.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REQUESTED_CTID="${CTID:-}"
UPDATE_CTID="${UPDATE_CTID:-}"
CT_NAME="${CT_NAME:-Data-Pet}"
HOSTNAME_DP="${HOSTNAME_DATA_PET:-data-pet}"
STORAGE="${STORAGE:-local-lvm}"
TEMPLATE_STORAGE="${TEMPLATE_STORAGE:-local}"
BRIDGE="${BRIDGE:-vmbr0}"
CORES="${CORES:-1}"
MEMORY_MB="${MEMORY_MB:-512}"
DISK_SIZE="${DISK_SIZE:-4}"
START_CT="${START_CT:-1}"
DATA_PET_PORT="${DATA_PET_PORT:-8730}"
DATA_PET_API_TOKEN="${DATA_PET_API_TOKEN:-}"
DATA_PET_DEVICE_TOKEN="${DATA_PET_DEVICE_TOKEN:-}"
DATA_PET_TIMEZONE="${DATA_PET_TIMEZONE:-UTC}"
DATA_PET_SRC="${DATA_PET_SRC:-$SCRIPT_DIR/../Server_Component}"
NET_TIME_HOST="${NET_TIME_HOST:-}"
TEMPLATE_PREFIX="${TEMPLATE:-ubuntu-24.04-standard}"
ROOT_PASSWORD="${ROOT_PASSWORD:-alleycat}"
SKIP_CONFIRM="${SKIP_CONFIRM:-0}"

say() { printf '\n==> %s\n' "$*" >&2; }
die() { printf '\nERROR: %s\n' "$*" >&2; exit 1; }

require_proxmox() {
  command -v pct >/dev/null 2>&1 || die "pct not found. Run this on the Proxmox node shell, not inside a guest."
  command -v pveam >/dev/null 2>&1 || die "pveam not found. This does not look like a Proxmox host."
  command -v pvesm >/dev/null 2>&1 || die "pvesm not found. This does not look like a Proxmox host."
}

ctid_in_use() {
  pct status "$1" >/dev/null 2>&1 && return 0
  if command -v qm >/dev/null 2>&1; then
    qm status "$1" >/dev/null 2>&1 && return 0
  fi
  return 1
}

choose_ctid() {
  if [[ -n "$REQUESTED_CTID" ]] && ! ctid_in_use "$REQUESTED_CTID"; then
    printf '%s' "$REQUESTED_CTID"
    return 0
  fi
  [[ -n "$REQUESTED_CTID" ]] && say "CTID $REQUESTED_CTID is already in use; choosing the next free ID"
  local id=""
  command -v pvesh >/dev/null 2>&1 && id="$(pvesh get /cluster/nextid 2>/dev/null | tr -d '[:space:]' || true)"
  if [[ ! "$id" =~ ^[0-9]+$ ]] || ctid_in_use "$id"; then
    id=100
    while ctid_in_use "$id"; do id=$((id + 1)); done
  fi
  printf '%s' "$id"
}

generate_token() {
  if command -v openssl >/dev/null 2>&1; then openssl rand -hex 24
  else head -c 32 /dev/urandom | od -An -tx1 | tr -d ' \n'; fi
}

resolve_template() {
  local match
  say "Looking for template matching '${TEMPLATE_PREFIX}' on ${TEMPLATE_STORAGE}"
  match="$(pveam list "$TEMPLATE_STORAGE" 2>/dev/null | awk 'NR>1 {print $1}' | grep -F "${TEMPLATE_PREFIX}" | head -1 || true)"
  if [[ -n "$match" ]]; then printf '%s' "$match"; return 0; fi
  say "Template not cached — downloading"
  pveam update >/dev/null || true
  match="$(pveam available --section system 2>/dev/null | awk '{print $2}' | grep -F "${TEMPLATE_PREFIX}" | head -1 || true)"
  [[ -n "$match" ]] || die "No template matching '${TEMPLATE_PREFIX}'. Set TEMPLATE= or pre-stage with pveam download."
  pveam download "$TEMPLATE_STORAGE" "$match" >&2 || die "pveam download failed for $match"
  printf '%s:vztmpl/%s' "$TEMPLATE_STORAGE" "$match"
}

wait_for_network() {
  local i ip
  for i in $(seq 1 30); do
    ip="$(pct exec "$CTID" -- bash -c "hostname -I 2>/dev/null | awk '{print \$1}'" 2>/dev/null | tr -d '[:space:]' || true)"
    if [[ -n "$ip" ]]; then printf '%s' "$ip"; return 0; fi
    sleep 2
  done
  return 1
}

push_code() {
  [[ -f "$DATA_PET_SRC/pyproject.toml" && -d "$DATA_PET_SRC/data_pet" ]] \
    || die "DATA_PET_SRC does not look like Apps/Data_Pet/Server_Component: $DATA_PET_SRC"
  say "Copying DataPet from $DATA_PET_SRC"
  pct exec "$CTID" -- mkdir -p /opt/data_pet
  tar -C "$DATA_PET_SRC" --exclude='.venv' --exclude='__pycache__' --exclude='*.pyc' \
      --exclude='.pytest_cache' --exclude='tests' -cf - . \
    | pct exec "$CTID" -- tar -C /opt/data_pet --no-same-owner -xf -
  pct exec "$CTID" -- bash -lc '
    set -euo pipefail
    cd /opt/data_pet
    [[ -x .venv/bin/pip ]] || python3 -m venv .venv
    .venv/bin/pip install -q --upgrade pip
    .venv/bin/pip install -q -e .
    # Live rulesets are tuned on site: seed missing files only, never overwrite.
    mkdir -p /opt/data_pet/rulesets-live /opt/data_pet/backups
    cp -n /opt/data_pet/rulesets/*.yaml /opt/data_pet/rulesets-live/ 2>/dev/null || true
  '
}

install_units() {
  pct exec "$CTID" -- bash -lc "cat > /etc/systemd/system/data-pet.service <<'UNIT'
[Unit]
Description=DataPet creature server
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
WorkingDirectory=/opt/data_pet
EnvironmentFile=/etc/data_pet.env
ExecStart=/opt/data_pet/.venv/bin/uvicorn data_pet.main:app --host 0.0.0.0 --port ${DATA_PET_PORT}
Restart=on-failure
RestartSec=3

[Install]
WantedBy=multi-user.target
UNIT
cat > /etc/systemd/system/data-pet-backup.service <<'UNIT'
[Unit]
Description=DataPet nightly SQLite backup

[Service]
Type=oneshot
EnvironmentFile=/etc/data_pet.env
ExecStart=/opt/data_pet/.venv/bin/python -m data_pet.backup backup --db /opt/data_pet/data_pet.db --dir /opt/data_pet/backups --keep 14
UNIT
cat > /etc/systemd/system/data-pet-backup.timer <<'UNIT'
[Unit]
Description=DataPet nightly SQLite backup

[Timer]
OnCalendar=*-*-* 04:15:00
Persistent=true

[Install]
WantedBy=timers.target
UNIT"
}

write_env() {
  pct exec "$CTID" -- bash -lc "
    set -euo pipefail
    umask 077
    cat > /etc/data_pet.env <<EOF
DATA_PET_API_TOKEN=${DATA_PET_API_TOKEN}
DATA_PET_DEVICE_TOKEN=${DATA_PET_DEVICE_TOKEN}
DATA_PET_DB=/opt/data_pet/data_pet.db
DATA_PET_RULESETS=/opt/data_pet/rulesets-live
DATA_PET_CONFIG=/opt/data_pet/server_config.bin
DATA_PET_TIMEZONE=${DATA_PET_TIMEZONE}
DATA_PET_NO_SCHEDULE=wall_clock
EOF
  "
}

restart_and_check() {
  pct exec "$CTID" -- bash -lc '
    systemctl daemon-reload
    systemctl enable data-pet data-pet-backup.timer >/dev/null
    systemctl restart data-pet
    systemctl start data-pet-backup.timer
  '
  say "Checking /health (protobuf)"
  local i
  for i in $(seq 1 15); do
    if pct exec "$CTID" -- curl -fsS -o /dev/null "http://127.0.0.1:${DATA_PET_PORT}/health"; then
      say "DataPet health check OK"
      break
    fi
    sleep 1
  done
  if [[ -n "$NET_TIME_HOST" ]]; then
    say "Clock check against Net Time ($NET_TIME_HOST)"
    pct exec "$CTID" -- /opt/data_pet/.venv/bin/python -m data_pet.clock_check "$NET_TIME_HOST" \
      || say "WARNING: clock does not match Net Time. Event hours are counted on this clock (fix host NTP)."
  else
    say "Skipping clock check (set NET_TIME_HOST=<Net Time IP> to verify the clock matches Net Time)"
  fi
}

# ---------------------------------------------------------------------------
# Main
# ---------------------------------------------------------------------------

require_proxmox

if [[ -n "$UPDATE_CTID" ]]; then
  CTID="$UPDATE_CTID"
  pct status "$CTID" >/dev/null 2>&1 || die "CT $CTID not found"
  push_code
  install_units
  restart_and_check
  say "Updated CT $CTID. Tokens, data_pet.db and rulesets-live were left as they were."
  exit 0
fi

storage_exists() { pvesm status --storage "$1" >/dev/null 2>&1; }
storage_exists "$STORAGE" || die "Storage '$STORAGE' was not found."
storage_exists "$TEMPLATE_STORAGE" || die "Template storage '$TEMPLATE_STORAGE' was not found."
[[ -d "$DATA_PET_SRC/data_pet" ]] || die "DATA_PET_SRC not found: $DATA_PET_SRC"

CTID="$(choose_ctid)"
TEMPLATE_REF="$(resolve_template | tr -d '\r')"
[[ -n "$DATA_PET_API_TOKEN" ]] || DATA_PET_API_TOKEN="$(generate_token)"
[[ -n "$DATA_PET_DEVICE_TOKEN" ]] || DATA_PET_DEVICE_TOKEN="$(generate_token)"

cat <<EOF

This will create a DataPet LXC on this Proxmox node:

  CTID            $CTID
  Name            $CT_NAME
  Hostname        $HOSTNAME_DP
  Template        $TEMPLATE_REF
  Privileged      no
  CPU / Memory    ${CORES} cores / ${MEMORY_MB} MiB
  Disk            ${DISK_SIZE}G on ${STORAGE}
  Bridge          ${BRIDGE}
  API port        ${DATA_PET_PORT}
  Source          ${DATA_PET_SRC}

EOF
if [[ "$SKIP_CONFIRM" != "1" ]]; then
  say "Starting in 5 seconds. Press Ctrl-C to cancel."
  sleep 5
fi

say "Creating CT $CTID ($CT_NAME)"
pct create "$CTID" "$TEMPLATE_REF" \
  --hostname "$HOSTNAME_DP" \
  --memory "$MEMORY_MB" \
  --cores "$CORES" \
  --net0 "name=eth0,bridge=${BRIDGE},ip=dhcp" \
  --storage "$STORAGE" \
  --rootfs "${STORAGE}:${DISK_SIZE}" \
  --unprivileged 1 \
  --features nesting=1 \
  --onboot 1 \
  --ostype ubuntu \
  --password "$ROOT_PASSWORD" \
  --description "Mission Control — DataPet"

say "Starting CT $CTID"
pct start "$CTID"
sleep 2
echo "root:${ROOT_PASSWORD}" | pct exec "$CTID" -- chpasswd
say "Waiting for network"
CT_IP="$(wait_for_network)" || die "CT started but no IP yet. Check DHCP on ${BRIDGE}, then: pct enter ${CTID}"

say "Installing Python inside CT $CTID"
pct exec "$CTID" -- bash -lc '
  set -euo pipefail
  export DEBIAN_FRONTEND=noninteractive
  apt-get update -qq
  apt-get install -y -qq python3 python3-pip python3-venv ca-certificates curl
'
push_code
install_units
write_env
restart_and_check

cat <<EOF

Done. CT $CTID ($CT_NAME) is ready at http://${CT_IP}:${DATA_PET_PORT}

  Home Assistant (DataPet integration setup form, or Core Configurator key data_pet):
    URL:          http://${CT_IP}:${DATA_PET_PORT}
    Admin token:  ${DATA_PET_API_TOKEN}

  FDN firmware build (device token):
    DATA_PET_DEVICE_TOKEN=${DATA_PET_DEVICE_TOKEN}

  The HA integration pushes the MCS URL + token to DataPet automatically.

Quick checks (from the Proxmox host):
  pct exec ${CTID} -- systemctl status data-pet
  pct exec ${CTID} -- systemctl list-timers data-pet-backup.timer
  pct exec ${CTID} -- /opt/data_pet/.venv/bin/python -m data_pet.backup backup
Restore a backup:
  pct exec ${CTID} -- systemctl stop data-pet
  pct exec ${CTID} -- /opt/data_pet/.venv/bin/python -m data_pet.backup restore /opt/data_pet/backups/<file>.db
  pct exec ${CTID} -- systemctl start data-pet
EOF
