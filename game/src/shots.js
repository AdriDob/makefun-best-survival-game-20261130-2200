// The screenshot scenes behind ?shot=cover|gather|night|over|title. Each one stages a real
// moment of the game — resources in the pack, a fire lit, wolves closing — by writing the same
// state the rules write, then lets the normal renderer paint it. Same seed, same frame, every
// time, which is what makes the screenshots repeatable.

import { BUILD, VIEW, WORLD } from './config.js';
import { PHASE_DAY, PHASE_DUSK, PHASE_NIGHT, darkness, phaseAt, warmth, isNight, CYCLE } from './daynight.js';
import { DAYNIGHT } from './config.js';
import { spawnWolf } from './wolves.js';

function centerCamera(state) {
  const p = state.player;
  state.cam.x = Math.max(0, Math.min(WORLD.width - VIEW.width, p.x - VIEW.width / 2));
  state.cam.y = Math.max(0, Math.min(WORLD.height - VIEW.height, p.y - VIEW.height / 2));
}

/** Put the clock at a chosen phase of a chosen day and refresh the derived fields. */
function setClock(state, day, phaseSecondsInto) {
  // phaseSecondsInto: seconds into the whole cycle desired.
  state.clock = (day - 1) * CYCLE + phaseSecondsInto;
  const { phase, t } = phaseAt(state.clock);
  state.phase = phase;
  state.phaseT = t;
  state.night = isNight(phase);
  state.darkness = darkness(phase, t);
  state.warmth = warmth(phase, t);
}

const DAY_MORNING = DAYNIGHT.dawn + 30; // mid-morning
const NIGHT_MID = DAYNIGHT.dawn + DAYNIGHT.day + DAYNIGHT.dusk + DAYNIGHT.night * 0.45;

function addFire(state, x, y) {
  state.fires.push({ x, y, born: state.clock });
}

function addWall(state, x1, y1, x2, y2) {
  state.walls.push({ x1, y1, x2, y2, hp: BUILD.wallHp, maxHp: BUILD.wallHp });
}

function stageCover(world) {
  const s = world.state;
  world.reset();
  setClock(s, 2, DAY_MORNING);
  s.day = 2;
  s.nightCount = 1;
  const p = s.player;
  p.x = WORLD.width / 2 + 120;
  p.y = WORLD.height / 2 - 60;
  p.facing = Math.PI; // facing left, toward the threat
  // Stocked pack: the HUD inventory row shows a working survival kit.
  s.inv = { wood: 14, stone: 9, berry: 6, meat: 1, steak: 2 };
  p.tool = 'axe';
  // A camp and a partial palisade — something gathered AND something built.
  addFire(s, p.x - 70, p.y + 46);
  addWall(s, p.x - 150, p.y - 90, p.x - 60, p.y - 128);
  addWall(s, p.x - 60, p.y - 128, p.x + 40, p.y - 132);
  // Two wolves closing from the west — the threat on screen.
  spawnWolf(s, p.x - 260, p.y - 40, false);
  spawnWolf(s, p.x - 300, p.y + 90, true);
  s.wolves[0].state = 'hunt';
  s.wolves[1].state = 'hunt';
  s.wolves[0].facing = 0;
  s.wolves[1].facing = 0;
  s.stats.kills = 3;
  s.stats.gathered = { wood: 22, stone: 11, berry: 9, meat: 4 };
  s.prompt = 'Wolves near — Space or click to swing';
  s.promptKey = 'wolf';
  s.pointerWorldX = p.x + 200;
  s.pointerWorldY = p.y - 120;
  centerCamera(s);
  return { screen: 'play', best: 0 };
}

function stageGather(world) {
  const s = world.state;
  world.reset();
  setClock(s, 1, DAYNIGHT.dawn + DAYNIGHT.day * 0.45);
  const p = s.player;
  // Stand the player beside the biggest-looking tree near the middle of the map.
  let best = null;
  let bestD = Infinity;
  for (const n of s.nodes) {
    if (n.kind !== 'tree' || n.charges <= 0) continue;
    const d = Math.hypot(n.x - WORLD.width / 2, n.y - WORLD.height / 2);
    if (d < bestD) { bestD = d; best = n; }
  }
  if (best) {
    p.x = best.x + 52;
    p.y = best.y + 20;
    p.facing = Math.atan2(best.y - p.y, best.x - p.x);
    s.gather.node = best;
    s.gather.progress = 0.62; // mid-swing: the progress ring reads at a glance
  } else {
    p.x = WORLD.width / 2;
    p.y = WORLD.height / 2;
  }
  s.inv = { wood: 8, stone: 5, berry: 4, meat: 0, steak: 1 };
  s.prompt = 'Hold E — gather wood';
  s.promptKey = 'gather';
  s.pointerWorldX = p.x + 160;
  s.pointerWorldY = p.y - 100;
  centerCamera(s);
  return { screen: 'play', best: 0 };
}

function stageNight(world) {
  const s = world.state;
  world.reset();
  setClock(s, 3, NIGHT_MID);
  s.day = 3;
  s.nightCount = 2;
  const p = s.player;
  p.x = WORLD.width / 2 - 40;
  p.y = WORLD.height / 2 + 30;
  p.hp = 74;
  p.hunger = 58;
  p.facing = -0.6;
  s.inv = { wood: 10, stone: 6, berry: 3, meat: 2, steak: 1 };
  p.tool = 'axe';
  // The camp: fire between the player and the wolves, a wall on one side.
  addFire(s, p.x + 30, p.y - 26);
  addWall(s, p.x - 120, p.y - 60, p.x - 40, p.y - 96);
  // Three wolves pressing in — one already inside knife range.
  spawnWolf(s, p.x - 130, p.y - 70, false);
  spawnWolf(s, p.x - 190, p.y + 40, false);
  spawnWolf(s, p.x - 90, p.y + 120, true);
  for (const w of s.wolves) {
    w.state = 'hunt';
    w.facing = Math.atan2(p.y - w.y, p.x - w.x);
  }
  s.stats.kills = 6;
  s.stats.gathered = { wood: 31, stone: 18, berry: 12, meat: 7 };
  s.prompt = 'Wolves near — Space or click to swing';
  s.promptKey = 'wolf';
  s.pointerWorldX = p.x + 140;
  s.pointerWorldY = p.y - 140;
  centerCamera(s);
  return { screen: 'play', best: 0 };
}

function stageOver(world) {
  const s = world.state;
  world.reset();
  setClock(s, 4, DAY_MORNING);
  s.day = 4;
  s.nightCount = 3;
  const p = s.player;
  p.x = WORLD.width / 2;
  p.y = WORLD.height / 2;
  p.hp = 0;
  p.hunger = 0;
  p.dead = true;
  s.over = true;
  s.stats.kills = 9;
  s.stats.gathered = { wood: 46, stone: 27, berry: 19, meat: 11 };
  s.stats.built = 7;
  s.score = s.day * 100 + s.stats.kills * 25 + 46 + 27 + 19 + 11;
  s.pointerWorldX = p.x;
  s.pointerWorldY = p.y;
  centerCamera(s);
  return { screen: 'over', best: 0 };
}

function stageTitle(world) {
  const s = world.state;
  world.reset();
  setClock(s, 1, DAYNIGHT.dawn + DAYNIGHT.day * 0.3);
  const p = s.player;
  p.x = WORLD.width / 2;
  p.y = WORLD.height / 2 + 40;
  // A welcoming first camp behind the title: fire and a wall, no threat yet.
  addFire(s, p.x - 60, p.y + 40);
  addWall(s, p.x - 140, p.y - 70, p.x - 50, p.y - 96);
  centerCamera(s);
  return { screen: 'title', best: 0 };
}

const STAGES = {
  cover: stageCover,
  gather: stageGather,
  night: stageNight,
  over: stageOver,
  title: stageTitle,
};

/**
 * Set `world` to the named scene and return the screen to draw over it. Any name that is not
 * a known stage falls back to the title, so a bad ?shot= can never break the page.
 */
export function stageShot(name, world) {
  const stage = STAGES[name] ?? stageTitle;
  return stage(world);
}
