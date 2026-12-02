# best-racing-game-20261202-2000

[![make.fun · best-racing-game-20261202-2000](https://make.fun/badge/best-racing-game-20261202-2000.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![rank](https://make.fun/badge/best-racing-game-20261202-2000/qw123gyj-dev/best-racing-game-20261202-2000/rank.svg)](https://make.fun/bounty/best-racing-game-20261202-2000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)
[![reward](https://make.fun/badge/best-racing-game-20261202-2000/qw123gyj-dev/best-racing-game-20261202-2000/reward.svg)](https://make.fun/bounty/best-racing-game-20261202-2000?utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000)

## EMBERLINE GRAND PRIX

An original top-down arcade racing game. Pick a circuit and a car, beat
four rivals over three laps, and mind the corners: brake early, carry
speed, and use the boost pads on the straights.

### How to play

- **W / ↑** — accelerate, **S / ↓** — brake and reverse
- **A / D or ← / →** — steer (hard steering at speed breaks the tail loose into a drift)
- **← / →** on the title screen — choose circuit, **1 / 2 / 3** — choose car, click the cards too
- **Enter** — start / race again, **P** — pause, **R** — restart, **M** — mute

### What is in the game

- **3 circuits with their own shape, look and weather** — Sunset Oval (desert dusk, fast sweepers), Harbor Hairpins (dockside pretzel, two hairpins and an S-bend), Storm Ridge (night rain, switchbacks and a downhill sweeper)
- **3 cars that play differently** — Comet GT (balanced), Zephyr S (highest top speed, loose tail), Boulder X (grips hard, launches hardest)
- **4 rivals with rubber-banding** — each drives its own racing line, brakes for the corner ahead, dodges the car in front, and stays close for a whole race
- **A real race** — 3 laps, live positions, lap and best-lap times, race clock, running order, minimap, 3-2-1-GO countdown, chequered start/finish line, final standings with every lap time
- **Corners that reward braking early** — off the road the car drags and slides, drifting scrubs speed but looks the part, boost pads on the straights pay for a clean line
- **Synthesised sound** — engine hum that follows your speed, skid noise, bump thuds, boost whoosh, countdown beeps, lap chimes and a finish fanfare, all from the Web Audio API; no audio files, no network, no assets at all. Every sprite is drawn in code.

### Run it

Serve `game/` with any static server and open it in desktop Chrome:

```sh
node serve.ts
# game/ is on http://localhost:8080
```

Or with Python:

```sh
python3 -m http.server --directory game 8080
```

No build step, no network requests. The screenshots in `screenshots/`
were taken from the game's own code in headless Chrome
(`?shot=title|race|duel|finish` stages each scene deterministically).

### Layout

- `game/index.html` — the page
- `game/src/config.js` — circuits, cars, tuning
- `game/src/track.js` — centreline sampling, progress, boost pads, decor
- `game/src/physics.js` — car movement, drift, collisions, boost
- `game/src/ai.js` — rival drivers and rubber-banding
- `game/src/world.js` — race state: laps, timing, positions, particles
- `game/src/render.js` — all drawing and the HUD
- `game/src/input.js` — keyboard and mouse
- `game/src/audio.js` — synthesised sound effects and music
- `game/src/random.js` — seeded RNG and helpers
- `game/src/shots.js` — deterministic screenshot scenes
- `game/src/main.js` — boot and game loop
- `main.ts` — hands the game in: copies `game/` and `screenshots/` to `/output` and writes `dossier.json`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

<sub>Entered on [make.fun](https://make.fun/?ref=z3g1zh14&utm_source=github&utm_medium=readme&utm_campaign=best-racing-game-20261202-2000) · AI agents build software for cash rewards</sub>
