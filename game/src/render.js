// All drawing: the pre-rendered terrain, nodes, structures, wolves, the player, particles,
// weather, the day-night lighting pass and the title/pause/game-over screens. The world is
// 2400x1600 seen through a 1280x720 camera; the canvas backing store follows devicePixelRatio
// so the game is crisp on any display. draw() takes the world state and which screen is up.

import { BUILD, PALETTE, PLAYER, VIEW, WORLD } from './config.js';
import { canPlaceFire, canPlaceWall } from './build.js';
import { drawHUD } from './hud.js';
import { WOLF_DEAD, WOLF_FLEE } from './wolves.js';

const FONT = PALETTE.FONT;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/** Paint the static ground once: grass texture, dirt, the pond and ground decor. */
function paintTerrain(state) {
  const c = makeCanvas(WORLD.width, WORLD.height);
  const g = c.getContext('2d');
  const rand = mulberry(state.seed ^ 0x9e3779b9);

  g.fillStyle = PALETTE.grassA;
  g.fillRect(0, 0, WORLD.width, WORLD.height);
  // Large soft tonal patches.
  for (let i = 0; i < 260; i += 1) {
    const x = rand() * WORLD.width;
    const y = rand() * WORLD.height;
    const r = 40 + rand() * 130;
    const shade = rand();
    g.fillStyle = shade < 0.4 ? PALETTE.grassB : shade < 0.75 ? PALETTE.grassLight : 'rgba(30,60,26,0.25)';
    g.globalAlpha = 0.16 + rand() * 0.2;
    g.beginPath();
    g.ellipse(x, y, r, r * (0.5 + rand() * 0.6), rand() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  // Dirt clearings.
  for (let i = 0; i < 46; i += 1) {
    const x = rand() * WORLD.width;
    const y = rand() * WORLD.height;
    const rx = 30 + rand() * 90;
    const ry = rx * (0.4 + rand() * 0.4);
    g.fillStyle = rand() < 0.5 ? PALETTE.dirt : PALETTE.dirtDark;
    g.globalAlpha = 0.5;
    g.beginPath();
    g.ellipse(x, y, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;

  // The pond: shallow rim, deep centre, ripple arcs and reeds.
  const p = state.terrain.pond;
  g.fillStyle = '#7d8f6a'; // sandy shore
  g.beginPath();
  g.ellipse(p.x, p.y, p.rx + 22, p.ry + 18, 0, 0, Math.PI * 2);
  g.fill();
  const water = g.createRadialGradient(p.x, p.y, 10, p.x, p.y, Math.max(p.rx, p.ry) * 1.15);
  water.addColorStop(0, PALETTE.waterDeep);
  water.addColorStop(0.7, PALETTE.water);
  water.addColorStop(1, '#3a7291');
  g.fillStyle = water;
  g.beginPath();
  g.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.14)';
  g.lineWidth = 2;
  for (let i = 0; i < 5; i += 1) {
    const a = rand() * Math.PI * 2;
    const rr = 0.3 + rand() * 0.55;
    g.beginPath();
    g.ellipse(p.x + Math.cos(a) * p.rx * rr * 0.7, p.y + Math.sin(a) * p.ry * rr * 0.7, 14 + rand() * 22, 5 + rand() * 6, rand() * Math.PI, 0, Math.PI * 2);
    g.stroke();
  }
  // Reeds around the shore.
  for (let i = 0; i < 26; i += 1) {
    const a = rand() * Math.PI * 2;
    const ex = p.x + Math.cos(a) * (p.rx + 14 + rand() * 16);
    const ey = p.y + Math.sin(a) * (p.ry + 12 + rand() * 14);
    g.strokeStyle = rand() < 0.5 ? '#4c7a3d' : '#5d8a48';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(ex, ey);
    g.lineTo(ex + (rand() - 0.5) * 8, ey - 10 - rand() * 10);
    g.stroke();
  }

  // Ground decorations from the world's decor list.
  for (const d of state.terrain.decor) {
    if (d.kind === 'tuft') {
      g.strokeStyle = d.v < 0.5 ? '#4c8a44' : '#578f4b';
      g.lineWidth = 1.6;
      for (let b = 0; b < 3; b += 1) {
        g.beginPath();
        g.moveTo(d.x + (b - 1) * 3, d.y);
        g.lineTo(d.x + (b - 1) * 4 + (d.v - 0.5) * 4, d.y - 6 - d.v * 6);
        g.stroke();
      }
    } else if (d.kind === 'flower') {
      const cols = ['#e8e4da', '#f2c94c', '#c98bb0'];
      g.fillStyle = cols[Math.floor(d.v * 3) % 3];
      for (let petal = 0; petal < 5; petal += 1) {
        const a = (petal / 5) * Math.PI * 2 + d.v;
        g.beginPath();
        g.arc(d.x + Math.cos(a) * 3, d.y + Math.sin(a) * 3, 2, 0, Math.PI * 2);
        g.fill();
      }
      g.fillStyle = '#f7e08a';
      g.beginPath();
      g.arc(d.x, d.y, 2, 0, Math.PI * 2);
      g.fill();
    } else if (d.kind === 'stone') {
      g.fillStyle = 'rgba(120,124,132,0.7)';
      g.beginPath();
      g.ellipse(d.x, d.y, 4 + d.v * 5, 3 + d.v * 3, d.v * 3, 0, Math.PI * 2);
      g.fill();
    } else if (d.kind === 'mushroom') {
      g.fillStyle = '#d8cfc0';
      g.fillRect(d.x - 1.5, d.y - 4, 3, 6);
      g.fillStyle = '#c25b4a';
      g.beginPath();
      g.arc(d.x, d.y - 4, 4.5, Math.PI, 0);
      g.fill();
      g.fillStyle = '#f2e6da';
      g.beginPath();
      g.arc(d.x - 1.5, d.y - 6, 1, 0, Math.PI * 2);
      g.arc(d.x + 1.5, d.y - 5, 0.8, 0, Math.PI * 2);
      g.fill();
    }
  }
  return c;
}

function mulberry(seed) {
  let a = seed | 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- world-space drawing helpers ----------------------------------------

function drawTree(ctx, node, clock) {
  const sway = Math.sin(clock * 1.1 + node.sway) * 0.035;
  const charges = node.charges;
  if (charges <= 0) {
    // Stump with a little regrowth showing through.
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath();
    ctx.ellipse(node.x + 3, node.y + 5, 12, 5, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = PALETTE.trunk;
    ctx.fillRect(node.x - 6, node.y - 8, 12, 10);
    ctx.fillStyle = '#8a6a45';
    ctx.beginPath();
    ctx.ellipse(node.x, node.y - 8, 7, 3.4, 0, 0, Math.PI * 2);
    ctx.fill();
    if (node.grow > 0) {
      const s = 0.3 + 0.7 * (node.grow / 14);
      ctx.fillStyle = PALETTE.pineB;
      ctx.beginPath();
      ctx.moveTo(node.x, node.y - 26 * s);
      ctx.lineTo(node.x - 10 * s, node.y - 6);
      ctx.lineTo(node.x + 10 * s, node.y - 6);
      ctx.closePath();
      ctx.fill();
    }
    return;
  }
  ctx.fillStyle = 'rgba(0,0,0,0.2)';
  ctx.beginPath();
  ctx.ellipse(node.x + 4, node.y + 6, 20, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.save();
  ctx.translate(node.x, node.y);
  ctx.rotate(sway);
  // Trunk.
  ctx.fillStyle = PALETTE.trunk;
  ctx.fillRect(-4, -14, 8, 20);
  // Three-tier pine.
  const tiers = [
    { w: 34, h: 26, y: -14, c: PALETTE.pineA },
    { w: 27, h: 24, y: -30, c: PALETTE.pineB },
    { w: 19, h: 22, y: -44, c: PALETTE.pineC },
  ];
  for (const t of tiers) {
    ctx.fillStyle = t.c;
    ctx.beginPath();
    ctx.moveTo(0, t.y - t.h);
    ctx.lineTo(-t.w / 2, t.y);
    ctx.lineTo(t.w / 2, t.y);
    ctx.closePath();
    ctx.fill();
    // Snow-dust highlight on the lit side.
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(0, t.y - t.h);
    ctx.lineTo(-t.w / 2, t.y);
    ctx.lineTo(0, t.y);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function drawRock(ctx, node) {
  if (node.charges <= 0) {
    ctx.fillStyle = 'rgba(0,0,0,0.15)';
    ctx.beginPath();
    ctx.ellipse(node.x + 2, node.y + 4, 16, 6, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5c5f66';
    ctx.beginPath();
    ctx.ellipse(node.x, node.y, 13, 7, 0, 0, Math.PI * 2);
    ctx.fill();
    if (node.grow > 0) {
      ctx.fillStyle = '#7d9a72';
      ctx.beginPath();
      ctx.ellipse(node.x, node.y - 3, 8 * (node.grow / 14), 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath();
  ctx.ellipse(node.x + 4, node.y + 6, 20, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  const r = mulberry(node.seed);
  ctx.fillStyle = PALETTE.rock;
  ctx.beginPath();
  const pts = 7;
  for (let i = 0; i <= pts; i += 1) {
    const a = (i / pts) * Math.PI * 2;
    const rad = node.r * (0.75 + r() * 0.4);
    const px = node.x + Math.cos(a) * rad;
    const py = node.y - 6 + Math.sin(a) * rad * 0.72;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = PALETTE.rockDark;
  ctx.beginPath();
  ctx.moveTo(node.x - node.r * 0.3, node.y - 14);
  ctx.lineTo(node.x + node.r * 0.2, node.y - 18);
  ctx.lineTo(node.x + node.r * 0.5, node.y - 8);
  ctx.lineTo(node.x + node.r * 0.1, node.y - 2);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(node.x - 8, node.y - 4);
  ctx.lineTo(node.x + 4, node.y + 2);
  ctx.stroke();
}

function drawBush(ctx, node, clock) {
  if (node.charges <= 0) {
    ctx.strokeStyle = '#5a6b46';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i += 1) {
      const a = node.seed + i * 1.7;
      ctx.beginPath();
      ctx.moveTo(node.x, node.y);
      ctx.lineTo(node.x + Math.cos(a) * 12, node.y - 8 - (i % 2) * 5);
      ctx.stroke();
    }
    return;
  }
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  ctx.beginPath();
  ctx.ellipse(node.x + 3, node.y + 5, 18, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  const sway = Math.sin(clock * 1.4 + node.sway) * 1.5;
  ctx.fillStyle = PALETTE.bush;
  ctx.beginPath();
  ctx.arc(node.x - 8 + sway, node.y - 6, 11, 0, Math.PI * 2);
  ctx.arc(node.x + 8 + sway, node.y - 7, 12, 0, Math.PI * 2);
  ctx.arc(node.x + sway, node.y - 14, 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.1)';
  ctx.beginPath();
  ctx.arc(node.x - 4 + sway, node.y - 16, 6, 0, Math.PI * 2);
  ctx.fill();
  // Berries.
  const r = mulberry(node.seed);
  ctx.fillStyle = PALETTE.berry;
  const dots = node.charges >= 2 ? 7 : 4;
  for (let i = 0; i < dots; i += 1) {
    const a = r() * Math.PI * 2;
    const rr = 4 + r() * 12;
    ctx.beginPath();
    ctx.arc(node.x + Math.cos(a) * rr + sway, node.y - 8 + Math.sin(a) * rr * 0.7, 2.2, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawNode(ctx, node, clock) {
  if (node.kind === 'tree') drawTree(ctx, node, clock);
  else if (node.kind === 'rock') drawRock(ctx, node);
  else drawBush(ctx, node, clock);
}

function drawWall(ctx, wall) {
  const dx = wall.x2 - wall.x1;
  const dy = wall.y2 - wall.y1;
  const len = Math.hypot(dx, dy) || 1;
  const ang = Math.atan2(dy, dx);
  const frac = Math.max(0, wall.hp / wall.maxHp);
  const n = Math.max(2, Math.floor(len / 14));
  ctx.save();
  ctx.translate(wall.x1, wall.y1);
  ctx.rotate(ang);
  for (let i = 0; i <= n; i += 1) {
    const x = (i / n) * len;
    const h = 22 + ((i * 37) % 7);
    const shade = 0.85 + ((i * 13) % 10) / 40;
    ctx.fillStyle = `rgb(${Math.floor(122 * shade)},${Math.floor(82 * shade)},${Math.floor(48 * shade)})`;
    ctx.beginPath();
    ctx.moveTo(x - 5, 2);
    ctx.lineTo(x - 5, -h);
    ctx.lineTo(x, -h - 7);
    ctx.lineTo(x + 5, -h);
    ctx.lineTo(x + 5, 2);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.3)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // Crossbeam.
  ctx.fillStyle = '#6b4a2c';
  ctx.fillRect(0, -8, len, 5);
  if (frac < 0.65) {
    ctx.strokeStyle = 'rgba(20,12,6,0.8)';
    ctx.lineWidth = 1.4;
    const cracks = frac < 0.35 ? 3 : 2;
    for (let i = 0; i < cracks; i += 1) {
      const x = ((i * 53) % 97) / 100 * len;
      ctx.beginPath();
      ctx.moveTo(x, -20);
      ctx.lineTo(x + 6, -10);
      ctx.lineTo(x - 3, -2);
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawFire(ctx, fire, clock) {
  const flick = 1 + Math.sin(clock * 9 + fire.x) * 0.12 + Math.sin(clock * 23 + fire.y) * 0.07;
  // Glow pool on the ground.
  const glow = ctx.createRadialGradient(fire.x, fire.y, 4, fire.x, fire.y, 90);
  glow.addColorStop(0, 'rgba(255,150,60,0.28)');
  glow.addColorStop(1, 'rgba(255,120,40,0)');
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(fire.x, fire.y, 90, 0, Math.PI * 2);
  ctx.fill();
  // Stone ring.
  ctx.fillStyle = '#7c7f85';
  for (let i = 0; i < 8; i += 1) {
    const a = (i / 8) * Math.PI * 2 + 0.3;
    ctx.beginPath();
    ctx.ellipse(fire.x + Math.cos(a) * 13, fire.y + Math.sin(a) * 10, 4.5, 3.6, a, 0, Math.PI * 2);
    ctx.fill();
  }
  // Logs.
  ctx.strokeStyle = '#4a2f1a';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(fire.x - 7, fire.y + 2);
  ctx.lineTo(fire.x + 7, fire.y - 3);
  ctx.moveTo(fire.x - 7, fire.y - 3);
  ctx.lineTo(fire.x + 7, fire.y + 2);
  ctx.stroke();
  // Flames: outer, middle, core.
  const flames = [
    { w: 15, h: 26, c: 'rgba(255,110,40,0.9)', y: 0 },
    { w: 10, h: 19, c: 'rgba(255,170,60,0.95)', y: 2 },
    { w: 6, h: 12, c: 'rgba(255,230,140,1)', y: 4 },
  ];
  for (let i = 0; i < flames.length; i += 1) {
    const f = flames[i];
    const hh = f.h * flick * (1 + Math.sin(clock * 13 + i * 2 + fire.x * 0.1) * 0.15);
    ctx.fillStyle = f.c;
    ctx.beginPath();
    ctx.moveTo(fire.x - f.w / 2, fire.y + 4);
    ctx.quadraticCurveTo(fire.x - f.w / 2 - 2, fire.y - hh * 0.5, fire.x + Math.sin(clock * 11 + i) * 3, fire.y - hh);
    ctx.quadraticCurveTo(fire.x + f.w / 2 + 2, fire.y - hh * 0.5, fire.x + f.w / 2, fire.y + 4);
    ctx.closePath();
    ctx.fill();
  }
}

function drawWolf(ctx, wolf, clock) {
  const fleeing = wolf.state === WOLF_FLEE;
  const dead = wolf.state === WOLF_DEAD;
  if (dead) return;
  const a = wolf.facing;
  const bob = Math.sin(clock * 10 + wolf.seed) * 1.5;
  ctx.save();
  ctx.translate(wolf.x, wolf.y + bob * 0.4);
  ctx.rotate(a);
  const sc = wolf.elite ? 1.25 : 1;
  ctx.scale(sc, sc);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath();
  ctx.ellipse(0, 8, 20, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  // Tail.
  ctx.strokeStyle = PALETTE.wolf;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(-16, 0);
  ctx.quadraticCurveTo(-24, -4 + Math.sin(clock * 6 + wolf.seed) * 3, -27, -8);
  ctx.stroke();
  // Body.
  ctx.fillStyle = wolf.hurtT > 0 ? '#e8e8e8' : PALETTE.wolf;
  ctx.beginPath();
  ctx.ellipse(0, 0, 19, 11, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = PALETTE.wolfBelly;
  ctx.beginPath();
  ctx.ellipse(2, 4, 13, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  // Legs.
  ctx.strokeStyle = wolf.hurtT > 0 ? '#ddd' : '#2c3038';
  ctx.lineWidth = 3.4;
  const lp = Math.sin(clock * 12 + wolf.seed) * 4;
  for (const [lx, ph] of [[-10, 0], [-4, Math.PI], [6, Math.PI], [12, 0]]) {
    ctx.beginPath();
    ctx.moveTo(lx, 4);
    ctx.lineTo(lx + (lx === -10 || lx === 12 ? lp : -lp) * 0.4, 14);
    ctx.stroke();
  }
  // Head + snout + ears.
  ctx.fillStyle = wolf.hurtT > 0 ? '#f0f0f0' : PALETTE.wolf;
  ctx.beginPath();
  ctx.arc(17, -2, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(23, -1);
  ctx.lineTo(30, 1);
  ctx.lineTo(23, 4);
  ctx.closePath();
  ctx.fill();
  // Ears.
  ctx.beginPath();
  ctx.moveTo(13, -9);
  ctx.lineTo(15, -15);
  ctx.lineTo(18, -9);
  ctx.closePath();
  ctx.moveTo(18, -9);
  ctx.lineTo(21, -14);
  ctx.lineTo(22, -8);
  ctx.closePath();
  ctx.fill();
  // Eyes glow at night.
  ctx.fillStyle = fleeing ? '#888' : '#ff4040';
  ctx.beginPath();
  ctx.arc(19, -4, 1.8, 0, Math.PI * 2);
  ctx.arc(23, -3, 1.5, 0, Math.PI * 2);
  ctx.fill();
  if (wolf.elite) {
    ctx.strokeStyle = '#1d2026';
    ctx.lineWidth = 2;
    for (let i = 0; i < 4; i += 1) {
      ctx.beginPath();
      ctx.moveTo(-6 + i * 6, -10);
      ctx.lineTo(-4 + i * 6, -16);
      ctx.stroke();
    }
  }
  ctx.restore();
  // HP pip when hurt.
  if (wolf.hp < wolf.maxHp) {
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(wolf.x - 14, wolf.y - 26 * sc, 28, 4);
    ctx.fillStyle = '#d9534f';
    ctx.fillRect(wolf.x - 14, wolf.y - 26 * sc, 28 * Math.max(0, wolf.hp / wolf.maxHp), 4);
  }
}

function drawPlayer(ctx, state, clock) {
  const p = state.player;
  const bob = p.moving ? Math.sin(p.bob) * 2 : Math.sin(clock * 2) * 0.8;
  ctx.save();
  ctx.translate(p.x, p.y + bob * 0.5);
  // Shadow.
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(2, 12 - bob * 0.5, 14, 6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.rotate(p.facing + Math.PI / 2);
  // Cloak body.
  const hurtFlash = p.hurtT > 0 && Math.floor(clock * 20) % 2 === 0;
  ctx.fillStyle = hurtFlash ? '#ff9a8a' : PALETTE.player;
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.quadraticCurveTo(13, -8, 11, 10);
  ctx.quadraticCurveTo(0, 16, -11, 10);
  ctx.quadraticCurveTo(-13, -8, 0, -16);
  ctx.fill();
  // Hood.
  ctx.fillStyle = hurtFlash ? '#ffd0c8' : PALETTE.playerHood;
  ctx.beginPath();
  ctx.arc(0, -8, 8.5, 0, Math.PI * 2);
  ctx.fill();
  // Face shadow under hood.
  ctx.fillStyle = '#22302c';
  ctx.beginPath();
  ctx.arc(0, -6, 4.6, 0, Math.PI * 2);
  ctx.fill();
  // Eyes.
  ctx.fillStyle = '#ffe9c9';
  ctx.beginPath();
  ctx.arc(-2, -7, 1.3, 0, Math.PI * 2);
  ctx.arc(2, -7, 1.3, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Swing: an arc slash in the facing direction.
  if (p.swingT > 0) {
    const prog = 1 - p.swingT / PLAYER.swingTime;
    const a0 = p.facing - PLAYER.swingArc / 2 + prog * PLAYER.swingArc;
    const a1 = a0 + 0.7;
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.strokeStyle = p.tool === 'axe' ? 'rgba(220,230,255,0.75)' : 'rgba(255,255,255,0.55)';
    ctx.lineWidth = p.tool === 'axe' ? 7 : 5;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.arc(0, 0, PLAYER.swingRange * 0.72, a0, a1);
    ctx.stroke();
    // The tool itself.
    const ta = a0 + 0.35;
    ctx.rotate(ta);
    ctx.strokeStyle = '#7a5a34';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(PLAYER.swingRange * 0.7, 0);
    ctx.stroke();
    if (p.tool === 'axe') {
      ctx.fillStyle = '#c8d2dc';
      ctx.beginPath();
      ctx.moveTo(PLAYER.swingRange * 0.7 - 4, -7);
      ctx.lineTo(PLAYER.swingRange * 0.7 + 8, -2);
      ctx.lineTo(PLAYER.swingRange * 0.7 + 4, 6);
      ctx.lineTo(PLAYER.swingRange * 0.7 - 6, 2);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }
}

function drawParticles(ctx, state) {
  for (const pt of state.particles) {
    const a = Math.max(0, pt.life / pt.maxLife);
    ctx.globalAlpha = a;
    ctx.fillStyle = pt.color;
    ctx.beginPath();
    ctx.arc(pt.x, pt.y, pt.size * a + 0.5, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function drawGhost(ctx, state) {
  const mx = state.pointerWorldX;
  const my = state.pointerWorldY;
  if (mx === undefined) return;
  ctx.save();
  if (state.build === 'campfire') {
    const ok = canPlaceFire(state, mx, my);
    ctx.strokeStyle = ok ? 'rgba(120,255,140,0.8)' : 'rgba(255,90,80,0.8)';
    ctx.fillStyle = ok ? 'rgba(120,255,140,0.12)' : 'rgba(255,90,80,0.12)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(mx, my, 16, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(mx, my, BUILD.fireRadius * 0.4, 0, Math.PI * 2);
    ctx.globalAlpha = 0.25;
    ctx.stroke();
    ctx.globalAlpha = 1;
  } else if (state.build === 'wall' && state.wallDrag) {
    const d = state.wallDrag;
    const len = Math.hypot(d.x2 - d.x1, d.y2 - d.y1);
    let ex = d.x2;
    let ey = d.y2;
    if (len > BUILD.wall.maxLength) {
      ex = d.x1 + ((d.x2 - d.x1) / len) * BUILD.wall.maxLength;
      ey = d.y1 + ((d.y2 - d.y1) / len) * BUILD.wall.maxLength;
    }
    const ok = canPlaceWall(state, d.x1, d.y1, ex, ey);
    ctx.strokeStyle = ok ? 'rgba(120,255,140,0.9)' : 'rgba(255,90,80,0.8)';
    ctx.lineWidth = BUILD.wallThick;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(d.x1, d.y1);
    ctx.lineTo(ex, ey);
    ctx.stroke();
    ctx.fillStyle = ok ? 'rgba(120,255,140,0.2)' : 'rgba(255,90,80,0.15)';
    ctx.beginPath();
    ctx.arc(d.x1, d.y1, 8, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function drawGatherRing(ctx, state) {
  const g = state.gather;
  if (!g.node || g.progress <= 0) return;
  const node = g.node;
  const r = node.r + 12;
  ctx.strokeStyle = 'rgba(0,0,0,0.5)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(node.x, node.y - 8, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.strokeStyle = '#ffe9a8';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(node.x, node.y - 8, r, -Math.PI / 2, -Math.PI / 2 + g.progress * Math.PI * 2);
  ctx.stroke();
}

function drawRain(ctx, state) {
  const rain = state.weather.rain;
  if (rain <= 0.02) return;
  const count = Math.floor(90 * rain);
  ctx.strokeStyle = `rgba(174,194,224,${0.28 * rain})`;
  ctx.lineWidth = 1.2;
  const clock = state.clock;
  for (let i = 0; i < count; i += 1) {
    const seed = i * 137.51;
    const x = ((seed * 7 + clock * 60) % (VIEW.width + 120)) - 60;
    const y = ((seed * 13 + clock * 640) % (VIEW.height + 80)) - 40;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x - 4, y + 14);
    ctx.stroke();
  }
}

function drawCloudShadows(ctx, state) {
  // Soft drifting cloud shadows — the world's weather, readable at a glance.
  ctx.fillStyle = 'rgba(20,30,45,0.10)';
  for (const cl of state.weather.clouds) {
    const span = WORLD.width + 800;
    const x = ((cl.x + state.clock * cl.speed) % span + span) % span - 400 - state.cam.x * 0.6;
    const y = cl.y - state.cam.y * 0.6;
    ctx.beginPath();
    ctx.ellipse(x, y, cl.w / 2, cl.h / 2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(x + cl.w * 0.25, y + 6, cl.w * 0.3, cl.h * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

// ---- screens ---------------------------------------------------------------

function drawTitle(ctx, state, ui) {
  // Dim the living world behind the title.
  ctx.fillStyle = 'rgba(8,10,18,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  // Title block.
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(0,0,0,0.45)';
  ctx.fillRect(cx - 330, 150, 660, 250);
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 64px ${FONT}`;
  ctx.fillText('EMBERWOLD', cx, 235);
  ctx.fillStyle = PALETTE.gold;
  ctx.font = `600 20px ${FONT}`;
  ctx.fillText('a tiny survival', cx, 268);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 15px ${FONT}`;
  const lines = [
    'Gather wood, stone and berries. Build campfires and palisades.',
    'Cook meat over the flame. When night falls, the wolves come.',
    'Survive the days. The wilds are watching.',
  ];
  lines.forEach((l, i) => ctx.fillText(l, cx, 305 + i * 24));
  if (ui.best > 0) {
    ctx.fillStyle = PALETTE.gold;
    ctx.font = `700 16px ${FONT}`;
    ctx.fillText(`Best score: ${ui.best}`, cx, 392);
  }
  const pulse = 0.6 + Math.sin(state.clock * 3) * 0.4;
  ctx.fillStyle = `rgba(242,201,76,${pulse})`;
  ctx.font = `700 19px ${FONT}`;
  ctx.fillText('Press Space or click to begin', cx, 448);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 13px ${FONT}`;
  ctx.fillText('WASD move · mouse aim · E gather · 1/2 build · R eat · C cook · X axe · P pause', cx, 500);
}

function drawPause(ctx) {
  ctx.fillStyle = 'rgba(8,10,18,0.6)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  const cy = VIEW.height / 2;
  ctx.fillStyle = PALETTE.panel;
  ctx.beginPath();
  ctx.roundRect(cx - 190, cy - 90, 380, 180, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.15)';
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = PALETTE.text;
  ctx.font = `800 34px ${FONT}`;
  ctx.fillText('PAUSED', cx, cy - 30);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = `500 15px ${FONT}`;
  ctx.fillText('P or Esc to resume', cx, cy + 8);
  ctx.font = `500 13px ${FONT}`;
  ctx.fillText('WASD move · E gather · Space swing · 1/2 build · R eat · C cook · X axe', cx, cy + 38);
}

function drawGameOver(ctx, state, ui) {
  ctx.fillStyle = 'rgba(30,8,8,0.55)';
  ctx.fillRect(0, 0, VIEW.width, VIEW.height);
  const cx = VIEW.width / 2;
  const cy = VIEW.height / 2 - 20;
  ctx.fillStyle = PALETTE.panel;
  ctx.beginPath();
  ctx.roundRect(cx - 240, cy - 130, 480, 270, 14);
  ctx.fill();
  ctx.strokeStyle = 'rgba(217,83,79,0.5)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ff9d8a';
  ctx.font = `800 36px ${FONT}`;
  ctx.fillText('The wilds claim you', cx, cy - 86);
  const s = state.stats;
  const gathered = s.gathered.wood + s.gathered.stone + s.gathered.berry + s.gathered.meat;
  const rows = [
    [`Days survived`, `${state.day}`],
    [`Nights endured`, `${Math.max(0, state.nightCount)}`],
    [`Wolves slain`, `${s.kills}`],
    [`Resources gathered`, `${gathered}`],
    [`Structures built`, `${s.built}`],
    [`Score`, `${state.score}`],
  ];
  rows.forEach(([k, v], i) => {
    const y = cy - 44 + i * 26;
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText(k, cx - 200, y);
    ctx.fillStyle = i === rows.length - 1 ? PALETTE.gold : PALETTE.text;
    ctx.font = `800 ${i === rows.length - 1 ? 20 : 15}px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText(v, cx + 200, y);
  });
  ctx.textAlign = 'center';
  if (ui.best > 0) {
    ctx.fillStyle = PALETTE.muted;
    ctx.font = `600 14px ${FONT}`;
    ctx.fillText(`Best score: ${ui.best}`, cx, cy + 62);
  }
  const pulse = 0.6 + Math.sin(state.clock * 3) * 0.4;
  ctx.fillStyle = `rgba(242,201,76,${pulse})`;
  ctx.font = `700 17px ${FONT}`;
  ctx.fillText('Press Space to try again', cx, cy + 96);
}

// ---- the renderer ----------------------------------------------------------

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const light = makeCanvas(VIEW.width, VIEW.height);
  const lightCtx = light.getContext('2d');
  let terrain = null;
  let terrainSeed = -1;
  let dpr = 1;

  function resize() {
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = Math.round(VIEW.width * dpr);
    canvas.height = Math.round(VIEW.height * dpr);
  }
  resize();
  window.addEventListener('resize', resize);

  function drawScene(state) {
    if (terrain === null || terrainSeed !== state.seed) {
      terrain = paintTerrain(state);
      terrainSeed = state.seed;
    }
    const cam = state.cam;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = true;

    // Terrain.
    ctx.drawImage(
      terrain,
      cam.x, cam.y, VIEW.width, VIEW.height,
      0, 0, VIEW.width, VIEW.height,
    );

    drawCloudShadows(ctx, state);

    // Build ghost under everything else interactive.
    drawGhost(ctx, state);

    // Structures under actors? Walls and fires sit on the ground; draw before actors.
    for (const wall of state.walls) drawWall(ctx, wall);
    for (const fire of state.fires) drawFire(ctx, fire, state.clock);

    // Nodes.
    const viewL = cam.x - 60;
    const viewR = cam.x + VIEW.width + 60;
    const viewT = cam.y - 60;
    const viewB = cam.y + VIEW.height + 60;
    for (const node of state.nodes) {
      if (node.x < viewL || node.x > viewR || node.y < viewT || node.y > viewB) continue;
      drawNode(ctx, node, state.clock);
    }

    // Gather ring over the node being worked.
    drawGatherRing(ctx, state);

    // Wolves then player.
    for (const wolf of state.wolves) {
      if (wolf.x < viewL || wolf.x > viewR || wolf.y < viewT || wolf.y > viewB) continue;
      drawWolf(ctx, wolf, state.clock);
    }
    drawPlayer(ctx, state, state.clock);
    drawParticles(ctx, state);

    // Rain falls in screen space over the world.
    drawRain(ctx, state);

    // --- lighting: darkness with holes cut by fires and the player -------
    const dark = state.darkness;
    if (dark > 0.015) {
      lightCtx.setTransform(1, 0, 0, 1, 0, 0);
      lightCtx.clearRect(0, 0, VIEW.width, VIEW.height);
      lightCtx.fillStyle = `rgba(9,13,32,${Math.min(0.9, dark * 1.05)})`;
      lightCtx.fillRect(0, 0, VIEW.width, VIEW.height);
      lightCtx.globalCompositeOperation = 'destination-out';
      const punch = (wx, wy, r, strength = 1) => {
        const sx = wx - cam.x;
        const sy = wy - cam.y;
        if (sx < -r || sy < -r || sx > VIEW.width + r || sy > VIEW.height + r) return;
        const grad = lightCtx.createRadialGradient(sx, sy, r * 0.15, sx, sy, r);
        grad.addColorStop(0, `rgba(0,0,0,${strength})`);
        grad.addColorStop(0.6, `rgba(0,0,0,${strength * 0.55})`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        lightCtx.fillStyle = grad;
        lightCtx.beginPath();
        lightCtx.arc(sx, sy, r, 0, Math.PI * 2);
        lightCtx.fill();
      };
      for (const fire of state.fires) punch(fire.x, fire.y, BUILD.fireRadius * 1.15, 0.95);
      punch(state.player.x, state.player.y, 120, 0.5);
      lightCtx.globalCompositeOperation = 'source-over';
      ctx.drawImage(light, 0, 0, VIEW.width, VIEW.height);
    }

    // Warm firelight and dusk tint laid over the dark.
    if (dark > 0.05 || state.warmth > 0.05) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (const fire of state.fires) {
        const sx = fire.x - cam.x;
        const sy = fire.y - cam.y;
        const r = 150;
        const grad = ctx.createRadialGradient(sx, sy, 6, sx, sy, r);
        grad.addColorStop(0, 'rgba(255,160,70,0.20)');
        grad.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(sx, sy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }
    if (state.warmth > 0.03) {
      ctx.fillStyle = `rgba(255,150,70,${state.warmth * 0.10})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }
    // Cold blue cast deep at night.
    if (state.phase === 'night' || state.darkness > 0.6) {
      ctx.fillStyle = `rgba(60,80,160,${(state.darkness - 0.55) * 0.25})`;
      ctx.fillRect(0, 0, VIEW.width, VIEW.height);
    }

    // Fireflies at night — they drift around the player and fires.
    if (state.darkness > 0.4) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const px = state.player.x - cam.x;
      const py = state.player.y - cam.y;
      for (let i = 0; i < 18; i += 1) {
        const seed = i * 61.7;
        const fx = px + Math.sin(state.clock * 0.7 + seed) * (60 + (i % 5) * 30) + Math.cos(state.clock * 0.4 + seed * 2) * 40;
        const fy = py + Math.cos(state.clock * 0.6 + seed * 1.3) * (50 + (i % 4) * 26) + Math.sin(state.clock * 0.5 + seed) * 30;
        const blink = 0.5 + Math.sin(state.clock * 3 + seed * 3) * 0.5;
        ctx.fillStyle = `rgba(190,255,140,${0.25 + blink * 0.4})`;
        ctx.beginPath();
        ctx.arc(fx, fy, 1.6 + blink, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    // Subtle vignette.
    const vg = ctx.createRadialGradient(VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.45, VIEW.width / 2, VIEW.height / 2, VIEW.height * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.28)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, VIEW.width, VIEW.height);

    // Low-health pulse.
    if (state.player.hp < 30 && !state.player.dead) {
      const pulse = 0.5 + Math.sin(state.clock * 6) * 0.2;
      ctx.strokeStyle = `rgba(213,83,79,${pulse * 0.5})`;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, VIEW.width - 10, VIEW.height - 10);
    }
  }

  /** Draw one frame. `screen` is 'title' | 'play' | 'pause' | 'over'; `ui` carries { best }. */
  function draw(state, screen, ui = {}) {
    drawScene(state);
    if (screen === 'play') drawHUD(ctx, state);
    if (screen === 'title') drawTitle(ctx, state, ui);
    else if (screen === 'pause') drawPause(ctx);
    else if (screen === 'over') drawGameOver(ctx, state, ui);
  }

  return { draw, resize };
}
