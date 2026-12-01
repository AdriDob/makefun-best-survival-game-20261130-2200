// Every tuning number, name and colour in one place. The world is a fixed 2400x1600 area seen
// through a 1280x720 camera window; all rules below are in world units or seconds.

export const WORLD = { width: 2400, height: 1600 };
export const VIEW = { width: 1280, height: 720 };

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;

export const PLAYER = {
  radius: 15,
  speed: 215,
  hp: 100,
  hunger: 100,
  /** Hunger drained per second while awake and moving or idle alike. */
  hungerDrain: 100 / 420,
  /** Extra drain multiplier at night away from a lit campfire (the cold). */
  nightDrain: 1.9,
  regenHp: 0.55, // per second while hunger is high and not starving
  regenMinHunger: 55,
  hurtInvuln: 0.6,
  swingRange: 76,
  swingArc: Math.PI * 0.9, // radians of the attack arc
  swingTime: 0.28, // seconds the swing animation lasts
  swingCooldown: 0.48,
  hurtKnockback: 240,
};

export const NODE = {
  /** How close the player must stand to gather, in world units. */
  reach: 78,
  gatherTime: 0.85, // seconds of holding to finish one gather
  treeCharges: 3,
  rockCharges: 3,
  bushCharges: 2,
  /** World units around a node where it cannot be built over. */
  clearRadius: 46,
  treeRespawn: 55,
  rockRespawn: 65,
  bushRespawn: 40,
  growTime: 14, // a stump or bare rock takes this long to become gatherable again
};

export const YIELDS = {
  tree: { wood: 2, stone: 0, berry: 0 },
  rock: { wood: 0, stone: 2, berry: 0 },
  bush: { wood: 0, stone: 0, berry: 2 },
};

export const BUILD = {
  campfire: { cost: { wood: 6 }, radius: 0 },
  wall: { cost: { wood: 3, stone: 1 }, minLength: 34, maxLength: 170 },
  /** How far from the player a structure may be placed. */
  placeRange: 240,
  wallHp: 60,
  wallThick: 14,
  fireRadius: 300, // wolves keep their distance inside this radius of a lit fire
  fireWarmth: 230, // inside this radius the cold drain bonus does not apply
};

export const WOLF = {
  hp: 4,
  speed: 158,
  damage: 11,
  attackRange: 30,
  attackCooldown: 1.05,
  /** Seconds between spawn attempts at night; scales down with each night survived. */
  spawnEvery: 16,
  spawnEveryMin: 8,
  maxAlive: 7,
  /** A lit campfire this close makes a wolf hang back and circle instead of charging. */
  fireFear: 190,
  leash: 620, // wolves further than this from every fire and the player give up and wander off
};

export const DAYNIGHT = {
  day: 150,
  dusk: 14,
  night: 96,
  dawn: 12,
  /** Hunger multiplier away from fire at night, beyond PLAYER.nightDrain on the base rate. */
};

export const SCORE = {
  perDay: 100,
  perKill: 25,
  perResource: 1,
};

export const STORAGE = { bestKey: 'emberwold.best' };

export const PALETTE = {
  grassA: '#3d6b35',
  grassB: '#35602e',
  grassLight: '#47803c',
  dirt: '#6b5335',
  dirtDark: '#5a452b',
  water: '#2e5d7a',
  waterDeep: '#254a63',
  trunk: '#5d4128',
  pineA: '#2c5c33',
  pineB: '#3a7440',
  pineC: '#48894c',
  rock: '#8d8f96',
  rockDark: '#6f7278',
  bush: '#3f7d3a',
  berry: '#d64545',
  player: '#e8e4da', // cloak
  playerHood: '#3f8f7a',
  wolf: '#4a5160',
  wolfBelly: '#6a7280',
  steak: '#c98d5a',
  wood: '#8a5a2b',
  stone: '#9aa0a8',
  meat: '#b5534a',
  fireOuter: '#ff8c3a',
  fireInner: '#ffd76a',
  hp: '#d9534f',
  hunger: '#e8a13c',
  panel: 'rgba(16,20,28,0.72)',
  text: '#eef1f5',
  muted: '#9aa3b2',
  gold: '#f2c94c',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
