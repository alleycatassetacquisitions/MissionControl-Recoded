"""Constants for the Data Node Nexus integration."""
from __future__ import annotations

DOMAIN = "data_node_nexus"

# MQTT fabric kind — topics are mc/dnn/...
MQTT_KIND = "dnn"

# Relay Data Nodes report on their own kind — topics are mc/rdn/...
MQTT_KIND_RDN = "rdn"

# Linking Data Nodes (registration stations) run the RDN firmware and join the RDN
# tree, but are their own device — topics are mc/ldn/...
MQTT_KIND_LDN = "ldn"

# Kinds that send RdnStatus reports and take a retained RdnConfig. A node id is used
# once across them, because they share one tree.
TREE_KINDS = (MQTT_KIND_RDN, MQTT_KIND_LDN)

# RdnStatus fields shown on the presence entity: identity and tree position,
# which rarely change. Counters stay on the websocket (see fabric.py).
RDN_ENTITY_ATTRIBUTES = (
    "firmware",
    "mac",
    "role",
    "wired",
    "has_route",
    "depth",
    "parent_id",
    "path",
)

WS_GET_DEVICES = f"{DOMAIN}/get_devices"
WS_SET_RDN_CONFIG = f"{DOMAIN}/set_rdn_config"

# Settings, labels and the last config published to each node, one store per kind.
RDN_CONFIG_STORE = f"{DOMAIN}.rdn_config"
LDN_CONFIG_STORE = f"{DOMAIN}.ldn_config"
RDN_CONFIG_STORE_VERSION = 1

# Where the automatic config values come from. Core Configurator is a
# dependency; Game Master is optional, so its strings are repeated here.
KEY_NET_TIME = "net_time"
CORE_CONFIGURATOR_UPDATED = "core_configurator_updated"
GAME_MASTER_DOMAIN = "game_master"
GAME_MASTER_ACTIVE_EVENT_ID = "active_event_id"
GAME_MASTER_ACTIVE_CHANGED = "game_master_active_event_changed"

# Role stamps for page payloads (derived display aliases — Central SoT is team_name).
ROLES = ("hunter", "bounty", "unassigned")
NEOCORPS = ("freelancer", "helix", "endline", "reboot")
