// The player: movement, vitals (health and hunger), the melee swing, eating, cooking and the
// flint axe craft. Everything here mutates state.player / state.inv and reports what happened
// through the shared `events` array so main.js can play the right sound.

import { BUILD, PLAYER, WORLD } from './config.js';
import { resolveWalls } from './build.js';

export function createPlayer() {
  return {
    x: WORLD.width / 2,
    y: WORLD.height / 2,
    vx: 0,
    vy: 0,
    hp: PLAYER.hp,
    hunger: PLAYER.hunger,
    facing: -Math.PI / 2,
    moving: false,
    swingT: 0,
    swingCd: 0,
    pendingHit: -1, // seconds until the swing lands
    hurtT: 0,
    iframes: 0,
    dead: false,
    bob: 0,
    tool: 'hand', // 'hand' | 'axe'
    eatCd: 0,
  };
}

/** Move the player, collide with walls and world bounds, and face the mouse. */
export function movePlayer(state, dt, mx, my, moveX, moveY) {
  const p = state.player;
  let dx = moveX;
  let dy = moveY;
  const len = Math.hypot(dx, dy);
  if (len > 1) { dx /= len; dy /= len; }
  p.vx = dx * PLAYER.speed;
  p.vy = dy * PLAYER.speed;
  p.moving = len > 0.01;
  if (p.moving) p.bob += dt * 11;

  let nx = p.x + p.vx * dt;
  let ny = p.y + p.vy * dt;
  const fixed = resolveWalls(nx, ny, PLAYER.radius, state.walls);
  nx = Math.max(PLAYER.radius + 4, Math.min(WORLD.width - PLAYER.radius - 4, fixed.x));
  ny = Math.max(PLAYER.radius + 4, Math.min(WORLD.height - PLAYER.radius - 4, fixed.y));
  p.x = nx;
  p.y = ny;

  p.facing = Math.atan2(my - p.y, mx - p.x);
}

/** Hunger drains over time — faster at night away from a fire — and health follows hunger. */
export function updateVitals(state, dt, nearWarmth) {
  const p = state.player;
  if (p.dead) return;
  let drain = PLAYER.hungerDrain; // hunger points per second
  if (state.night && !nearWarmth) drain *= PLAYER.nightDrain;
  if (state.weather.rain > 0.4) drain *= 1.08; // cold rain digs deeper
  p.hunger = Math.max(0, p.hunger - drain * dt);

  if (p.hunger <= 0) {
    p.hp -= 2.2 * dt; // starving
  } else if (p.hunger >= PLAYER.regenMinHunger && p.hp < PLAYER.hp) {
    p.hp = Math.min(PLAYER.hp, p.hp + PLAYER.regenHp * dt);
  }
  if (p.hunger <= 0 && p.hp <= 0) {
    p.hp = 0;
    p.dead = true;
  }
}

/** Advance swing, hurt and cooldown timers. */
export function updatePlayerTimers(state, dt) {
  const p = state.player;
  if (p.swingCd > 0) p.swingCd -= dt;
  if (p.swingT > 0) p.swingT -= dt;
  if (p.hurtT > 0) p.hurtT -= dt;
  if (p.iframes > 0) p.iframes -= dt;
  if (p.eatCd > 0) p.eatCd -= dt;
  if (p.pendingHit >= 0) {
    p.pendingHit -= dt;
    if (p.pendingHit < 0) {
      p.pendingHit = -1;
      return true; // the swing lands now
    }
  }
  return false;
}

/** Begin a swing if the cooldown allows; returns true when a swing started. */
export function startSwing(state) {
  const p = state.player;
  if (p.dead || p.swingCd > 0) return false;
  p.swingCd = p.tool === 'axe' ? PLAYER.swingCooldown + 0.12 : PLAYER.swingCooldown;
  p.swingT = PLAYER.swingTime;
  p.pendingHit = PLAYER.swingTime * 0.45;
  return true;
}

/** Damage and knockback every wolf inside the swing arc. Returns kills for scoring. */
export function applySwingHit(state, events) {
  const p = state.player;
  const damage = p.tool === 'axe' ? 3 : 1;
  const reach = PLAYER.swingRange;
  const halfArc = PLAYER.swingArc / 2;
  let kills = 0;
  for (const wolf of state.wolves) {
    if (wolf.state === 'dead') continue;
    const dx = wolf.x - p.x;
    const dy = wolf.y - p.y;
    const d = Math.hypot(dx, dy);
    if (d > reach + 14) continue;
    let ang = Math.atan2(dy, dx) - p.facing;
    while (ang > Math.PI) ang -= Math.PI * 2;
    while (ang < -Math.PI) ang += Math.PI * 2;
    if (Math.abs(ang) > halfArc) continue;
    const kx = dx / (d || 1);
    const ky = dy / (d || 1);
    wolf.x += kx * 26;
    wolf.y += ky * 26;
    wolf.hp -= damage;
    wolf.hurtT = 0.28;
    state.particles.push({
      x: wolf.x, y: wolf.y, vx: kx * 90, vy: ky * 90 - 40,
      life: 0.5, maxLife: 0.5, size: 4, color: '#c94f4f', grav: 300,
    });
    if (wolf.hp <= 0) {
      wolf.state = 'dead';
      wolf.deadT = 0;
      kills += 1;
      events.push('wolfKill');
      // Raw meat drops where the wolf fell.
      state.inv.meat += wolf.elite ? 2 : 1;
      state.stats.gathered.meat += wolf.elite ? 2 : 1;
      state.log.push({ text: 'The wolf drops raw meat — cook it at a campfire.', t: state.clock });
    } else {
      events.push('wolfHit');
    }
  }
  events.push('swingHit');
  return kills;
}

/** Eat the best food available: cooked steak first, then berries. Returns what was eaten. */
export function eatFood(state) {
  const p = state.player;
  if (p.dead || p.eatCd > 0) return null;
  if (state.inv.steak > 0) {
    state.inv.steak -= 1;
    p.hunger = Math.min(100, p.hunger + 55);
    p.hp = Math.min(PLAYER.hp, p.hp + 18);
    p.eatCd = 0.9;
    return 'steak';
  }
  if (state.inv.berry > 0) {
    state.inv.berry -= 1;
    p.hunger = Math.min(100, p.hunger + 22);
    p.eatCd = 0.9;
    return 'berry';
  }
  return null;
}

/** Craft the flint axe once, for 3 wood and 2 stone. Returns true on success. */
export function craftAxe(state) {
  const p = state.player;
  if (p.tool === 'axe') return false;
  if (state.inv.wood < 3 || state.inv.stone < 2) return false;
  state.inv.wood -= 3;
  state.inv.stone -= 2;
  p.tool = 'axe';
  return true;
}

/** Distance to the nearest lit campfire, or Infinity. */
export function nearestFireDist(state, x, y) {
  let best = Infinity;
  for (const f of state.fires) {
    const d = Math.hypot(f.x - x, f.y - y);
    if (d < best) best = d;
  }
  return best;
}

/** Inside fire warmth (no cold drain) or fire radius (wolves fear it)? */
export function fireWarmthAt(state, x, y) {
  return nearestFireDist(state, x, y) <= BUILD.fireWarmth;
}

export function clampToWorld(x, y, radius = PLAYER.radius) {
  return {
    x: Math.max(radius + 4, Math.min(WORLD.width - radius - 4, x)),
    y: Math.max(radius + 4, Math.min(WORLD.height - radius - 4, y)),
  };
}
