# Meru Visualizer (curtain light test)

Grows a Govee H70B1 curtain light as posters are created. A small test for the Neo 27
Meru Visualizer, where Data Packets dropped off at FDNs will drive the light instead.

It only reads `GET /api/posters` from Galactic Bounty Network and counts the active Event's posters.
Python 3.10+, no dependencies.

## Run

1. Govee Home app → curtain settings → turn on **LAN Control**.
2. On a computer on the same network:

```powershell
cd Apps\Meru_Visualizer
py -3 visualizer.py --demo                              # fake posters until full, then stops
py -3 visualizer.py --server http://<gbn-ip>:8100       # real posters
```

At midnight on New Year's Eve the show below plays by itself. To see a one-minute version now:

```powershell
py -3 visualizer.py --rehearse
```

Add `--ip <curtain-ip>` if the curtain isn't found. `--full-at` (default 50) sets how many posters
light every bulb. `--turn` (default 3) moves the countdown numbers that many strands around the cylinder (negative for the
other way). `--preview growth.png` draws the stages without a curtain.

## Behavior

- Light starts in the middle rows and spreads to the top and bottom. The rainbow wraps, so the
  curtain can hang as a cylinder.
- Each new poster sends a white ring outward, then lights more bulbs.
- Between posters the curtain twinkles, more as it fills. It gets a loop of 3 pictures and plays them
  by itself, so nothing is sent until the next poster or the 5-minute refresh.
- Posters that land within 6 s of each other share one burst. An H70B1 froze and dropped off Wi-Fi
  after two demos drove it at once for 40 minutes, so only one script may run per computer.
- The log warns if the curtain stops answering. If it looks frozen, unplug it for 10 seconds.
- Pictures are sent slowly (`SEND_GAP_S`). Sent faster, the curtain silently ignores large ones and
  keeps showing the old picture, even though it still answers.
- The curtain blinks briefly on every upload, but not while it plays its own loop.
- One poster per player: a retake replaces the poster and adds no light.

## Midnight show

The script must be running with `--server` before 11:59:30 PM on December 31. It uses that computer's clock.

- 11:59:30: poster checks pause.
- 11:59:50: counts down from 10, with each number on the front of the cylinder and mirrored
  on the back, so the two line up when seen through it. From behind it reads backwards. `--turn 13` swaps
  front and back.
- 12:00: white flash, rings, then a full rainbow with extra sparkle.
- 12:05: back to posters, including any made during the show.

Leave the curtain out of any Home Assistant midnight scene or "all lights" group, or the two will fight.

## Tests

```powershell
cd Apps\Meru_Visualizer
py -3 -m pytest tests -q
```
