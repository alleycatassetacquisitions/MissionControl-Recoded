"""Constants for Galactic Bounty Network HA integration."""

DOMAIN = "gbn"
KEY_GBN = "gbn"

# Fired once per refresh that finds new posters in the active Event:
# {"event_id": str, "count": int, "posters": [{"id", "player_id", "name", "role"}]}
EVENT_POSTER_CREATED = f"{DOMAIN}_poster_created"

POSTERS_UNIQUE_ID = f"{DOMAIN}_posters"
POSTERS_ENTITY_ID = f"sensor.{DOMAIN}_posters"

# Fired by Game Master (game_master/const.py EVENT_ACTIVE_CHANGED).
EVENT_ACTIVE_CHANGED = "game_master_active_event_changed"
