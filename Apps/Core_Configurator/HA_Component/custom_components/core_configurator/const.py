"""Constants for Core Configurator — source of truth for URLs and auth."""

DOMAIN = "core_configurator"
EVENT_UPDATED = f"{DOMAIN}_updated"

# Stable keys other integrations and panels look up. Do not rename.
KEY_MASTER_CONTROL_SERVER = "master_control_server"
KEY_CENTRAL_PRIMARY = "central_primary"
KEY_CENTRAL_SECONDARY = "central_secondary"
KEY_ALLEYCATTV = "alleycattv"
KEY_GBN = "gbn"
KEY_PROXMOX = "proxmox"
KEY_RTSP = "rtsp"
KEY_NET_TIME = "net_time"
KEY_VENUE_UPDATER = "venue_updater"

# Extra field keys stored under a service entry's ``extra`` dict.
EXTRA_TOKEN = "token"
EXTRA_NODE = "node"
EXTRA_TOKEN_ID = "token_id"
EXTRA_TOKEN_SECRET = "token_secret"
EXTRA_LABEL = "label"
EXTRA_ENABLED = "enabled"

# YAML / config-flow fields that seed extras.
YAML_MCS_TOKEN = "master_control_server_token"
YAML_NET_TIME_TOKEN = "net_time_token"
YAML_VENUE_UPDATER_TOKEN = "venue_updater_token"
YAML_PROXMOX_TOKEN_ID = "proxmox_token_id"
YAML_PROXMOX_TOKEN_SECRET = "proxmox_token_secret"
YAML_RTSP_LABEL = "rtsp_label"
YAML_RTSP_ENABLED = "rtsp_enabled"

SERVICE_CATALOG = (
    {
        "key": KEY_MASTER_CONTROL_SERVER,
        "label": "Master Control Server",
        "hint": "LAN address + API token — the only Central HTTP adapter (Proxmox companion)",
        "apps": ["Registration"],
        "placeholder": "http://192.168.1.10:8700",
        "extra_fields": (
            {
                "key": EXTRA_TOKEN,
                "label": "API token",
                "placeholder": "same value as MCS_API_TOKEN on the LXC",
                "sensitive": True,
            },
        ),
    },
    {
        "key": KEY_CENTRAL_PRIMARY,
        "label": "Central Server · online",
        "hint": "Read by Master Control Server — cloud / DigitalOcean player API",
        "apps": ["Master Control Server"],
        "placeholder": "https://alleycat-dl83g.ondigitalocean.app",
    },
    {
        "key": KEY_CENTRAL_SECONDARY,
        "label": "Central Server · local",
        "hint": "Read by Master Control Server — LAN player API fallback",
        "apps": ["Master Control Server"],
        "placeholder": "http://192.168.1.234:8090",
    },
    {
        "key": KEY_ALLEYCATTV,
        "label": "AlleycatTV streaming server",
        "hint": "Content API and media",
        "apps": ["AlleycatTV", "Content Manager", "Data Node Nexus"],
        "placeholder": "http://headless-alleycat-streaming-server.local",
    },
    {
        "key": KEY_GBN,
        "label": "Galactic Bounty Network",
        "hint": "Poster capture and display server",
        "apps": ["GBN", "Registration posters"],
        "placeholder": "http://192.168.1.206:8100",
    },
    {
        "key": KEY_PROXMOX,
        "label": "Proxmox",
        "hint": "Hypervisor API — Bug Buster console reads URL/node/token from here; "
        "Core Configurator one-shots HA Core Proxmox VE monitoring when credentials are set",
        "apps": ["Bug Buster"],
        "placeholder": "https://192.168.1.1:8006",
        "extra_fields": (
            {"key": EXTRA_NODE, "label": "Node name", "placeholder": "pve"},
            {
                "key": EXTRA_TOKEN_ID,
                "label": "API token ID",
                "placeholder": "hass@pve!missioncontrol",
                "sensitive": False,
            },
            {
                "key": EXTRA_TOKEN_SECRET,
                "label": "API token secret",
                "placeholder": "uuid from Proxmox API Tokens dialog",
                "sensitive": True,
            },
        ),
    },
    {
        "key": KEY_RTSP,
        "label": "Live RTSP",
        "hint": "Camera / encoder stream for AlleycatTV live interrupt — not the content server",
        "apps": ["AlleycatTV"],
        "placeholder": "rtsp://192.168.1.50:554/stream1",
        "extra_fields": (
            {
                "key": EXTRA_LABEL,
                "label": "Display label",
                "placeholder": "Live RTSP",
            },
            {
                "key": EXTRA_ENABLED,
                "label": "Enabled",
                "placeholder": "true",
                "type": "checkbox",
            },
        ),
    },
    {
        "key": KEY_NET_TIME,
        "label": "Net Time",
        "hint": "LAN NTP authority — Attempt Online Sync, timezone, Offline Sync (manual date/time)",
        "apps": ["Net Time", "FDN / PDN SNTP"],
        "placeholder": "http://192.168.1.203:8720",
        "extra_fields": (
            {
                "key": EXTRA_TOKEN,
                "label": "API token",
                "placeholder": "same value as NET_TIME_API_TOKEN on the LXC",
                "sensitive": True,
            },
        ),
    },
    {
        "key": KEY_VENUE_UPDATER,
        "label": "Venue updates",
        "hint": "Checks for and installs Mission Control updates (agent on the Proxmox host, port 8722)",
        "apps": ["Venue installer"],
        "placeholder": "http://192.168.1.1:8722",
        "extra_fields": (
            {
                "key": EXTRA_TOKEN,
                "label": "API token",
                "placeholder": "same value as VENUE_UPDATER_TOKEN on the Proxmox host",
                "sensitive": True,
            },
        ),
    },
)

# Keys accepted from YAML import. URLs and tokens both seed here once.
YAML_KEYS = (
    KEY_MASTER_CONTROL_SERVER,
    YAML_MCS_TOKEN,
    KEY_CENTRAL_PRIMARY,
    KEY_CENTRAL_SECONDARY,
    KEY_ALLEYCATTV,
    KEY_GBN,
    KEY_PROXMOX,
    "proxmox_node",
    YAML_PROXMOX_TOKEN_ID,
    YAML_PROXMOX_TOKEN_SECRET,
    KEY_RTSP,
    YAML_RTSP_LABEL,
    YAML_RTSP_ENABLED,
    KEY_NET_TIME,
    YAML_NET_TIME_TOKEN,
    KEY_VENUE_UPDATER,
    YAML_VENUE_UPDATER_TOKEN,
)
