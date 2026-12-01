// Drawing only: the world's state and the current screen in, pixels out. The 1280x720
// playfield is scaled to fit the window and centred, the margin filled with the backdrop
// colour. Neon shapes on a deep-space sky: a pre-rendered nebula, a twinkling starfield,
// glowing enemies, the harvester ship, the gravity well's swirl, particles, popups, and a
// HUD that always shows score (top centre), lives (top left) and wave (top right).
import { ENEMY, FIELD, FONT, LIVES, PALETTE, WELL } from './config.js';
import { KIND_DARTER, KIND_MINI, KIND_SHARD, KIND_SPLITTER, KIND_WEAVER } from './world.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_OVER = 'over';

const LIFE_W = 30;
const LIFE_GAP = 10;

function cachedLabel(prefix) {
  let value = -1;
  let text = '';
  return function label(next) {
    if (next !== value) {
      value = next;
      text = prefix + next;
    }
    return text;
  };
}

export function createRenderer(canvas) {
  const context = canvas.getContext('2d');
  const view = { scale: 1, x: 0, y: 0 };
  const scoreLabel = cachedLabel('SCORE ');
  const waveLabel = cachedLabel('WAVE ');
  const bestLabel = cachedLabel('BEST ');
  const finalLabel = cachedLabel('FINAL SCORE  ');
  const comboLabel = cachedLabel('COMBO x');

  // The nebula is painted once, off screen, and blitted every frame: three soft blobs.
  const nebula = document.createElement('canvas');
  nebula.width = FIELD.width;
  nebula.height = FIELD.height;
  {
    const nctx = nebula.getContext('2d');
    const blobs = [
      { x: 240, y: 170, r: 330, color: PALETTE.nebulaA },
      { x: 1050, y: 420, r: 380, color: PALETTE.nebulaB },
      { x: 700, y: 90, r: 260, color: '#2a1454' },
    ];
    for (const b of blobs) {
      const g = nctx.createRadialGradient(b.x, b.y, 0, b.x, b.y, b.r);
      g.addColorStop(0, b.color);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      nctx.fillStyle = g;
      nctx.fillRect(b.x - b.r, b.y - b.r, b.r * 2, b.r * 2);
    }
  }
  const skyGrad = context.createLinearGradient(0, 0, 0, FIELD.height);
  skyGrad.addColorStop(0, PALETTE.skyTop);
  skyGrad.addColorStop(1, PALETTE.skyBottom);

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    const width = Math.round(window.innerWidth * ratio);
    const height = Math.round(window.innerHeight * ratio);
    canvas.width = width;
    canvas.height = height;
    view.scale = Math.min(width / FIELD.width, height / FIELD.height);
    view.x = (width - FIELD.width * view.scale) / 2;
    view.y = (height - FIELD.height * view.scale) / 2;
  }

  const fonts = new Map();
  function font(size, weight) {
    const key = `${weight || ''}${size}`;
    if (!fonts.has(key)) fonts.set(key, `${weight ? `${weight} ` : ''}${size}px ${FONT}`);
    return fonts.get(key);
  }

  function text(value, x, y, size, color, align, weight, baseline) {
    context.font = font(size, weight);
    context.fillStyle = color;
    context.textAlign = align;
    context.textBaseline = baseline || 'alphabetic';
    context.fillText(value, x, y);
  }

  function drawStar(ctx, cx, cy, r, points, rot) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i += 1) {
      const rad = i % 2 === 0 ? r : r * 0.38;
      const a = rot + (i * Math.PI) / points;
      const x = cx + Math.cos(a) * rad;
      const y = cy + Math.sin(a) * rad;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  function drawField(state) {
    const t = state.elapsed;
    context.fillStyle = skyGrad;
    context.fillRect(0, 0, FIELD.width, FIELD.height);
    context.drawImage(nebula, 0, 0);

    // Starfield: three layers drifting down, twinkling on a fixed phase.
    for (const s of state.stars) {
      const tw = 0.45 + 0.55 * Math.abs(Math.sin(t * (0.7 + s.layer * 0.4) + s.phase));
      context.globalAlpha = tw * (0.5 + s.layer * 0.22);
      context.fillStyle = s.layer === 2 ? '#cfe9ff' : '#8fa8d8';
      context.fillRect(s.x, s.y, s.size, s.size);
    }
    context.globalAlpha = 1;

    // The gravity well: a violet swirl that pulls the eye as it pulls the field.
    const well = state.well;
    if (well.active) {
      const pulse = 1 + 0.08 * Math.sin(t * 9);
      context.save();
      context.globalCompositeOperation = 'lighter';
      const g = context.createRadialGradient(well.x, well.y, 0, well.x, well.y, WELL.radius * 0.55);
      g.addColorStop(0, 'rgba(180,107,255,0.5)');
      g.addColorStop(1, 'rgba(180,107,255,0)');
      context.fillStyle = g;
      context.beginPath();
      context.arc(well.x, well.y, WELL.radius * 0.55, 0, Math.PI * 2);
      context.fill();
      context.strokeStyle = '#d9a7ff';
      context.lineWidth = 2.5;
      for (let ring = 0; ring < 3; ring += 1) {
        const r = (26 + ring * 22) * pulse;
        const a0 = t * (2.4 - ring * 0.5) + ring * 2.1;
        context.beginPath();
        context.arc(well.x, well.y, r, a0, a0 + Math.PI * 1.35);
        context.stroke();
      }
      context.restore();
    }

    // Enemies: one unmistakable shape and colour per kind.
    for (const e of state.enemies) {
      if (!e.active) continue;
      const def = [ENEMY.shard, ENEMY.darter, ENEMY.splitter, ENEMY.weaver, ENEMY.mini][e.kind];
      const cx = e.x + e.width / 2;
      const cy = e.y + e.height / 2;
      const r = e.width / 2;
      context.save();
      context.shadowColor = def.color;
      context.shadowBlur = 14;
      context.fillStyle = def.color;
      context.strokeStyle = '#ffffff';
      context.lineWidth = 1.5;
      if (e.kind === KIND_SHARD || e.kind === KIND_MINI) {
        const rot = Math.sin(t * 2 + e.phase) * 0.35;
        context.translate(cx, cy);
        context.rotate(rot);
        context.beginPath();
        context.moveTo(0, -r);
        context.lineTo(r * 0.72, 0);
        context.lineTo(0, r);
        context.lineTo(-r * 0.72, 0);
        context.closePath();
        context.fill();
        context.stroke();
      } else if (e.kind === KIND_DARTER) {
        const tilt = Math.sin(e.phase) * 0.5;
        context.translate(cx, cy);
        context.rotate(tilt);
        context.beginPath();
        context.moveTo(0, -r);
        context.lineTo(r, r * 0.8);
        context.lineTo(0, r * 0.35);
        context.lineTo(-r, r * 0.8);
        context.closePath();
        context.fill();
        context.stroke();
      } else if (e.kind === KIND_SPLITTER) {
        context.translate(cx, cy);
        context.rotate(t * 0.8 + e.phase);
        context.beginPath();
        for (let i = 0; i < 6; i += 1) {
          const a = (i * Math.PI) / 3;
          const x = Math.cos(a) * r;
          const y = Math.sin(a) * r;
          if (i === 0) context.moveTo(x, y);
          else context.lineTo(x, y);
        }
        context.closePath();
        context.fill();
        context.stroke();
        context.fillStyle = '#062a33';
        context.beginPath();
        context.arc(0, 0, r * 0.34, 0, Math.PI * 2);
        context.fill();
      } else if (e.kind === KIND_WEAVER) {
        context.beginPath();
        context.arc(cx, cy, r, 0, Math.PI * 2);
        context.fill();
        context.stroke();
        context.strokeStyle = def.color;
        context.lineWidth = 2;
        context.beginPath();
        context.arc(cx, cy, r * 0.62, t * 2.2, t * 2.2 + Math.PI * 1.4);
        context.stroke();
        context.fillStyle = '#0c2b12';
        context.beginPath();
        context.arc(cx, cy, r * 0.3, 0, Math.PI * 2);
        context.fill();
      }
      context.restore();
    }

    // Enemy bolts: hot magenta orbs.
    for (const b of state.bolts) {
      if (!b.active) continue;
      context.save();
      context.shadowColor = '#ff4fd8';
      context.shadowBlur = 12;
      context.fillStyle = '#ff7ae4';
      context.beginPath();
      context.arc(b.x + b.width / 2, b.y + b.height / 2, b.width / 2, 0, Math.PI * 2);
      context.fill();
      context.fillStyle = '#ffffff';
      context.beginPath();
      context.arc(b.x + b.width / 2, b.y + b.height / 2, b.width / 5, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }

    // Star-seeds: spinning gold four-point stars; they blink when about to expire.
    for (const s of state.seeds) {
      if (!s.active) continue;
      if (s.life < 2 && Math.floor(t * 6) % 2 === 0) continue;
      const cx = s.x + s.width / 2;
      const cy = s.y + s.height / 2;
      context.save();
      context.shadowColor = PALETTE.seed;
      context.shadowBlur = 12;
      context.fillStyle = PALETTE.seed;
      drawStar(context, cx, cy, s.width / 2 + 2, 4, s.angle);
      context.fill();
      context.fillStyle = '#fff7d6';
      drawStar(context, cx, cy, s.width / 4, 4, s.angle);
      context.fill();
      context.restore();
    }

    // Bullets: bright cyan-white capsules.
    context.save();
    context.shadowColor = '#7df3ff';
    context.shadowBlur = 8;
    context.fillStyle = PALETTE.bullet;
    for (const b of state.bullets) {
      if (!b.active) continue;
      context.beginPath();
      context.roundRect(b.x, b.y, b.width, b.height, 3);
      context.fill();
    }
    context.restore();

    // The harvester: a cyan dart with a flickering engine flame; it blinks while invulnerable.
    const p = state.player;
    const blink = p.invulnerable > 0 && Math.floor(t * 10) % 2 === 0;
    if (!blink) {
      const cx = p.x + p.width / 2;
      const cy = p.y + p.height / 2;
      const flame = 10 + 6 * Math.abs(Math.sin(t * 31));
      context.save();
      context.globalCompositeOperation = 'lighter';
      const fg = context.createLinearGradient(0, p.y + p.height, 0, p.y + p.height + flame + 12);
      fg.addColorStop(0, 'rgba(255,214,90,0.95)');
      fg.addColorStop(0.5, 'rgba(255,120,60,0.7)');
      fg.addColorStop(1, 'rgba(255,120,60,0)');
      context.fillStyle = fg;
      context.beginPath();
      context.moveTo(cx - 7, p.y + p.height - 2);
      context.lineTo(cx + 7, p.y + p.height - 2);
      context.lineTo(cx, p.y + p.height + flame + 8);
      context.closePath();
      context.fill();
      context.restore();
      context.save();
      context.shadowColor = PALETTE.player;
      context.shadowBlur = 16;
      context.fillStyle = PALETTE.player;
      context.beginPath();
      context.moveTo(cx, p.y - 2);
      context.lineTo(p.x + p.width, p.y + p.height * 0.72);
      context.lineTo(cx + 10, p.y + p.height * 0.5);
      context.lineTo(cx, p.y + p.height * 0.86);
      context.lineTo(cx - 10, p.y + p.height * 0.5);
      context.lineTo(p.x, p.y + p.height * 0.72);
      context.closePath();
      context.fill();
      context.fillStyle = '#eafcff';
      context.beginPath();
      context.arc(cx, p.y + p.height * 0.34, 5, 0, Math.PI * 2);
      context.fill();
      context.restore();
    }

    // Particles, additive, fading with their remaining life.
    context.save();
    context.globalCompositeOperation = 'lighter';
    for (const pt of state.particles) {
      if (!pt.active) continue;
      context.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      context.fillStyle = pt.color;
      context.beginPath();
      context.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      context.fill();
    }
    context.restore();
    context.globalAlpha = 1;

    // Floating score popups.
    context.textBaseline = 'alphabetic';
    for (const pp of state.popups) {
      if (!pp.active) continue;
      context.globalAlpha = Math.min(1, pp.life / 0.5);
      text(pp.text, pp.x, pp.y, pp.size, pp.color, 'center', '700');
    }
    context.globalAlpha = 1;
  }

  function drawShipIcon(x, y, scale) {
    context.save();
    context.translate(x, y);
    context.scale(scale, scale);
    context.fillStyle = PALETTE.player;
    context.shadowColor = PALETTE.player;
    context.shadowBlur = 6;
    context.beginPath();
    context.moveTo(0, -9);
    context.lineTo(11, 8);
    context.lineTo(0, 4);
    context.lineTo(-11, 8);
    context.closePath();
    context.fill();
    context.restore();
  }

  function drawHud(state, screen, best) {
    context.textBaseline = 'top';
    // Top left: lives as little ships.
    for (let life = 0; life < LIVES; life += 1) {
      const x = 30 + life * (LIFE_W + LIFE_GAP);
      if (life < state.lives) drawShipIcon(x + 11, 34, 1);
      else {
        context.save();
        context.globalAlpha = 0.25;
        drawShipIcon(x + 11, 34, 1);
        context.restore();
      }
    }
    text('LIVES', 24, 52, 13, PALETTE.muted, 'left', '700', 'top');
    // Top centre: the score, big; the combo beneath it while it lives.
    text(scoreLabel(state.score), FIELD.width / 2, 14, 34, PALETTE.text, 'center', '800', 'top');
    if (state.combo > 1) {
      const frac = Math.max(0, state.comboTimer / 4);
      text(comboLabel(state.combo), FIELD.width / 2, 52, 18, PALETTE.gold, 'center', '800', 'top');
      context.fillStyle = 'rgba(255,217,77,0.35)';
      context.fillRect(FIELD.width / 2 - 52, 74, 104, 4);
      context.fillStyle = PALETTE.gold;
      context.fillRect(FIELD.width / 2 - 52, 74, 104 * frac, 4);
    }
    // Top right: wave, and the best score under it.
    text(waveLabel(state.wave), FIELD.width - 24, 14, 30, PALETTE.text, 'right', '800', 'top');
    text(bestLabel(best), FIELD.width - 24, 50, 14, PALETTE.muted, 'right', '600', 'top');
    // Bottom left: the gravity well's state (while playing).
    if (screen === SCREEN_PLAY) {
      const cd = state.player.wellCooldown;
      if (state.well.active) {
        text('GRAVITY WELL — PULLING', 24, FIELD.height - 34, 15, '#d9a7ff', 'left', '800');
      } else if (cd <= 0) {
        text('GRAVITY WELL READY  [X]', 24, FIELD.height - 34, 15, '#d9a7ff', 'left', '800');
      } else {
        text(`GRAVITY WELL ${cd.toFixed(1)}s`, 24, FIELD.height - 34, 15, PALETTE.muted, 'left', '700');
        context.fillStyle = 'rgba(180,107,255,0.3)';
        context.fillRect(24, FIELD.height - 18, 120, 4);
        context.fillStyle = '#b46bff';
        context.fillRect(24, FIELD.height - 18, 120 * (1 - cd / WELL.cooldown), 4);
      }
    }
    // Bottom right: the controls, small.
    if (screen === SCREEN_PLAY) {
      text('← → / mouse move · SPACE fire · X well · P pause · M mute', FIELD.width - 24, FIELD.height - 34, 13, PALETTE.muted, 'right');
    }
    // Wave banner, centre screen.
    if (state.bannerTimer > 0) {
      const a = Math.min(1, state.bannerTimer / 0.4);
      context.save();
      context.globalAlpha = a;
      text(state.banner, FIELD.width / 2, 250, 54, state.storm ? '#ff5470' : PALETTE.text, 'center', '800');
      if (state.bannerSub) text(state.bannerSub, FIELD.width / 2, 292, 20, PALETTE.muted, 'center', '600');
      context.restore();
    }
  }

  function drawPanel(title, lines, prompt, accent) {
    const width = 640;
    const height = 150 + lines.length * 34 + 84;
    const x = (FIELD.width - width) / 2;
    const y = (FIELD.height - height) / 2;
    context.save();
    context.fillStyle = 'rgba(10,6,28,0.82)';
    context.strokeStyle = PALETTE.panelEdge;
    context.lineWidth = 2;
    context.beginPath();
    context.roundRect(x, y, width, height, 14);
    context.fill();
    context.stroke();
    context.restore();
    context.textBaseline = 'alphabetic';
    text(title, FIELD.width / 2, y + 74, 46, accent || PALETTE.text, 'center', '800');
    for (let i = 0; i < lines.length; i += 1) {
      text(lines[i], FIELD.width / 2, y + 128 + i * 34, 20, PALETTE.muted, 'center');
    }
    text(prompt, FIELD.width / 2, y + height - 36, 22, PALETTE.gold, 'center', '700');
  }

  /** Paint one frame: the field, then the HUD or a panel for the screen the game is on. */
  function draw(state, screen, best) {
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.fillStyle = PALETTE.backdrop;
    context.fillRect(0, 0, canvas.width, canvas.height);
    // Screen shake: a deterministic wobble from elapsed time, scaled by the shake left.
    const sh = state.shake;
    const ox = sh > 0 ? Math.sin(state.elapsed * 91) * sh * 0.6 : 0;
    const oy = sh > 0 ? Math.cos(state.elapsed * 113) * sh * 0.6 : 0;
    context.setTransform(view.scale, 0, 0, view.scale, view.x + ox * view.scale, view.y + oy * view.scale);
    drawField(state);
    if (screen === SCREEN_TITLE) {
      drawPanel(
        'GRAVITY HARVEST',
        [
          'Shoot the falling shards. Catch the golden star-seeds.',
          'Seeds in a row raise your combo — up to x8.',
          'Press X to drop a gravity well: it drags everything in,',
          'then implodes. Leaked shards break your combo.',
          `Best score: ${best}`,
        ],
        'Press Space or click to start',
      );
      return;
    }
    drawHud(state, screen, best);
    if (screen === SCREEN_PAUSED) {
      drawPanel('PAUSED', ['The shards will wait for you.'], 'Press P to resume');
    } else if (screen === SCREEN_OVER) {
      drawPanel(
        'GAME OVER',
        [
          finalLabel(state.score),
          `Wave ${state.wave}  ·  ${state.kills} shards down  ·  ${state.seedsCollected} seeds harvested`,
          `Best score: ${best}`,
        ],
        'Press Space or click to play again',
        PALETTE.danger,
      );
    }
    // A red flash after a hit, fading with the world's flash value.
    if (state.flash > 0) {
      context.fillStyle = `rgba(255,42,80,${(state.flash * 0.28).toFixed(3)})`;
      context.fillRect(-40, -40, FIELD.width + 80, FIELD.height + 80);
    }
  }

  resize();
  window.addEventListener('resize', resize);

  /** A pointer's client x, in field coordinates, for steering the ship with the mouse. */
  function toFieldX(clientX) {
    const ratio = window.devicePixelRatio || 1;
    return (clientX * ratio - view.x) / view.scale;
  }

  return { draw, toFieldX };
}
