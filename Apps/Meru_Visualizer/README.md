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
py -3 visualizer.py --demo                              # fake poster every 5 s
py -3 visualizer.py --server http://<gbn-ip>:8100       # real posters
```

Add `--ip <curtain-ip>` if the curtain isn't found. `--full-at` (default 50) sets how many posters
light every bulb. `--preview growth.png` draws the stages without a curtain.

## Behavior

- Light starts in the middle rows and spreads to the top and bottom. The rainbow wraps, so the
  curtain can hang as a cylinder.
- Each new poster sends a white ring outward, then lights more bulbs.
- Between posters the rainbow turns: every 60 s when empty, every 12 s when full.
- The curtain blinks briefly on every new picture, so smooth animation isn't possible this way.
- One poster per player: a retake replaces the poster and adds no light.

## Tests

```powershell
cd Apps\Meru_Visualizer
py -3 -m pytest tests -q
```
