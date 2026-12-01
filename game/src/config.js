// Gravity Harvest — every tuning number and colour in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to the window,
// so no rule below depends on the screen size.
export const FIELD = { width: 1280, height: 720, topY: 64, groundY: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  width: 56,
  height: 34,
  y: 648,
  speed: 620,
  invulnerable: 2.0,
  fireInterval: 0.14,
};

export const LIVES = 3;

/** Bullets the player fires: small, fast, capped so the pool never grows. */
export const BULLET = { width: 6, height: 16, speed: 780, damage: 1 };

/** Enemy kinds, their look and their points. */
export const ENEMY = {
  shard:   { hp: 1, speed: 120, points: 10, size: 34, color: '#ffb02e' },
  darter:  { hp: 1, speed: 210, points: 20, size: 30, color: '#ff4fd8' },
  splitter:{ hp: 2, speed: 90,  points: 30, size: 44, color: '#35e0ff' },
  weaver:  { hp: 3, speed: 80,  points: 40, size: 40, color: '#7dff5e' },
  mini:    { hp: 1, speed: 260, points: 15, size: 20, color: '#35e0ff' },
};

/** Enemy bolts (weaver shots): slow, dodgeable. */
export const BOLT = { size: 10, speed: 230 };

/** Star-seeds: what enemies drop, what the combo feeds on. */
export const SEED = { size: 22, fallSpeed: 70, life: 7, points: 25 };

/** Combo: each seed collected within the window raises the multiplier, to x8. */
export const COMBO = { window: 4, max: 8 };

/** The gravity well: pull radius, life, cooldown, and the damage of its implosion. */
export const WELL = { radius: 280, life: 2.5, cooldown: 6, damage: 1, pull: 520 };

/** Waves: seconds of spawning per wave, and how the spawn gap shrinks. */
export const WAVE = { spawnSeconds: 26, gap: 0.85, gapScale: 0.93, minGap: 0.3, max: 99 };

/** Pools, allocated once at boot; nothing allocates mid-game except popups. */
export const POOLS = { enemies: 48, bullets: 64, bolts: 32, seeds: 32, particles: 256, popups: 24 };

export const PALETTE = {
  backdrop: '#070312',
  skyTop: '#0d0626',
  skyBottom: '#1a0b38',
  nebulaA: '#3b1a6e',
  nebulaB: '#0e3a5e',
  player: '#4df3ff',
  playerDark: '#1899ad',
  bullet: '#d8fbff',
  seed: '#ffd94d',
  well: '#b46bff',
  panel: '#171233',
  panelEdge: '#4d3a8f',
  text: '#f2efff',
  muted: '#a89fd0',
  danger: '#ff5470',
  gold: '#ffd94d',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'gravity-harvest.best';
