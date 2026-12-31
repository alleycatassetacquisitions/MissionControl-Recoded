# Neon Grid

LED lighting for the venue: WLED light strips and the Govee H70B1 curtain. The operator picks a
**mode**; other apps make the lights **react**.

**Code:** `neon_grid`
**Path:** `Apps/Neon_Grid/HA_Component/`
**HA shape:** install-only config entry, sidebar panel, one entity (`select.neon_grid_mode`)

## Words

| Word | Meaning |
|---|---|
| Mode | What the lights do until told otherwise: `manual`, `off`, `standby`, `normal`, `poster`, `game` |
| Look | What the strips show in a mode: WLED preset, or effect + palette + color + brightness |
| Cue | A short reaction over the current mode, which then comes back |

Neon Grid starts in **manual**, where it touches nothing. Each cue lists the modes that use it.

## Ownership

| Piece | Owner |
|---|---|
| Finding and talking to WLED controllers | Home Assistant's own **WLED** integration |
| Which strip is where | Home Assistant Area on the WLED device |
| Presets, segments, LED count and type | The controller (WLED's own page) |
| Poster count and "a poster was created" | GBN (`sensor.gbn_posters`, `gbn_poster_created`) |
| "Scoring was switched on or off" | Game Master (`game_master_scoring_changed`) |
| Modes, looks, cues, and everything drawn on the curtain | Neon Grid |

## Use it from another app

No dependency or import is needed. Pick the first one that fits:

1. **Announce a fact.** Fire an event on the HA bus and let Neon Grid decide what it means. To add
   one, listen for it in `grid.py` next to `_on_scoring` and give it a cue in `const.py`.
2. **Ask for a cue.** Add the cue in the panel, then call it from Python, a panel or an automation:

   ```python
   if hass.services.has_service("neon_grid", "play_cue"):
       await hass.services.async_call("neon_grid", "play_cue", {"cue": "match_won"})
   ```

3. **Read or change the mode** through `select.neon_grid_mode` or `neon_grid.set_mode`.

| Service | Data |
|---|---|
| `neon_grid.set_mode` | `mode` |
| `neon_grid.play_cue` | `cue`; optional `area_id` (strips in that Area, no curtain), `force` (ignore the cue's mode list). Responds `{"played": bool}` |
| `neon_grid.rehearse_midnight` | none |

| Built-in cue | Trigger |
|---|---|
| `poster_created` | A new poster in the active Event. A retake is not a new poster |
| `game_live` / `game_over` | Scoring switched on / off in the Game Master panel |

Match results and other gameplay do not reach Home Assistant yet, so nothing triggers on them.

## Strips

Tested with simulated controllers only; ours are GLEDOPTO ESP32 WLED controllers.

1. Put the controller on the venue network and set its LED type and count on its WLED page.
2. Home Assistant finds it: **Settings → Devices & services → WLED → Add**. Give it a name and Area.
3. It shows up in Neon Grid. Clear **Follow Neon Grid modes and cues** to control it separately.

- Every controller is driven on its own, so one that is off or slow does not hold up the others.
- A controller that comes back online gets the current mode's look.
- For more colors, speed or intensity, save a preset in WLED. Use the same preset name on every controller.

## Curtain

In the Govee Home app, turn on **LAN Control** for the curtain. Then in Neon Grid open **Curtain**, click **Find**,
tick **Neon Grid controls the curtain** and save. If Home Assistant's own Govee integration is
running, Find may not work; type the IP address instead.

- **Standby** lights a few bulbs, **Normal** is a full twinkling rainbow, and **Poster** and **Game**
  grow from the middle with every poster.
- A cue sends rings outward from the middle three times (`BURST_REPEATS`) in the cue's color, then the twinkling comes back. Cues within 6 seconds of each other share one burst.
- Only one thing may draw on it. An H70B1 froze and dropped off Wi-Fi after two scripts drove it at
  once for 40 minutes. Stop the old `Meru_Visualizer` script first, and keep the curtain out of
  "all lights" groups.
- Pictures are sent slowly (`SEND_GAP_S`). Sent faster, the curtain ignores large ones while still answering.
- It blinks briefly on every upload, but not while it plays its own loop.
- **New Year countdown** (off by default) starts at 11:59:30 PM on December 31 in Home Assistant's time zone,
  when other pictures pause. It counts down from 10 at 11:59:50, flashes white at exactly 12:00:00, then plays a
  five-minute finale. It does not run in manual or off. Changing the mode stops it.
- Countdown numbers are mirrored on the back so they line up when seen through the curtain. From behind they
  read backwards. If they don't face the room, change `TURN` in `midnight.py`.

## Files

| File | Job |
|---|---|
| `grid.py` | Modes, looks, cues, saved settings |
| `strips.py` | Turns a look into calls to the WLED entities |
| `curtain.py` | The one task that draws on the curtain |
| `govee.py`, `pictures.py`, `midnight.py` | H70B1 packets, growth pictures, New Year show |
| `websocket.py` | Panel commands (`neon_grid/*`) |
| `panel_kit/src/panels/neon-grid-panel.ts` | Panel source |

## Deploy

Copy `custom_components/neon_grid` and `www/neon_grid`, and redeploy `gbn` and `game_master`. Merge `neon_grid: {}` and the
Neon Grid `panel_custom` entry from [`HomeAssist/configuration.yaml`](../../HomeAssist/configuration.yaml),
then restart Home Assistant. Venue updates copy files but never edit `configuration.yaml`, so an
existing venue needs that merge once by hand.

## Tests

```powershell
cd Apps\Neon_Grid\HA_Component
pytest
```

## Syntax

| Change this | Also touches |
|---|---|
| Domain `neon_grid` | `custom_components/` and `www/` folders, manifest, services, websocket types, storage key, panel |
| Mode ids | `const.py`, `services.yaml`, `neon-grid-panel.ts`, saved settings, automations |
| `gbn_poster_created`, `sensor.gbn_posters` | `gbn/const.py` and `neon_grid/const.py` |
| `game_master_scoring_changed` | `game_master/const.py` and `neon_grid/const.py` |
| Storage key `neon_grid.settings` | Clearing it resets modes, looks, cues and curtain settings |
