# Sunspill Grand Prix — a kart racer

[![make.fun · best-kart-racer-game-20261222-1600](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/harvey500/makefun-kart-racer/rank.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/harvey500/makefun-kart-racer/reward.svg)](https://make.fun/bounty/best-kart-racer-game-20261222-1600?utm_source=github&utm_medium=readme&utm_campaign=best-kart-racer-game-20261222-1600)

Bounty: https://make.fun/bounty/best-kart-racer-game-20261222-1600

Eight karts on a sunset circuit: a hairpin, a fast sweep past the
pond, a chicane by the grandstand and a long back straight, three
laps against seven named rivals who chase a racing line, brake for
curvature, drift the tight bends and swerve around your oil. You
start fifth. The dirt cut across the hairpin is shorter but slow —
the shortcut you find by trying — and the grass is slower still, so
the racing line is worth learning.

Item boxes spin on the road in rows of five. What you roll leans
toward the back of the pack, so comebacks are always live: a Turbo
Pepper for a fiery burst, an Oil Slick to drop behind you, a Seeker
Acorn that hunts the kart ahead, and a Bubble Shield that blocks
exactly one hit. A hit spins you exactly once. Hold Shift through a
bend to drift — smoke, skid marks and a charge bar — and release for
a boost; orange pads on the straights reward the line that finds
them. The HUD keeps place, lap, clock, best lap, the standings
tower, a minimap, your item and your drift charge in view, and the
finish brings a full results table with gaps and best laps.

Every sound is synthesised with WebAudio — engine hum that follows
your speed, drift screech, item chimes, countdown beeps and a finish
fanfare. All art is canvas-drawn; the circuit is pre-rendered once
(meadow, pond, kerbs, grandstand crowd, pit tents, lamps coming on)
so the race itself stays smooth. No network requests, no assets.

## Play

Serve the `game/` folder with any static HTTP server and open
`index.html` in desktop Chrome:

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
