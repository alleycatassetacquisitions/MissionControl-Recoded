"""Constants for Neon Grid."""
from __future__ import annotations

from typing import Any

DOMAIN = "neon_grid"
STORAGE_KEY = f"{DOMAIN}.settings"
STORAGE_VERSION = 1
SIGNAL_UPDATED = f"{DOMAIN}_updated"

# --- Modes -------------------------------------------------------------------
MODE_MANUAL = "manual"  # Neon Grid touches nothing
MODE_OFF = "off"
MODE_STANDBY = "standby"
MODE_NORMAL = "normal"
MODE_POSTER = "poster"
MODE_GAME = "game"
MODES = [MODE_MANUAL, MODE_OFF, MODE_STANDBY, MODE_NORMAL, MODE_POSTER, MODE_GAME]
LOOK_MODES = [MODE_STANDBY, MODE_NORMAL, MODE_POSTER, MODE_GAME]
# The curtain shows the poster count in these.
POSTER_COUNT_MODES = (MODE_POSTER, MODE_GAME)

MODE_UNIQUE_ID = f"{DOMAIN}_mode"
MODE_ENTITY_ID = f"select.{DOMAIN}_mode"

# --- Services and websocket ----------------------------------------------------
SERVICE_SET_MODE = "set_mode"
SERVICE_PLAY_CUE = "play_cue"
SERVICE_REHEARSE = "rehearse_midnight"

WS_GET_STATE = f"{DOMAIN}/get_state"
WS_SAVE_LOOK = f"{DOMAIN}/save_look"
WS_SAVE_CUE = f"{DOMAIN}/save_cue"
WS_DELETE_CUE = f"{DOMAIN}/delete_cue"
WS_SAVE_CURTAIN = f"{DOMAIN}/save_curtain"
WS_FIND_CURTAIN = f"{DOMAIN}/find_curtain"
WS_SET_BRIGHTNESS = f"{DOMAIN}/set_brightness"
WS_SET_FOLLOW = f"{DOMAIN}/set_follow"

# --- Facts other apps announce ---------------------------------------------------
# gbn/const.py EVENT_POSTER_CREATED, POSTERS_UNIQUE_ID, POSTERS_ENTITY_ID
EVENT_POSTER_CREATED = "gbn_poster_created"
GBN_DOMAIN = "gbn"
POSTERS_UNIQUE_ID = "gbn_posters"
POSTERS_ENTITY_ID = "sensor.gbn_posters"
# game_master/const.py EVENT_SCORING_CHANGED
EVENT_SCORING_CHANGED = "game_master_scoring_changed"

# --- Cues with a built-in trigger ------------------------------------------------
CUE_POSTER = "poster_created"
CUE_GAME_LIVE = "game_live"
CUE_GAME_OVER = "game_over"
BUILTIN_CUES = (CUE_POSTER, CUE_GAME_LIVE, CUE_GAME_OVER)


def _look(effect: str, color: tuple[int, int, int], brightness: int) -> dict[str, Any]:
    return {
        "preset": "",
        "effect": effect,
        "palette": "",
        "color": list(color),
        "brightness": brightness,
    }


CYAN, MAGENTA, WHITE = (0, 229, 255), (255, 43, 214), (255, 255, 255)

DEFAULTS: dict[str, Any] = {
    "mode": MODE_MANUAL,
    "brightness": 100,
    "curtain": {
        "ip": "",
        "enabled": False,
        "full_at": 15,
        "brightness": 100,
        "midnight_show": False,
    },
    "looks": {
        MODE_STANDBY: _look("Breathe", CYAN, 20),
        MODE_NORMAL: _look("Rainbow", CYAN, 60),
        MODE_POSTER: _look("Breathe", MAGENTA, 60),
        MODE_GAME: _look("Chase", CYAN, 80),
    },
    "cues": {
        CUE_POSTER: {
            "name": "Poster created",
            "modes": [MODE_POSTER, MODE_GAME],
            "seconds": 6,
            "curtain": True,
            "look": _look("Chase", WHITE, 100),
        },
        CUE_GAME_LIVE: {
            "name": "Game live",
            "modes": [MODE_GAME],
            "seconds": 8,
            "curtain": True,
            "look": _look("Chase", CYAN, 100),
        },
        CUE_GAME_OVER: {
            "name": "Game over",
            "modes": [MODE_GAME],
            "seconds": 8,
            "curtain": True,
            "look": _look("Breathe", MAGENTA, 100),
        },
    },
    # Device ids of WLED controllers that modes and cues leave alone.
    "unfollowed": [],
}
