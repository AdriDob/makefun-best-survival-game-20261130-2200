// Gatherable nodes: trees, rocks and berry bushes scattered over the world. A node has a few
// charges; holding gather beside it fills a progress ring and each finished gather takes one
// charge and pays its yield. An emptied node becomes a stump or bare rock and regrows after a
// while, so the woodline is never exhausted for long.

import { NODE, WORLD, YIELDS } from './config.js';

export const KIND_TREE = 'tree';
export const KIND_ROCK = 'rock';
export const KIND_BUSH = 'bush';

const CHARGES = { [KIND_TREE]: NODE.treeCharges, [KIND_ROCK]: NODE.rockCharges, [KIND_BUSH]: NODE.bushCharges };
const RESPAWN = { [KIND_TREE]: NODE.treeRespawn, [KIND_ROCK]: NODE.rockRespawn, [KIND_BUSH]: NODE.bushRespawn };

function farFromPond(x, y, terrain, margin) {
  const p = terrain.pond;
  const dx = (x - p.x) / (p.rx + margin);
  const dy = (y - p.y) / (p.ry + margin);
  return dx * dx + dy * dy > 1;
}

function farFromOther(nodes, x, y, minDist) {
  for (const n of nodes) {
    const dx = n.x - x;
    const dy = n.y - y;
    if (dx * dx + dy * dy < minDist * minDist) return false;
  }
  return true;
}

/** Scatter the node field once at world creation; the layout never changes afterwards. */
export function createNodes(random, terrain) {
  const nodes = [];
  const counts = { [KIND_TREE]: 120, [KIND_ROCK]: 46, [KIND_BUSH]: 60 };
  const spacing = { [KIND_TREE]: 95, [KIND_ROCK]: 130, [KIND_BUSH]: 110 };
  const margin = 70;
  for (const kind of [KIND_TREE, KIND_ROCK, KIND_BUSH]) {
    let attempts = 0;
    let placed = 0;
    while (placed < counts[kind] && attempts < counts[kind] * 30) {
      attempts += 1;
      const x = margin + random() * (WORLD.width - margin * 2);
      const y = margin + random() * (WORLD.height - margin * 2);
      if (!farFromPond(x, y, terrain, 60)) continue;
      if (!farFromOther(nodes, x, y, spacing[kind])) continue;
      nodes.push({
        kind,
        x,
        y,
        r: kind === KIND_TREE ? 26 : kind === KIND_ROCK ? 24 : 22,
        charges: CHARGES[kind],
        respawn: 0,
        grow: 0,
        seed: Math.floor(random() * 1e9),
        sway: random() * Math.PI * 2,
      });
      placed += 1;
    }
  }
  return nodes;
}

/** The node a gather attempt at (x, y) would work on, or null. */
export function gatherTarget(nodes, x, y, reach = NODE.reach) {
  let best = null;
  let bestDist = reach;
  for (const node of nodes) {
    if (node.charges <= 0) continue;
    const d = Math.hypot(node.x - x, node.y - y) - node.r * 0.5;
    if (d < bestDist) {
      bestDist = d;
      best = node;
    }
  }
  return best;
}

/** What a finished gather on this node pays, as { wood, stone, berry }. */
export function yieldFor(kind) {
  return YIELDS[kind];
}

/** Advance respawn and regrow timers; called once per fixed step. */
export function updateNodes(nodes, dt) {
  for (const node of nodes) {
    if (node.charges > 0) continue;
    node.respawn -= dt;
    if (node.respawn <= 0) {
      node.grow += dt;
      if (node.grow >= NODE.growTime) {
        node.charges = CHARGES[node.kind];
        node.grow = 0;
        node.respawn = 0;
      }
    }
  }
}

/** Begin (or restart) the respawn countdown after a node is emptied. */
export function emptyNode(node) {
  node.charges = 0;
  node.grow = 0;
  node.respawn = RESPAWN[node.kind];
}
