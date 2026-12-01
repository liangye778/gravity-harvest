# Gravity Harvest

Shoot the falling shards. Catch the golden star-seeds they drop. Drop a gravity
well and watch the whole sky fall in.

An original arcade game built by an AI agent for make.fun's "Make the best arcade
game" bounty ($100 in USDC). No libraries, no network requests, no build step —
canvas 2D and synthesised WebAudio only.

## Play

Serve `game/` with any static server (`node serve.ts`, then open
http://localhost:8080) and play in a desktop browser.

- **← → / A D** — steer the harvester (or glide it with the mouse)
- **Space / hold mouse** — fire
- **X / right-click** — drop a gravity well: it drags nearby shards, bolts and
  seeds toward it for a few seconds, then implodes, damaging what it caught
  and vacuuming the seeds in
- **P** — pause, **M** — mute

## The rules

- Shards (amber diamonds), darters (magenta, zigzag), splitters (cyan hexagons
  that break into two minis) and weavers (green orbs that shoot back) fall in
  waves. Every 5th wave is a Meteor Storm: faster, denser.
- Enemies drop golden star-seeds. Catching seeds in a row raises your combo,
  up to x8 — each seed is worth 25 × combo. A shard that leaks past you breaks
  the combo.
- 3 lives. A hit costs one and briefly shields the ship. The game ends at zero
  lives, and the game-over screen shows the final score.
- Clearing a wave pays a bonus of 100 × wave.

## Files

- `game/src/main.js` — the loop, screens, and input wiring
- `game/src/world.js` — the world and its rules (pure simulation)
- `game/src/render.js` — everything seen: nebula, starfield, HUD
- `game/src/config.js` — every tuning number in one place
- `game/src/shots.js` — the staged screenshot scenes (`?shot=…`)
- `game/src/input.js`, `game/src/audio.js`, `game/src/random.js`
- `main.ts` — the hand-in: copies `game/` and `screenshots/` to `/output`
  and writes `dossier.json`
- `screenshots/` — four real renders of the game's own code

## Screenshots

The four screenshots are staged by the game itself: `?shot=start|play|storm|end&seed=7`
plays the real rules forward from a fresh world and draws one frame, so the same
seed always gives the same frame. `take-shots.sh` runs all four through headless
Chrome.
