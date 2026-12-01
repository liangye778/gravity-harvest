// The screenshot scenes behind ?shot=start|play|storm|end. Each one plays the real rules
// forward from a fresh world for a fixed number of steps, steered by a simple autopilot
// (look ahead each way the ship could move, keep clear of shards and bolts, chase the lowest
// star-seed when that is safe, fire constantly, drop the gravity well when enemies cluster),
// so the frame is what a short game really looks like and the same seed always gives the
// same frame.
import { FIELD, PLAYER, STEP, WELL } from './config.js';
import { EVENT_OVER } from './world.js';
import { SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE } from './render.js';

const START_SECONDS = 12;
const PLAY_SECONDS = 40;
const STORM_SECONDS = 20;
const END_LIMIT_SECONDS = 300;
/**
 * How far ahead, in seconds, the autopilot checks each way it could move: the play and storm
 * scenes' pilot looks well ahead and keeps all its lives; the end scene's looks only a moment
 * ahead and never fires, so it is caught out once the shards speed up, as a hurried player is.
 */
const HORIZON_PLAY = 0.7;
const HORIZON_END = 0.18;
const SAMPLE = 1 / 30;
const DIRECTIONS = [0, -1, 1];

/** Seconds until moving in `direction` (-1, 0, 1) runs the ship into an enemy or a bolt. */
function timeToHit(state, direction, horizon) {
  const player = state.player;
  for (let t = SAMPLE; t <= horizon; t += SAMPLE) {
    const x = Math.min(FIELD.width - player.width, Math.max(0, player.x + direction * PLAYER.speed * t));
    for (let index = 0; index < state.enemies.length; index += 1) {
      const e = state.enemies[index];
      if (!e.active) continue;
      const y = e.y + e.vy * t;
      if (y + e.height > player.y && y < player.y + player.height && e.x < x + player.width && e.x + e.width > x) return t;
    }
    for (let index = 0; index < state.bolts.length; index += 1) {
      const b = state.bolts[index];
      if (!b.active) continue;
      const bx = b.x + b.vx * t;
      const by = b.y + b.vy * t;
      if (by + b.height > player.y && by < player.y + player.height && bx < x + player.width && bx + b.width > x) return t;
    }
  }
  return Infinity;
}

/** Of the safe ways to move, the one toward the lowest seed (or the centre); else the one hit last. */
function autopilot(state, horizon) {
  const player = state.player;
  let seed = null;
  for (let index = 0; index < state.seeds.length; index += 1) {
    const s = state.seeds[index];
    if (s.active && (seed === null || s.y > seed.y)) seed = s;
  }
  const target = seed === null ? FIELD.width / 2 : seed.x + seed.width / 2;
  const centre = player.x + player.width / 2;
  const wanted = target > centre + 8 ? 1 : target < centre - 8 ? -1 : 0;
  let best = wanted;
  let bestTime = timeToHit(state, wanted, horizon);
  for (let index = 0; index < DIRECTIONS.length && bestTime !== Infinity; index += 1) {
    const time = timeToHit(state, DIRECTIONS[index], horizon);
    if (time > bestTime) {
      bestTime = time;
      best = DIRECTIONS[index];
    }
  }
  return best;
}

/** True when the gravity well is worth dropping: enemies clustered near the ship. */
function wantWell(state) {
  if (state.player.wellCooldown > 0 || state.well.active) return false;
  const cx = state.player.x + state.player.width / 2;
  const cy = state.player.y;
  let near = 0;
  for (let index = 0; index < state.enemies.length; index += 1) {
    const e = state.enemies[index];
    if (!e.active) continue;
    const dx = e.x + e.width / 2 - cx;
    const dy = e.y + e.height / 2 - cy;
    if (dx * dx + dy * dy < WELL.radius * WELL.radius) near += 1;
  }
  return near >= 3;
}

function stepWorld(world, seconds, horizon, firing) {
  const steps = Math.round(seconds / STEP);
  for (let index = 0; index < steps; index += 1) {
    const state = world.state;
    const events = world.step(STEP, {
      dir: autopilot(state, horizon),
      mouseX: null,
      firing,
      well: wantWell(state),
    }, false);
    if (events & EVENT_OVER) return true;
  }
  return false;
}

/**
 * Set `world` to the named scene (start, play, storm or end; any other name is start) and
 * return the screen to draw over it and the best score to show.
 */
export function stageShot(name, world) {
  world.reset();
  if (name !== 'play' && name !== 'storm' && name !== 'end') {
    for (let index = 0; index < START_SECONDS / STEP; index += 1) world.step(STEP, { dir: 0, mouseX: null, firing: false, well: false }, true);
    return { screen: SCREEN_TITLE, best: 0 };
  }
  if (name === 'storm') {
    world.jumpToWave(5);
    stepWorld(world, STORM_SECONDS, HORIZON_PLAY, true);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  if (name === 'play') {
    stepWorld(world, PLAY_SECONDS, HORIZON_PLAY, true);
    return { screen: SCREEN_PLAY, best: world.state.score };
  }
  // end: a weak pilot on wave 3 that never fires; it is caught out, as a hurried player is.
  world.jumpToWave(3);
  let over = stepWorld(world, END_LIMIT_SECONDS, HORIZON_END, false);
  if (!over) {
    // Fallback: steer straight at the nearest shard until the game ends.
    for (let index = 0; index < END_LIMIT_SECONDS / STEP; index += 1) {
      const state = world.state;
      let nearest = null;
      for (let i = 0; i < state.enemies.length; i += 1) {
        const e = state.enemies[i];
        if (e.active && (nearest === null || e.y > nearest.y)) nearest = e;
      }
      const dir = nearest === null ? 0 : nearest.x + nearest.width / 2 > state.player.x + state.player.width / 2 ? 1 : -1;
      const events = world.step(STEP, { dir, mouseX: null, firing: false, well: false }, false);
      if (events & EVENT_OVER) { over = true; break; }
    }
  }
  return { screen: over ? SCREEN_OVER : SCREEN_PLAY, best: world.state.score };
}
