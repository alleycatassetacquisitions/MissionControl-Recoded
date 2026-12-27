"""Constants for the Registration integration."""
from __future__ import annotations

from datetime import timedelta

DOMAIN = "registration"

# Core Configurator service key for MCS — other integrations use this too.
KEY_MCS = "master_control_server"

# GBN poster server — still referenced by _push_central_config peer snapshot.
KEY_GBN = "gbn"

# Extra field on the MCS service key that holds the Bearer token.
EXTRA_MCS_TOKEN = "token"

# Core Configurator keys that MCS reads from HA.
KEY_CENTRAL_PRIMARY = "central_primary"
KEY_CENTRAL_SECONDARY = "central_secondary"
KEY_ALLEYCATTV = "alleycattv"
KEY_NET_TIME = "net_time"
KEY_PROXMOX = "proxmox"

UPDATE_INTERVAL = timedelta(seconds=60)

WS_GET_ROSTER = f"{DOMAIN}/get_roster"
WS_SUBSCRIBE_ROSTER = f"{DOMAIN}/subscribe_roster"
# Dispatcher signal: the coordinator refreshed the roster from MCS.
SIGNAL_ROSTER_CHANGED = f"{DOMAIN}_roster_changed"
WS_GET_ACTIVE_EVENT = f"{DOMAIN}/get_active_event"
WS_GET_TEAMS = f"{DOMAIN}/get_teams"
WS_GET_AFFILIATION_CATALOG = f"{DOMAIN}/get_affiliation_catalog"

# Registration stations (LDNs) — topics are mc/ldn/... Data Node Nexus owns the
# device itself; Registration owns what it scans and writes.
MQTT_KIND_LDN = "ldn"
WS_SUBSCRIBE_STATIONS = f"{DOMAIN}/subscribe_stations"
WS_START_SESSION = f"{DOMAIN}/start_session"
WS_END_SESSION = f"{DOMAIN}/end_session"
WS_ASSIGN_STATION = f"{DOMAIN}/assign_station"
WS_WRITE_BAND = f"{DOMAIN}/write_band"
WS_CLEAR_BAND = f"{DOMAIN}/clear_band"
WS_CREATE_AND_WRITE = f"{DOMAIN}/create_and_write"
SESSION_LABEL_MAX = 32
SESSION_STORE = f"{DOMAIN}.sessions"
SESSION_STORE_VERSION = 1
# Dispatcher signal: stations, sessions or a desk's band changed.
SIGNAL_STATIONS_CHANGED = f"{DOMAIN}_stations_changed"
# A station takes about a second for a band and up to 3 for a PDN; the rest is
# network.
WRITE_TIMEOUT_S = 10
# The station's limit for the player it puts on a PDN.
PDN_PLAYER_MAX_BYTES = 1024

# hass.data keys (under DOMAIN)
STATIONS_KEY = "stations"
# Event-keyed affiliation catalog: {event_id, categories:[...]} — not MCS durable.
AFFILIATION_CATALOG_KEY = "affiliation_catalog"

# Mission Control desk / device display limit (Central allows more).
PLAYER_NAME_MAX_LEN = 32
