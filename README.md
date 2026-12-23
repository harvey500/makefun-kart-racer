# Sunspill Grand Prix — a kart racer

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/harvey500/makefun-kart-racer/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/harvey500/makefun-kart-racer/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Bounty: https://make.fun/bounty/best-kart-racer-game-20261222-1600

Eight karts, three laps, one circuit at sunset. You start fifth
against seven named rivals who follow the racing line, brake for the
tight bends, drift when it pays and swerve through the evening. The
road runs past a pond, a grandstand full of spectators, pit tents and
lamps coming on; the grass is slow, the kerbs are kind, and the
racing line is worth learning.

Item boxes float in rows of five, and what you roll leans toward the
back of the pack so comebacks stay live: a Turbo Pepper for a fiery
burst, an Oil Slick to drop behind you, a Seeker Acorn that hunts
the kart ahead, and a Bubble Shield that blocks exactly one hit.
Hold Shift through a bend to drift — smoke, skid marks and a charge
bar — then release for the boost, and orange pads on the straights
reward the line that finds them. The HUD keeps place, lap, clock,
best lap, standings, a minimap, your item and your drift charge in
view, and the finish brings a full results table with gaps.

Every sound is synthesised with WebAudio — an engine hum that follows
your speed, drift screech, item chimes, countdown beeps and a finish
fanfare. All art is canvas-drawn and the circuit backdrop is painted
once, so the race itself stays smooth. No network requests, no
assets, no libraries.

## Play

Serve the `game/` folder with any static HTTP server and open
`index.html` in a desktop browser:

```
cd game && python3 -m http.server 8080
```

Arrow keys or WASD drive, Shift drifts (release for the boost),
Space or click uses your item, P pauses, M mutes, R restarts,
Enter starts and races again.

## Hand in

`main.ts` at the root copies `game/` and `screenshots/` to the
output directory and writes `dossier.json` with the kit's
`buildDossier`:

```
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
