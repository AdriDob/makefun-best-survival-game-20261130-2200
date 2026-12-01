// The heads-up display, drawn in canvas so it is part of the same render (and the same
// screenshots) as the world: health and hunger bars, the day/phase clock, a minimap, the
// resource counts, the build/tool selector, the context prompt, the message log and the early
// controls hint. Everything is anchored to the 1280x720 view, never the camera.

import { BUILD, PALETTE, VIEW, WORLD } from './config.js';
import { PHASE_DAWN, PHASE_DAY, PHASE_DUSK, PHASE_NIGHT } from './daynight.js';
import { CYCLE } from './daynight.js';

const MARGIN = 16;

function bar(ctx, x, y, w, h, frac, color, back = 'rgba(0,0,0,0.45)') {
  ctx.fillStyle = back;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  const fw = Math.max(0, Math.min(1, frac)) * w;
  if (fw > 0) ctx.fillRect(x, y, fw, h);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, w - 1, h - 1);
}

function text(ctx, str, x, y, size = 14, color = PALETTE.text, align = 'left', weight = 600) {
  ctx.font = `${weight} ${size}px ${PALETTE.FONT}`;
  ctx.textAlign = align;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = color;
  ctx.fillText(str, x, y);
}

const PHASE_NAME = {
  [PHASE_DAWN]: 'Dawn',
  [PHASE_DAY]: 'Day',
  [PHASE_DUSK]: 'Dusk',
  [PHASE_NIGHT]: 'Night',
};
const PHASE_ICON = { [PHASE_DAWN]: 'o', [PHASE_DAY]: 'sun', [PHASE_DUSK]: 'o', [PHASE_NIGHT]: 'moon' };

function drawClock(ctx, state) {
  const cx = VIEW.width / 2;
  const y = MARGIN + 8;
  // Panel.
  ctx.fillStyle = PALETTE.panel;
  ctx.beginPath();
  ctx.roundRect(cx - 130, y - 6, 260, 46, 10);
  ctx.fill();
  // Phase progress through the whole cycle.
  const frac = ((state.clock % CYCLE) + CYCLE) % CYCLE / CYCLE;
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(cx - 118, y + 26, 236, 5);
  ctx.fillStyle = state.phase === PHASE_NIGHT ? '#8fa8ff' : state.phase === PHASE_DUSK ? '#ffb066' : '#ffd76a';
  ctx.fillRect(cx - 118, y + 26, 236 * frac, 5);
  // Phase icon + name + day.
  const icon = PHASE_ICON[state.phase];
  const col = state.phase === PHASE_NIGHT ? '#9db4ff' : state.phase === PHASE_DUSK || state.phase === PHASE_DAWN ? '#ffcf8a' : '#ffe9a8';
  if (icon === 'sun') {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(cx - 96, y + 8, 8, 0, Math.PI * 2);
    ctx.fill();
  } else if (icon === 'moon') {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(cx - 96, y + 8, 8, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.arc(cx - 93, y + 5, 7, 0, Math.PI * 2);
    ctx.fill();
  } else {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(cx - 96, y + 8, 7, 0, Math.PI * 2);
    ctx.fill();
  }
  text(ctx, `Day ${state.day}`, cx - 78, y + 13, 17, PALETTE.text, 'left', 800);
  text(ctx, PHASE_NAME[state.phase], cx - 78, y + 30, 12, col, 'left', 600);
  if (state.nightCount > 0 && state.phase === PHASE_NIGHT) {
    text(ctx, `Night ${state.nightCount}`, cx + 112, y + 13, 13, '#ff9d8a', 'right', 700);
  }
}

function drawVitals(ctx, state) {
  const x = MARGIN;
  const y = MARGIN;
  ctx.fillStyle = PALETTE.panel;
  ctx.beginPath();
  ctx.roundRect(x - 6, y - 6, 236, 64, 10);
  ctx.fill();
  text(ctx, 'HP', x + 8, y + 16, 12, '#ffb3b0', 'left', 800);
  bar(ctx, x + 34, y + 6, 190, 12, state.player.hp / 100, PALETTE.hp);
  text(ctx, `${Math.ceil(state.player.hp)}`, x + 232, y + 16, 12, PALETTE.text, 'right', 700);
  text(ctx, 'FOOD', x + 8, y + 40, 12, '#ffd9a0', 'left', 800);
  const hungerFrac = state.player.hunger / 100;
  bar(ctx, x + 34, y + 30, 190, 12, hungerFrac, hungerFrac < 0.25 ? '#e5534b' : PALETTE.hunger);
  text(ctx, `${Math.ceil(state.player.hunger)}`, x + 232, y + 40, 12, PALETTE.text, 'right', 700);
}

const RES_ICONS = [
  { key: 'wood', label: 'Wood', color: '#a9743c' },
  { key: 'stone', label: 'Stone', color: '#aab0b8' },
  { key: 'berry', label: 'Berries', color: '#d64545' },
  { key: 'meat', label: 'Raw meat', color: '#b5534a' },
  { key: 'steak', label: 'Steak', color: '#e0a066' },
];

function drawResources(ctx, state) {
  const inv = state.inv;
  const entries = RES_ICONS.filter((r) => inv[r.key] > 0 || r.key === 'wood' || r.key === 'stone' || r.key === 'berry');
  const w = 108;
  const h = 26;
  const x0 = VIEW.width / 2 - (entries.length * (w + 6)) / 2 + 3;
  const y = VIEW.height - MARGIN - h - 44;
  entries.forEach((r, i) => {
    const x = x0 + i * (w + 6);
    ctx.fillStyle = PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, 7);
    ctx.fill();
    ctx.fillStyle = r.color;
    ctx.beginPath();
    ctx.arc(x + 14, y + h / 2, 6, 0, Math.PI * 2);
    ctx.fill();
    text(ctx, `${inv[r.key]}`, x + 28, y + 18, 14, PALETTE.text, 'left', 800);
    text(ctx, r.label, x + w - 8, y + 18, 11, PALETTE.muted, 'right', 600);
  });
}

function drawToolBelt(ctx, state) {
  const y = VIEW.height - MARGIN - 30;
  const items = [
    { key: '1', label: 'Campfire', active: state.build === 'campfire', cost: `${BUILD.campfire.cost.wood}w` },
    { key: '2', label: 'Wall', active: state.build === 'wall', cost: `${BUILD.wall.cost.wood}w ${BUILD.wall.cost.stone}s` },
    { key: '3', label: state.player.tool === 'axe' ? 'Axe' : 'Hands', active: state.build === 'hand' },
  ];
  const w = 92;
  const gap = 8;
  const x0 = VIEW.width / 2 - (items.length * (w + gap) - gap) / 2;
  items.forEach((it, i) => {
    const x = x0 + i * (w + gap);
    ctx.fillStyle = it.active ? 'rgba(242,201,76,0.22)' : PALETTE.panel;
    ctx.beginPath();
    ctx.roundRect(x, y, w, 30, 8);
    ctx.fill();
    if (it.active) {
      ctx.strokeStyle = PALETTE.gold;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    text(ctx, it.key, x + 10, y + 20, 13, PALETTE.gold, 'left', 800);
    text(ctx, it.label, x + w / 2 + 2, y + 20, 12, PALETTE.text, 'center', 700);
    if (it.cost) text(ctx, it.cost, x + w - 8, y + 20, 10, PALETTE.muted, 'right', 600);
  });
}

function drawPrompt(ctx, state) {
  if (!state.prompt) return;
  const y = VIEW.height - MARGIN - 92;
  ctx.font = `700 16px ${PALETTE.FONT}`;
  const w = ctx.measureText(state.prompt).width + 36;
  const x = VIEW.width / 2 - w / 2;
  ctx.fillStyle = 'rgba(10,14,22,0.82)';
  ctx.beginPath();
  ctx.roundRect(x, y - 20, w, 30, 9);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.18)';
  ctx.stroke();
  text(ctx, state.prompt, VIEW.width / 2, y, 16, '#ffe9b0', 'center', 700);
}

function drawLog(ctx, state) {
  const now = state.clock;
  const recent = state.log.filter((e) => now - e.t < 7).slice(-4);
  let y = VIEW.height - MARGIN - 150;
  ctx.textAlign = 'left';
  for (let i = recent.length - 1; i >= 0; i -= 1) {
    const e = recent[i];
    const age = now - e.t;
    const alpha = age > 5 ? Math.max(0, 1 - (age - 5) / 2) : 1;
    ctx.globalAlpha = alpha * 0.9;
    ctx.font = `600 13px ${PALETTE.FONT}`;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    const w = ctx.measureText(e.text).width + 18;
    ctx.fillRect(MARGIN - 4, y - 15, w, 19);
    ctx.fillStyle = '#e8ecf2';
    ctx.fillText(e.text, MARGIN + 5, y);
    ctx.globalAlpha = 1;
    y -= 22;
  }
}

function drawMinimap(ctx, state) {
  const mw = 176;
  const mh = Math.round((mw * WORLD.height) / WORLD.width); // ~117
  const x = VIEW.width - mw - MARGIN;
  const y = MARGIN;
  const sx = mw / WORLD.width;
  const sy = mh / WORLD.height;
  ctx.fillStyle = 'rgba(10,16,12,0.78)';
  ctx.beginPath();
  ctx.roundRect(x - 4, y - 4, mw + 8, mh + 8, 8);
  ctx.fill();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x, y, mw, mh, 6);
  ctx.clip();
  ctx.fillStyle = '#2c4a26';
  ctx.fillRect(x, y, mw, mh);
  // Pond.
  const p = state.terrain.pond;
  ctx.fillStyle = '#2e5d7a';
  ctx.beginPath();
  ctx.ellipse(x + p.x * sx, y + p.y * sy, p.rx * sx, p.ry * sy, 0, 0, Math.PI * 2);
  ctx.fill();
  // Structures and wolves.
  for (const w of state.walls) {
    ctx.strokeStyle = '#8a5a2b';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x + w.x1 * sx, y + w.y1 * sy);
    ctx.lineTo(x + w.x2 * sx, y + w.y2 * sy);
    ctx.stroke();
  }
  for (const f of state.fires) {
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath();
    ctx.arc(x + f.x * sx, y + f.y * sy, 3, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const wolf of state.wolves) {
    if (wolf.state === 'dead') continue;
    ctx.fillStyle = '#ff5d5d';
    ctx.beginPath();
    ctx.arc(x + wolf.x * sx, y + wolf.y * sy, 2.4, 0, Math.PI * 2);
    ctx.fill();
  }
  // Player arrow.
  const pl = state.player;
  ctx.save();
  ctx.translate(x + pl.x * sx, y + pl.y * sy);
  ctx.rotate(pl.facing);
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(5, 0);
  ctx.lineTo(-3.5, -3);
  ctx.lineTo(-3.5, 3);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  // View rectangle.
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 1;
  ctx.strokeRect(
    x + state.cam.x * sx, y + state.cam.y * sy,
    VIEW.width * sx, VIEW.height * sy,
  );
  ctx.restore();
  text(ctx, `Day ${state.day}`, x + mw / 2, y + mh + 16, 11, PALETTE.muted, 'center', 600);
}

function drawControlsHint(ctx, state) {
  if (state.day > 1 || state.clock > 90) return;
  const y = VIEW.height - MARGIN - 118;
  const lines = [
    'WASD / arrows — move      Mouse — aim',
    'Hold E — gather      Space / click — swing',
    '1 campfire · 2 wall · 3 hands      R eat · C cook · X axe',
  ];
  ctx.font = `500 12px ${PALETTE.FONT}`;
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  const w = 560;
  ctx.fillRect(VIEW.width / 2 - w / 2 - 8, y - 34, w + 16, 62);
  lines.forEach((line, i) => {
    ctx.fillStyle = 'rgba(238,241,245,0.85)';
    ctx.fillText(line, VIEW.width / 2, y - 12 + i * 20);
  });
}

/** Draw the whole HUD for a running game. */
export function drawHUD(ctx, state) {
  drawVitals(ctx, state);
  drawClock(ctx, state);
  drawMinimap(ctx, state);
  drawResources(ctx, state);
  drawToolBelt(ctx, state);
  drawPrompt(ctx, state);
  drawLog(ctx, state);
  drawControlsHint(ctx, state);
  if (state.cooking >= 0) {
    const p = state.player;
    const sx = p.x - state.cam.x;
    const sy = p.y - state.cam.y - 44;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.fillRect(sx - 26, sy - 6, 52, 9);
    ctx.fillStyle = '#ffb35a';
    ctx.fillRect(sx - 25, sy - 5, 50 * Math.min(1, state.cooking / 2.6), 7);
    text(ctx, 'cooking', sx, sy - 12, 10, '#ffd9a0', 'center', 600);
  }
}
