"""Constants for the Data Node Nexus integration."""
from __future__ import annotations

DOMAIN = "data_node_nexus"

# MQTT fabric kind — topics are mc/dnn/...
MQTT_KIND = "dnn"

# Relay Data Nodes report on their own kind — topics are mc/rdn/...
MQTT_KIND_RDN = "rdn"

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

# Role stamps for page payloads (derived display aliases — Central SoT is team_name).
ROLES = ("hunter", "bounty", "unassigned")
NEOCORPS = ("freelancer", "helix", "endline", "reboot")
