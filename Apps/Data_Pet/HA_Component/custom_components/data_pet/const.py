"""Constants for the DataPet integration."""
from __future__ import annotations

from datetime import timedelta

DOMAIN = "data_pet"

# Core Configurator key (preferred source of URL + admin token when present).
KEY_DATA_PET = "data_pet"
KEY_MCS = "master_control_server"
EXTRA_TOKEN = "token"

# Config-entry fallbacks while the key is not in the Core Configurator catalog.
CONF_URL = "url"
CONF_TOKEN = "token"

WS_HEALTH = f"{DOMAIN}/health"
WS_SUMMARY = f"{DOMAIN}/summary"
WS_LOOKUP = f"{DOMAIN}/lookup"
WS_PLAYERS = f"{DOMAIN}/players"
WS_DELETE = f"{DOMAIN}/delete_creature"
WS_RULESETS = f"{DOMAIN}/rulesets"
WS_RULESET_COPY = f"{DOMAIN}/ruleset_copy"
WS_RULESET_RELOAD = f"{DOMAIN}/ruleset_reload"
WS_REPORT = f"{DOMAIN}/report"

CARD_URL = "/data_pet_static/data-pet-card.js"
SCAN_INTERVAL = timedelta(seconds=60)
