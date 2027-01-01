#!/bin/bash
# Gets a Pi back on the network when its Wi-Fi gets stuck.
# Once a minute it pings the router and the MQTT broker. If neither answers:
#   3 minutes: reconnect Wi-Fi    6 minutes: turn the radio off and on
#   10 minutes: restart the Pi, at most once every 6 hours
# A Pi with no Wi-Fi set up is left alone.
# Installed by install.sh. Logs: journalctl -u wifi-watchdog
INTERVAL="${INTERVAL:-60}"
REBOOT_GAP=21600
STAMP=/var/lib/wifi-watchdog/last-reboot
BROKER="$(sed -n 's/^ALLEYCATV_MQTT=//p' /etc/alleycattv.env 2>/dev/null | tr -d "\"'\r")"
gateway=""
fails=0

run() { if [ -n "$DRY_RUN" ]; then echo "dry run: $*"; else "$@"; fi; }

online() {
  local route host
  route="$(ip -4 route show default | awk '{print $3; exit}')"
  [ -n "$route" ] && gateway="$route"  # remembered, because the route goes when Wi-Fi does
  for host in ${TARGETS:-$gateway $BROKER}; do
    ping -c 2 -W 3 -q "$host" >/dev/null 2>&1 && return 0
  done
  return 1
}

details() {
  echo "state: $(nmcli -t -f DEVICE,STATE,CONNECTION device | grep '^wlan0' )"
  echo "signal: $(tail -1 /proc/net/wireless)"
  echo "address: $(ip -4 -br addr show wlan0)"
  dmesg --ctime 2>/dev/null | grep -iE 'brcm|wlan0|mmc1' | tail -5
}

wifi_profile() { nmcli -t -f UUID,TYPE connection show | awk -F: '$2=="802-11-wireless"{print $1; exit}'; }

reconnect() {
  run timeout 60 nmcli -w 45 connection up uuid "$(wifi_profile)" ifname wlan0
}

restart_pi() {
  local now last
  now=$(date +%s); last=$(cat "$STAMP" 2>/dev/null || echo 0)
  if [ $((now - last)) -ge 0 ] && [ $((now - last)) -lt $REBOOT_GAP ]; then
    echo "already restarted in the last 6 hours; trying Wi-Fi again instead"
    reconnect
    return
  fi
  [ -n "$DRY_RUN" ] || { mkdir -p "${STAMP%/*}"; echo "$now" > "$STAMP"; sync; }
  run systemctl reboot
}

echo "watching ${TARGETS:-the router and ${BROKER:-no broker}}"
while true; do
  if online; then
    [ $fails -gt 0 ] && echo "network is back after $fails failed checks"
    fails=0
  else
    fails=$((fails + 1))
    echo "no network, check $fails"
    if [ -z "$(wifi_profile)" ]; then
      echo "no Wi-Fi is set up, so there is nothing to reconnect"
      sleep "$INTERVAL"
      continue
    fi
    case $fails in
      1) details ;;
      3) echo "reconnecting Wi-Fi"; details; reconnect ;;
      6) echo "turning the Wi-Fi radio off and on"; run nmcli radio wifi off; sleep 3; run nmcli radio wifi on ;;
      10) echo "restarting the Pi"; details; restart_pi; fails=0 ;;
    esac
  fi
  sleep "$INTERVAL"
done
