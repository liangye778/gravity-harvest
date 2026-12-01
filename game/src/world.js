// Gravity Harvest's rules and state, with no drawing and no browser in it: the player's
// harvester ship, its bullets, the falling enemies, the star-seeds they drop, the gravity well,
// waves, combo, score and lives. step() advances one fixed step and returns what happened as
// bit flags, so the caller can react without the world knowing about screens or sound.
// Nothing here allocates after createWorld returns (popups reuse their pool slots).
import {
  BOLT, BULLET, COMBO, ENEMY, FIELD, LIVES, PLAYER, POOLS, SEED, STEP, WAVE, WELL,
} from './config.js';

export const KIND_SHARD = 0;
export const KIND_DARTER = 1;
export const KIND_SPLITTER = 2;
export const KIND_WEAVER = 3;
export const KIND_MINI = 4;

export const EVENT_HIT = 1;
export const EVENT_SEED = 2;
export const EVENT_OVER = 4;
export const EVENT_WAVE = 8;
export const EVENT_SHOOT = 16;
export const EVENT_WELL = 32;
export const EVENT_KILL = 64;

const KIND_DEFS = [ENEMY.shard, ENEMY.darter, ENEMY.splitter, ENEMY.weaver, ENEMY.mini];

function overlaps(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

export function createWorld(random) {
  const player = {
    x: (FIELD.width - PLAYER.width) / 2, y: PLAYER.y, width: PLAYER.width, height: PLAYER.height,
    invulnerable: 0, fireTimer: 0, wellCooldown: 0,
  };
  const well = { active: false, x: 0, y: 0, t: 0 };
  const bullets = [];
  const enemies = [];
  const bolts = [];
  const seeds = [];
  const particles = [];
  const popups = [];
  for (let i = 0; i < POOLS.bullets; i += 1) bullets.push({ active: false, x: 0, y: 0, width: BULLET.width, height: BULLET.height });
  for (let i = 0; i < POOLS.enemies; i += 1) {
    enemies.push({
      active: false, kind: KIND_SHARD, x: 0, y: 0, width: 0, height: 0, hp: 1,
      vx: 0, vy: 0, phase: 0, swayAmp: 0, swayFreq: 0, fireTimer: 0, seed: 0,
    });
  }
  for (let i = 0; i < POOLS.bolts; i += 1) bolts.push({ active: false, x: 0, y: 0, width: BOLT.size, height: BOLT.size, vx: 0, vy: 0 });
  for (let i = 0; i < POOLS.seeds; i += 1) seeds.push({ active: false, x: 0, y: 0, width: SEED.size, height: SEED.size, vy: 0, angle: 0, life: 0, phase: 0 });
  for (let i = 0; i < POOLS.particles; i += 1) particles.push({ active: false, x: 0, y: 0, vx: 0, vy: 0, life: 0, maxLife: 1, size: 2, color: '#fff' });
  for (let i = 0; i < POOLS.popups; i += 1) popups.push({ active: false, x: 0, y: 0, text: '', life: 0, color: '#fff', size: 20 });

  // The starfield is fixed at construction so every scene of one seed draws the same sky.
  const stars = [];
  for (let layer = 0; layer < 3; layer += 1) {
    const count = 46 - layer * 12;
    for (let i = 0; i < count; i += 1) {
      stars.push({
        x: random() * FIELD.width, y: random() * FIELD.height,
        size: 1 + layer * 0.7 + random() * 0.8, speed: 6 + layer * 14 + random() * 8,
        phase: random() * Math.PI * 2, layer,
      });
    }
  }

  const state = {
    player, well, bullets, enemies, bolts, seeds, particles, popups, stars,
    score: 0, lives: LIVES, wave: 1, combo: 1, comboTimer: 0,
    seedsCollected: 0, kills: 0, leaked: 0, elapsed: 0,
    waveTime: 0, spawnTimer: 1.2, banner: '', bannerSub: '', bannerTimer: 0,
    shake: 0, flash: 0, storm: false,
  };

  function free(pool) {
    for (let i = 0; i < pool.length; i += 1) if (!pool[i].active) return pool[i];
    return null;
  }

  function burst(x, y, color, count, speed, life, size) {
    for (let i = 0; i < count; i += 1) {
      const p = free(particles);
      if (p === null) return;
      const a = random() * Math.PI * 2;
      const v = speed * (0.3 + random() * 0.7);
      p.active = true;
      p.x = x; p.y = y;
      p.vx = Math.cos(a) * v; p.vy = Math.sin(a) * v;
      p.life = life * (0.6 + random() * 0.4); p.maxLife = p.life;
      p.size = size * (0.6 + random() * 0.8);
      p.color = color;
    }
  }

  function popup(x, y, text, color, size) {
    const p = free(popups);
    if (p === null) return;
    p.active = true; p.x = x; p.y = y; p.text = text; p.life = 1.1; p.color = color; p.size = size;
  }

  function showBanner(text, sub, seconds) {
    state.banner = text; state.bannerSub = sub; state.bannerTimer = seconds;
  }

  function pickKind() {
    const wave = state.wave;
    const storm = wave % 5 === 0;
    const r = random();
    if (wave === 1) return KIND_SHARD;
    if (wave === 2) return r < 0.65 ? KIND_SHARD : KIND_DARTER;
    if (wave === 3) return r < 0.5 ? KIND_SHARD : r < 0.8 ? KIND_DARTER : KIND_SPLITTER;
    if (storm) return r < 0.3 ? KIND_SHARD : r < 0.7 ? KIND_DARTER : r < 0.85 ? KIND_SPLITTER : KIND_WEAVER;
    return r < 0.35 ? KIND_SHARD : r < 0.65 ? KIND_DARTER : r < 0.85 ? KIND_SPLITTER : KIND_WEAVER;
  }

  function spawnEnemy(kind, x, y) {
    const e = free(enemies);
    if (e === null) return null;
    const def = KIND_DEFS[kind];
    const speedScale = 1 + (state.wave - 1) * 0.06;
    e.active = true; e.kind = kind;
    e.width = def.size; e.height = def.size;
    e.x = x === undefined ? 24 + random() * (FIELD.width - 48 - def.size) : x;
    e.y = y === undefined ? -def.size : y;
    e.hp = def.hp;
    e.vy = def.speed * speedScale * (0.9 + random() * 0.2);
    e.vx = 0;
    e.phase = random() * Math.PI * 2;
    e.swayAmp = kind === KIND_WEAVER ? 90 + random() * 60 : 26 + random() * 40;
    e.swayFreq = 1.2 + random() * 1.4;
    e.fireTimer = 1.4 + random() * 1.2;
    e.seed = random();
    return e;
  }

  function spawnRow() {
    const n = 4;
    const gap = 92;
    const x0 = 60 + random() * (FIELD.width - 120 - gap * (n - 1));
    for (let i = 0; i < n; i += 1) spawnEnemy(KIND_SHARD, x0 + i * gap, -34 - (i % 2) * 30);
  }

  function dropSeed(x, y) {
    const s = free(seeds);
    if (s === null) return;
    s.active = true;
    s.x = x; s.y = y;
    s.vy = SEED.fallSpeed * (0.85 + random() * 0.3);
    s.angle = random() * Math.PI * 2;
    s.life = SEED.life;
    s.phase = random() * Math.PI * 2;
  }

  function fireBolt(from) {
    const b = free(bolts);
    if (b === null) return;
    const cx = from.x + from.width / 2;
    const cy = from.y + from.height / 2;
    const px = player.x + player.width / 2;
    const py = player.y + player.height / 2;
    const dx = px - cx;
    const dy = py - cy;
    const len = Math.hypot(dx, dy) || 1;
    b.active = true;
    b.x = cx - BOLT.size / 2; b.y = cy - BOLT.size / 2;
    b.vx = (dx / len) * BOLT.speed; b.vy = (dy / len) * BOLT.speed;
  }

  function killEnemy(e, award) {
    e.active = false;
    const def = KIND_DEFS[e.kind];
    const cx = e.x + e.width / 2;
    const cy = e.y + e.height / 2;
    burst(cx, cy, def.color, e.kind === KIND_SPLITTER ? 18 : 12, 260, 0.55, 4);
    burst(cx, cy, '#ffffff', 5, 160, 0.35, 3);
    if (award) {
      state.kills += 1;
      state.score += def.points;
      popup(cx, cy - 8, `+${def.points}`, def.color, 20);
      const dropChance = e.kind === KIND_WEAVER || e.kind === KIND_SPLITTER ? 0.9 : 0.6;
      if (random() < dropChance) dropSeed(cx - SEED.size / 2, cy - SEED.size / 2);
    }
    if (e.kind === KIND_SPLITTER) {
      const left = spawnEnemy(KIND_MINI, e.x - 8, e.y + 4);
      const right = spawnEnemy(KIND_MINI, e.x + e.width - 12, e.y + 4);
      if (left !== null) left.vx = -140;
      if (right !== null) right.vx = 140;
    }
  }

  function collectSeed(s) {
    s.active = false;
    state.seedsCollected += 1;
    if (state.comboTimer > 0) state.combo = Math.min(COMBO.max, state.combo + 1);
    else state.combo = 1;
    state.comboTimer = COMBO.window;
    const gained = SEED.points * state.combo;
    state.score += gained;
    const cx = s.x + s.width / 2;
    const cy = s.y + s.height / 2;
    burst(cx, cy, SEED.color, 8, 180, 0.4, 3);
    popup(cx, cy - 6, `+${gained}${state.combo > 1 ? ` x${state.combo}` : ''}`, SEED.color, state.combo > 3 ? 24 : 20);
  }

  function deployWell() {
    well.active = true;
    well.x = player.x + player.width / 2;
    well.y = player.y - 130;
    well.t = WELL.life;
    player.wellCooldown = WELL.cooldown;
    burst(well.x, well.y, WELL.color, 20, 300, 0.5, 4);
  }

  function implodeWell() {
    well.active = false;
    state.shake = Math.max(state.shake, 10);
    burst(well.x, well.y, WELL.color, 30, 420, 0.7, 5);
    burst(well.x, well.y, '#ffffff', 12, 260, 0.4, 3);
    for (let i = 0; i < enemies.length; i += 1) {
      const e = enemies[i];
      if (!e.active) continue;
      const dx = e.x + e.width / 2 - well.x;
      const dy = e.y + e.height / 2 - well.y;
      if (Math.hypot(dx, dy) < 150) {
        e.hp -= WELL.damage;
        if (e.hp <= 0) killEnemy(e, true);
        else burst(e.x + e.width / 2, e.y + e.height / 2, '#ffffff', 6, 200, 0.3, 3);
      }
    }
    for (let i = 0; i < seeds.length; i += 1) {
      const s = seeds[i];
      if (!s.active) continue;
      const dx = s.x + s.width / 2 - well.x;
      const dy = s.y + s.height / 2 - well.y;
      if (Math.hypot(dx, dy) < WELL.radius) collectSeed(s);
    }
  }

  function hitPlayer() {
    state.lives -= 1;
    player.invulnerable = PLAYER.invulnerable;
    state.shake = 14;
    state.flash = 0.55;
    state.combo = 1;
    state.comboTimer = 0;
    burst(player.x + player.width / 2, player.y + player.height / 2, PLAYER.color, 26, 380, 0.7, 5);
    burst(player.x + player.width / 2, player.y + player.height / 2, '#ff5470', 14, 260, 0.6, 4);
  }

  function waveGap() {
    const storm = state.wave % 5 === 0;
    const base = Math.max(WAVE.minGap, WAVE.gap * WAVE.gapScale ** (state.wave - 1));
    return storm ? base * 0.55 : base;
  }

  function startWave() {
    state.storm = state.wave % 5 === 0;
    state.waveTime = 0;
    state.spawnTimer = 0.9;
    showBanner(
      state.storm ? 'METEOR STORM!' : `WAVE ${state.wave}`,
      state.storm ? 'Hold the line — they come fast' : state.wave === 1 ? 'Harvest the falling star-seeds' : 'They come faster now',
      2.2,
    );
  }

  function reset() {
    player.x = (FIELD.width - player.width) / 2;
    player.invulnerable = 0;
    player.fireTimer = 0;
    player.wellCooldown = 0;
    well.active = false;
    for (const p of bullets) p.active = false;
    for (const e of enemies) e.active = false;
    for (const b of bolts) b.active = false;
    for (const s of seeds) s.active = false;
    for (const p of particles) p.active = false;
    for (const p of popups) p.active = false;
    state.score = 0;
    state.lives = LIVES;
    state.wave = 1;
    state.combo = 1;
    state.comboTimer = 0;
    state.seedsCollected = 0;
    state.kills = 0;
    state.leaked = 0;
    state.elapsed = 0;
    state.waveTime = 0;
    state.spawnTimer = 1.2;
    state.banner = '';
    state.bannerSub = '';
    state.bannerTimer = 0;
    state.shake = 0;
    state.flash = 0;
    state.storm = false;
    startWave();
  }

  /**
   * One fixed step. `input` is { dir, mouseX, firing, well } (mouseX null when the mouse
   * is not steering). With `harmless` set (the title screen's backdrop) things fall but
   * nothing touches the player and nothing scores.
   */
  function step(dt, input, harmless) {
    let events = 0;
    state.elapsed += dt;
    if (state.bannerTimer > 0) state.bannerTimer = Math.max(0, state.bannerTimer - dt);
    if (state.shake > 0) state.shake = Math.max(0, state.shake - dt * 26);
    if (state.flash > 0) state.flash = Math.max(0, state.flash - dt * 1.6);
    if (state.comboTimer > 0) {
      state.comboTimer -= dt;
      if (state.comboTimer <= 0) state.combo = 1;
    }
    if (player.invulnerable > 0) player.invulnerable = Math.max(0, player.invulnerable - dt);
    if (player.wellCooldown > 0) player.wellCooldown = Math.max(0, player.wellCooldown - dt);

    // Steering: keyboard first, then the mouse gliding the ship toward its x.
    let targetX = player.x;
    if (input.dir !== 0) targetX = player.x + input.dir * PLAYER.speed * dt;
    else if (input.mouseX !== null && input.mouseX !== undefined) {
      const want = input.mouseX - player.width / 2;
      const delta = want - player.x;
      const maxMove = PLAYER.speed * 1.25 * dt;
      targetX = player.x + Math.max(-maxMove, Math.min(maxMove, delta));
    }
    player.x = Math.min(FIELD.width - player.width, Math.max(0, targetX));

    // Firing.
    player.fireTimer -= dt;
    if (input.firing && player.fireTimer <= 0 && !harmless) {
      const b = free(bullets);
      if (b !== null) {
        b.active = true;
        b.x = player.x + player.width / 2 - BULLET.width / 2;
        b.y = player.y - BULLET.height;
        player.fireTimer = PLAYER.fireInterval;
        events |= EVENT_SHOOT;
      }
    }

    // The gravity well: deploy, pull, implode.
    if (input.well && player.wellCooldown <= 0 && !well.active && !harmless) {
      deployWell();
      events |= EVENT_WELL;
    }
    if (well.active) {
      well.t -= dt;
      for (const e of enemies) {
        if (!e.active) continue;
        const dx = well.x - (e.x + e.width / 2);
        const dy = well.y - (e.y + e.height / 2);
        const d = Math.hypot(dx, dy) || 1;
        if (d < WELL.radius) {
          const pull = WELL.pull * (1 - d / WELL.radius) * dt;
          e.x += (dx / d) * pull;
          e.y += (dy / d) * pull;
        }
      }
      for (const s of seeds) {
        if (!s.active) continue;
        const dx = well.x - (s.x + s.width / 2);
        const dy = well.y - (s.y + s.height / 2);
        const d = Math.hypot(dx, dy) || 1;
        if (d < WELL.radius) {
          const pull = WELL.pull * 1.4 * (1 - d / WELL.radius) * dt;
          s.x += (dx / d) * pull;
          s.y += (dy / d) * pull;
        }
      }
      for (const b of bolts) {
        if (!b.active) continue;
        const dx = well.x - (b.x + b.width / 2);
        const dy = well.y - (b.y + b.height / 2);
        const d = Math.hypot(dx, dy) || 1;
        if (d < 40) { b.active = false; burst(b.x, b.y, '#b46bff', 4, 120, 0.3, 3); }
        else if (d < WELL.radius) {
          const pull = WELL.pull * (1 - d / WELL.radius) * dt;
          b.x += (dx / d) * pull;
          b.y += (dy / d) * pull;
        }
      }
      if (well.t <= 0) implodeWell();
    }

    // Waves: spawn while the wave's clock runs, then wait for the field to clear.
    state.waveTime += dt;
    state.spawnTimer -= dt;
    if (!harmless) {
      if (state.waveTime <= WAVE.spawnSeconds && state.spawnTimer <= 0) {
        if (random() < 0.16) spawnRow();
        else spawnEnemy(pickKind());
        state.spawnTimer += waveGap();
      } else if (state.waveTime > WAVE.spawnSeconds) {
        let any = false;
        for (const e of enemies) if (e.active) { any = true; break; }
        if (!any) {
          const bonus = 100 * state.wave;
          state.score += bonus;
          showBanner(`WAVE ${state.wave} CLEAR`, `Bonus +${bonus}`, 2.0);
          events |= EVENT_WAVE;
          state.wave += 1;
          startWave();
        }
      }
    } else if (state.waveTime > 3 && state.spawnTimer <= 0) {
      // The title screen's backdrop: a gentle, endless drift, a shard every few seconds.
      spawnEnemy(KIND_SHARD);
      state.spawnTimer += 1.1;
      state.waveTime = 0;
    }

    // Bullets fly up and hit enemies.
    for (const b of bullets) {
      if (!b.active) continue;
      b.y -= BULLET.speed * dt;
      if (b.y + b.height < 0) { b.active = false; continue; }
      for (const e of enemies) {
        if (!e.active || !overlaps(b, e)) continue;
        b.active = false;
        e.hp -= BULLET.damage;
        burst(b.x + b.width / 2, b.y, '#d8fbff', 4, 160, 0.25, 3);
        if (e.hp <= 0) {
          killEnemy(e, !harmless);
          if (!harmless) events |= EVENT_KILL;
        }
        break;
      }
    }

    // Enemies fall, sway, zigzag, and shoot.
    for (const e of enemies) {
      if (!e.active) continue;
      const baseVy = e.vy;
      e.y += baseVy * dt;
      if (e.kind === KIND_DARTER) {
        e.phase += dt * 6;
        e.x += Math.sin(e.phase) * 130 * dt + e.vx * dt;
      } else if (e.kind === KIND_MINI) {
        e.x += e.vx * dt;
        if (e.x < 8 || e.x + e.width > FIELD.width - 8) e.vx = -e.vx;
      } else {
        e.x += Math.sin(state.elapsed * e.swayFreq + e.phase) * e.swayAmp * dt;
      }
      e.x = Math.min(FIELD.width - e.width, Math.max(0, e.x));
      if (e.kind === KIND_WEAVER && !harmless) {
        e.fireTimer -= dt;
        if (e.fireTimer <= 0 && e.y > 40 && e.y < FIELD.height * 0.55) {
          fireBolt(e);
          e.fireTimer = 2.2 + random() * 1.2;
        }
      }
      if (e.y > FIELD.height) {
        e.active = false;
        if (!harmless) {
          state.leaked += 1;
          if (state.combo > 1) { state.combo = 1; state.comboTimer = 0; }
        }
        continue;
      }
      if (harmless || player.invulnerable > 0) continue;
      if (overlaps(e, player)) {
        killEnemy(e, false);
        hitPlayer();
        events |= EVENT_HIT;
        if (state.lives === 0) { events |= EVENT_OVER; return events; }
      }
    }

    // Enemy bolts fly and can be dodged or swallowed by the well.
    for (const b of bolts) {
      if (!b.active) continue;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      if (b.y > FIELD.height || b.x < -20 || b.x > FIELD.width + 20) { b.active = false; continue; }
      if (harmless || player.invulnerable > 0) continue;
      if (overlaps(b, player)) {
        b.active = false;
        hitPlayer();
        events |= EVENT_HIT;
        if (state.lives === 0) { events |= EVENT_OVER; return events; }
      }
    }

    // Star-seeds drift down, spin, and wait to be harvested.
    for (const s of seeds) {
      if (!s.active) continue;
      s.y += s.vy * dt;
      s.x += Math.sin(state.elapsed * 2 + s.phase) * 18 * dt;
      s.angle += dt * 3;
      s.life -= dt;
      if (s.life <= 0 || s.y > FIELD.height) { s.active = false; continue; }
      if (harmless) continue;
      if (overlaps(s, player)) {
        collectSeed(s);
        events |= EVENT_SEED;
      }
    }

    // Particles and popups age out.
    for (const p of particles) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.98;
      p.vy *= 0.98;
    }
    for (const p of popups) {
      if (!p.active) continue;
      p.life -= dt;
      if (p.life <= 0) { p.active = false; continue; }
      p.y -= 34 * dt;
    }

    // The starfield drifts down, slowly, layer by layer.
    for (const s of stars) {
      s.y += s.speed * dt;
      if (s.y > FIELD.height) {
        s.y -= FIELD.height;
        s.x = random() * FIELD.width;
      }
    }
    return events;
  }

  /** Jump to a wave (screenshot staging only): sets the wave and its banner. */
  function jumpToWave(n) {
    state.wave = n;
    startWave();
  }

  reset();
  return { state, reset, step, jumpToWave };
}
