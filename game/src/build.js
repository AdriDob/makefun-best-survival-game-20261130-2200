// Structures the player builds: campfires and palisade walls. Placement is validated against
// the world (in bounds, not in the pond, clear of nodes and other structures, within reach of
// the player) and paid for from the inventory up front. Walls are line segments the wolf AI
// collides with and chews through; fires throw light at night and keep the cold and the wolves
// at bay.

import { BUILD, WORLD } from './config.js';

export const STRUCT_FIRE = 'fire';
export const STRUCT_WALL = 'wall';

function inPond(x, y, terrain, pad = 26) {
  const p = terrain.pond;
  const dx = (x - p.x) / (p.rx + pad);
  const dy = (y - p.y) / (p.ry + pad);
  return dx * dx + dy * dy < 1;
}

function nearNode(nodes, x, y, radius) {
  for (const n of nodes) {
    const dx = n.x - x;
    const dy = n.y - y;
    if (dx * dx + dy * dy < (radius + n.r * 0.6) * (radius + n.r * 0.6)) return true;
  }
  return false;
}

function nearStructure(fires, walls, x, y, radius) {
  for (const f of fires) {
    const d = Math.hypot(f.x - x, f.y - y);
    if (d < radius + 40) return true;
  }
  for (const w of walls) {
    const d = distToSegment(x, y, w.x1, w.y1, w.x2, w.y2);
    if (d < radius + BUILD.wallThick) return true;
  }
  return false;
}

function nearPlayer(state, x, y) {
  const p = state.player;
  return Math.hypot(p.x - x, p.y - y) <= BUILD.placeRange;
}

/** Distance from point (px,py) to segment (x1,y1)-(x2,y2). */
export function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = lenSq === 0 ? 0 : ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

function validPoint(state, x, y, pad) {
  if (x < 30 || y < 30 || x > WORLD.width - 30 || y > WORLD.height - 30) return false;
  if (inPond(x, y, state.terrain, pad)) return false;
  if (!nearPlayer(state, x, y)) return false;
  return true;
}

/** Can a campfire go at (x, y)? Checks overlap with nodes and structures too. */
export function canPlaceFire(state, x, y) {
  if (!validPoint(state, x, y, 40)) return false;
  if (nearNode(state.nodes, x, y, 30)) return false;
  if (nearStructure(state.fires, state.walls, x, y, 46)) return false;
  return true;
}

/**
 * Can a wall run from (x1,y1) to (x2,y2)? Both ends must be valid ground, the segment must be
 * long enough, and neither end may sit inside a node or another structure.
 */
export function canPlaceWall(state, x1, y1, x2, y2) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  if (len < BUILD.wall.minLength || len > BUILD.wall.maxLength) return false;
  if (!validPoint(state, x1, y1, 10) || !validPoint(state, x2, y2, 10)) return false;
  if (nearNode(state.nodes, x1, y1, 24) || nearNode(state.nodes, x2, y2, 24)) return false;
  const midX = (x1 + x2) / 2;
  const midY = (y1 + y2) / 2;
  if (nearStructure(state.fires, state.walls, midX, midY, 18)) return false;
  if (nearStructure(state.fires, state.walls, x1, y1, 18) || nearStructure(state.fires, state.walls, x2, y2, 18)) return false;
  return true;
}

export function placeFire(state, x, y) {
  if (!canPlaceFire(state, x, y)) return false;
  if (!payCost(state, BUILD.campfire.cost)) return false;
  state.fires.push({ x, y, born: state.clock });
  return true;
}

export function placeWall(state, x1, y1, x2, y2) {
  if (!canPlaceWall(state, x1, y1, x2, y2)) return false;
  if (!payCost(state, BUILD.wall.cost)) return false;
  state.walls.push({ x1, y1, x2, y2, hp: BUILD.wallHp, maxHp: BUILD.wallHp });
  return true;
}

function payCost(state, cost) {
  for (const [key, amount] of Object.entries(cost)) {
    if ((state.inv[key] ?? 0) < amount) return false;
  }
  for (const [key, amount] of Object.entries(cost)) state.inv[key] -= amount;
  return true;
}

export function litFires(state) {
  return state.fires;
}

/** Push a circle at (x,y) with `radius` out of every wall; returns corrected {x,y}. */
export function resolveWalls(x, y, radius, walls) {
  let nx = x;
  let ny = y;
  for (let pass = 0; pass < 2; pass += 1) {
    for (const w of walls) {
      if (w.hp <= 0) continue;
      const d = distToSegment(nx, ny, w.x1, w.y1, w.x2, w.y2);
      const min = radius + BUILD.wallThick / 2;
      if (d >= min || d === 0) continue;
      // Push along the segment normal, away from the wall.
      const dx = w.x2 - w.x1;
      const dy = w.y2 - w.y1;
      const len = Math.hypot(dx, dy) || 1;
      let ox = -(dy / len);
      let oy = dx / len;
      // Orient the normal toward the point.
      const mx = nx - (w.x1 + w.x2) / 2;
      const my = ny - (w.y1 + w.y2) / 2;
      if (ox * mx + oy * my < 0) {
        ox = -ox;
        oy = -oy;
      }
      const push = min - d;
      nx += ox * push;
      ny += oy * push;
    }
  }
  nx = Math.max(20, Math.min(WORLD.width - 20, nx));
  ny = Math.max(20, Math.min(WORLD.height - 20, ny));
  return { x: nx, y: ny };
}
