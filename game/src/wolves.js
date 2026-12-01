// The wolves: the night's threat. They spawn at the map's edge while it is dark, fan out toward
// the player, and are held at a wary distance by lit campfires. They bite whatever is closest —
// the player, or a palisade wall they can chew through — and melt away at dawn.

import { BUILD, WOLF, WORLD } from './config.js';
import { distToSegment } from './build.js';

export const WOLF_WANDER = 'wander';
export const WOLF_HUNT = 'hunt';
export const WOLF_CIRCLE = 'circle'; // kept at bay by a campfire
export const WOLF_FLEE = 'flee'; // dawn has broken
export const WOLF_DEAD = 'dead';

const EDGE_MARGIN = 60;

export function spawnWolf(state, x, y, elite = false) {
  const night = state.nightCount;
  state.wolves.push({
    x,
    y,
    elite,
    hp: elite ? WOLF.hp + 3 : WOLF.hp,
    maxHp: elite ? WOLF.hp + 3 : WOLF.hp,
    speed: WOLF.speed + night * 6 + (elite ? 26 : 0),
    state: WOLF_WANDER,
    attackCd: 0,
    hurtT: 0,
    seed: Math.random() * 1000,
    facing: 0,
    deadT: 0,
    targetWall: null,
    orbitA: Math.random() * Math.PI * 2,
  });
}

/** Pick a spawn point on the world edge, far from the player and any fire. */
export function edgeSpawnPoint(state, random) {
  const p = state.player;
  for (let tries = 0; tries < 20; tries += 1) {
    const side = Math.floor(random() * 4);
    let x;
    let y;
    if (side === 0) { x = EDGE_MARGIN; y = random() * WORLD.height; }
    else if (side === 1) { x = WORLD.width - EDGE_MARGIN; y = random() * WORLD.height; }
    else if (side === 2) { x = random() * WORLD.width; y = EDGE_MARGIN; }
    else { x = random() * WORLD.width; y = WORLD.height - EDGE_MARGIN; }
    if (Math.hypot(x - p.x, y - p.y) < 520) continue;
    let nearFire = false;
    for (const f of state.fires) {
      if (Math.hypot(x - f.x, y - f.y) < BUILD.fireRadius) { nearFire = true; break; }
    }
    if (!nearFire) return { x, y };
  }
  return null;
}

function nearestFireDist(state, x, y) {
  let best = Infinity;
  for (const f of state.fires) {
    const d = Math.hypot(x - f.x, y - f.y);
    if (d < best) best = d;
  }
  return best;
}

function wallBetweenPlayer(state, wx, wy) {
  const p = state.player;
  for (const w of state.walls) {
    if (w.hp <= 0) continue;
    // Is the wall segment close to the line from wolf to player?
    const d = distToSegment((wx + p.x) / 2, (wy + p.y) / 2, w.x1, w.y1, w.x2, w.y2);
    const reach = Math.hypot(p.x - wx, p.y - wy) / 2 + 8;
    if (d < reach + BUILD.wallThick / 2) return w;
  }
  return null;
}

/** One fixed step for every wolf. Returns events the caller turns into sound/log lines. */
export function updateWolves(state, dt, random, events) {
  const p = state.player;
  for (const wolf of state.wolves) {
    if (wolf.state === WOLF_DEAD) {
      wolf.deadT += dt;
      continue;
    }
    if (wolf.hurtT > 0) wolf.hurtT -= dt;
    if (wolf.attackCd > 0) wolf.attackCd -= dt;

    const dx = p.x - wolf.x;
    const dy = p.y - wolf.y;
    const distPlayer = Math.hypot(dx, dy);
    wolf.facing = Math.atan2(dy, dx);

    // Nearest living wall to gnaw on.
    let wall = null;
    let wallDist = Infinity;
    for (const w of state.walls) {
      if (w.hp <= 0) continue;
      const d = distToSegment(wolf.x, wolf.y, w.x1, w.y1, w.x2, w.y2);
      if (d < wallDist) { wallDist = d; wall = w; }
    }

    if (wolf.state === WOLF_FLEE) {
      // Run for the nearest edge and despawn there.
      const ex = wolf.x < WORLD.width / 2 ? -1 : 1;
      const ey = wolf.y < WORLD.height / 2 ? -1 : 1;
      wolf.x += ex * wolf.speed * 1.5 * dt;
      wolf.y += ey * wolf.speed * 1.5 * dt;
      if (wolf.x < -40 || wolf.x > WORLD.width + 40 || wolf.y < -40 || wolf.y > WORLD.height + 40) {
        wolf.state = WOLF_DEAD;
        wolf.deadT = 999;
      }
      continue;
    }

    // Fire fear: a lit campfire within reach turns a charge into a nervous orbit.
    const fireD = nearestFireDist(state, wolf.x, wolf.y);
    if (fireD < WOLF.fireFear && distPlayer > WOLF.attackRange) {
      wolf.state = WOLF_CIRCLE;
    } else if (wolf.state === WOLF_CIRCLE && fireD > WOLF.fireFear + 40) {
      wolf.state = WOLF_HUNT;
    }

    let mx = 0;
    let my = 0;
    let speed = wolf.speed;

    if (wolf.state === WOLF_CIRCLE) {
      // Orbit the fire at its fear radius, drifting toward the player slowly.
      wolf.orbitA += dt * 0.9;
      const fx = state.fires[0] ? state.fires[0].x : wolf.x;
      const fy = state.fires[0] ? state.fires[0].y : wolf.y;
      const want = WOLF.fireFear * 0.85;
      const cx = fx + Math.cos(wolf.orbitA) * want;
      const cy = fy + Math.sin(wolf.orbitA) * want * 0.8;
      mx = cx - wolf.x;
      my = cy - wolf.y;
      speed *= 0.7;
      if (distPlayer < 120) {
        mx = dx;
        my = dy;
        speed = wolf.speed * 0.8;
      }
    } else if (distPlayer < 620 || wolf.state === WOLF_HUNT) {
      wolf.state = WOLF_HUNT;
      mx = dx;
      my = dy;
    } else {
      wolf.state = WOLF_WANDER;
      mx = Math.cos(wolf.seed + state.clock * 0.3) * 100;
      my = Math.sin(wolf.seed * 1.7 + state.clock * 0.23) * 100;
    }

    const len = Math.hypot(mx, my);
    if (len > 1) {
      wolf.x += (mx / len) * speed * dt;
      wolf.y += (my / len) * speed * dt;
    }

    // Walls are solid: wolves slide along them instead of passing through.
    const fixed = resolveWolfWalls(wolf, state.walls);
    wolf.x = fixed.x;
    wolf.y = fixed.y;

    // Chew a wall that stands between the wolf and the player.
    if (wall !== null && wallDist < BUILD.wallThick / 2 + 20) {
      const block = wallBetweenPlayer(state, wolf.x, wolf.y);
      if (block === wall && distPlayer > 60) {
        if (wolf.attackCd <= 0) {
          wolf.attackCd = 1.3;
          block.hp -= wolf.elite ? 12 : 8;
          events.push('wallHit');
          if (block.hp <= 0) {
            events.push('wallBreak');
            state.walls.splice(state.walls.indexOf(block), 1);
          }
        }
        continue;
      }
    }

    // Bite the player.
    if (distPlayer < WOLF.attackRange + 6 && wolf.attackCd <= 0 && p.hurtT <= 0 && !p.dead) {
      wolf.attackCd = WOLF.attackCooldown;
      p.hp -= wolf.damage;
      p.hurtT = 0.35;
      p.iframes = PLAYER_INVULN;
      const kx = dx / (distPlayer || 1);
      const ky = dy / (distPlayer || 1);
      p.x += kx * 14;
      p.y += ky * 14;
      events.push('playerHurt');
      if (p.hp <= 0) {
        p.hp = 0;
        p.dead = true;
        events.push('playerDead');
      }
    }
  }

  // Cull the long-dead.
  for (let i = state.wolves.length - 1; i >= 0; i -= 1) {
    if (state.wolves[i].state === WOLF_DEAD && state.wolves[i].deadT > 2.5) {
      state.wolves.splice(i, 1);
    }
  }
}

const PLAYER_INVULN = 0.7;

/** Push a wolf (radius ~13) out of wall segments, like resolveWalls but for wolves. */
function resolveWolfWalls(wolf, walls) {
  let nx = wolf.x;
  let ny = wolf.y;
  const radius = 13;
  for (const w of walls) {
    if (w.hp <= 0) continue;
    const d = distToSegment(nx, ny, w.x1, w.y1, w.x2, w.y2);
    const min = radius + BUILD.wallThick / 2;
    if (d >= min || d === 0) continue;
    const dx = w.x2 - w.x1;
    const dy = w.y2 - w.y1;
    const len = Math.hypot(dx, dy) || 1;
    let ox = -(dy / len);
    let oy = dx / len;
    const mx = nx - (w.x1 + w.x2) / 2;
    const my = ny - (w.y1 + w.y2) / 2;
    if (ox * mx + oy * my < 0) { ox = -ox; oy = -oy; }
    const push = min - d;
    nx += ox * push;
    ny += oy * push;
  }
  return {
    x: Math.max(10, Math.min(WORLD.width - 10, nx)),
    y: Math.max(10, Math.min(WORLD.height - 10, ny)),
  };
}

/** Damage a wolf; returns true if this hit killed it. */
export function damageWolf(state, wolf, amount, kx, ky) {
  wolf.hp -= amount;
  wolf.hurtT = 0.25;
  wolf.x += kx * 10;
  wolf.y += ky * 10;
  if (wolf.hp <= 0 && wolf.state !== WOLF_DEAD) {
    wolf.state = WOLF_DEAD;
    wolf.deadT = 0;
    return true;
  }
  return false;
}
