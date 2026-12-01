// The world's rules and state, with no drawing and no browser in it: the clock and phases, the
// player, gatherable nodes, structures, wolves, weather, camera, score and the message log.
// step() advances one fixed step against a command object built by main.js and returns the
// events that happened (strings) so the caller can play sounds without the world knowing about
// audio or screens. The terrain layout is generated once from the seed; reset() restores a
// fresh run on the same world.

import {
  BUILD, DAYNIGHT, NODE, PLAYER, SCORE, VIEW, WOLF, WORLD,
} from './config.js';
import { createRandom } from './random.js';
import { createNodes, emptyNode, gatherTarget, updateNodes, yieldFor } from './nodes.js';
import { canPlaceFire, canPlaceWall, placeFire, placeWall } from './build.js';
import { edgeSpawnPoint, spawnWolf, updateWolves, WOLF_DEAD } from './wolves.js';
import {
  applySwingHit, craftAxe, createPlayer, eatFood, fireWarmthAt, movePlayer,
  nearestFireDist, startSwing, updatePlayerTimers, updateVitals,
} from './player.js';
import { CYCLE, PHASE_DAWN, PHASE_DAY, PHASE_DUSK, PHASE_NIGHT, darkness, isNight, phaseAt, warmth } from './daynight.js';

const COOK_TIME = 2.6;
const MAX_PARTICLES = 420;
const MAX_LOG = 40;

export const EVENT_PLAYER_DEAD = 'playerDead';

function pushLog(state, text) {
  state.log.push({ text, t: state.clock });
  if (state.log.length > MAX_LOG) state.log.splice(0, state.log.length - MAX_LOG);
}

function totalGathered(stats) {
  let sum = 0;
  for (const key of Object.keys(stats.gathered)) sum += stats.gathered[key];
  return sum;
}

function computeScore(state) {
  return state.day * SCORE.perDay + state.stats.kills * SCORE.perKill + totalGathered(state.stats.gathered);
}

/** The static terrain: the pond and the ground decorations the renderer pre-draws. */
function createTerrain(random) {
  const pond = {
    x: 350 + random() * (WORLD.width - 700),
    y: 350 + random() * (WORLD.height - 700),
    rx: 120 + random() * 90,
    ry: 80 + random() * 60,
  };
  const decor = [];
  const kinds = ['tuft', 'tuft', 'flower', 'flower', 'stone', 'mushroom', 'tuft'];
  for (let i = 0; i < 520; i += 1) {
    const x = 30 + random() * (WORLD.width - 60);
    const y = 30 + random() * (WORLD.height - 60);
    const p = pond;
    const dx = (x - p.x) / (p.rx + 30);
    const dy = (y - p.y) / (p.ry + 30);
    if (dx * dx + dy * dy < 1) continue;
    decor.push({ x, y, kind: kinds[Math.floor(random() * kinds.length)], v: random() });
  }
  return { pond, decor };
}

export function createWorld(seed) {
  const random = createRandom(seed);
  const terrain = createTerrain(random);
  const nodes = createNodes(random, terrain);

  const state = {
    clock: 0,
    day: 1,
    nightCount: 0,
    phase: PHASE_DAY,
    phaseT: 0,
    darkness: 0,
    warmth: 0,
    night: false,
    player: createPlayer(),
    inv: { wood: 0, stone: 0, berry: 0, meat: 0, steak: 0 },
    nodes,
    fires: [],
    walls: [],
    wolves: [],
    particles: [],
    log: [],
    weather: { rain: 0, rainHold: 0, rainWait: 70 + random() * 60, clouds: [] },
    cam: { x: 0, y: 0 },
    gather: { node: null, progress: 0 },
    cooking: 0, // seconds cooked so far, -1 when not cooking
    build: 'hand', // 'hand' | 'campfire' | 'wall'
    wallDrag: null, // { x1, y1, x2, y2 } while the mouse button is held
    spawnT: 10,
    stats: { kills: 0, gathered: { wood: 0, stone: 0, berry: 0, meat: 0 }, built: 0 },
    prompt: '',
    promptKey: '',
    score: 0,
    over: false,
    seed,
    terrain,
  };

  // Clouds are pure functions of the clock: deterministic, no state to keep.
  for (let i = 0; i < 7; i += 1) {
    state.weather.clouds.push({
      x: random() * (WORLD.width + 800) - 400,
      y: 60 + random() * 300,
      w: 220 + random() * 260,
      h: 46 + random() * 40,
      speed: 6 + random() * 9,
      seed: random() * 100,
    });
  }

  function reset() {
    state.clock = DAYNIGHT.dawn + 6; // start mid-morning of day 1
    state.day = 1;
    state.nightCount = 0;
    state.player = createPlayer();
    state.player.x = WORLD.width / 2;
    state.player.y = WORLD.height / 2;
    state.inv = { wood: 0, stone: 0, berry: 0, meat: 0, steak: 0 };
    for (const node of nodes) {
      node.charges = node.kind === 'tree' ? NODE.treeCharges : node.kind === 'rock' ? NODE.rockCharges : NODE.bushCharges;
      node.respawn = 0;
      node.grow = 0;
    }
    state.fires = [];
    state.walls = [];
    state.wolves = [];
    state.particles = [];
    state.log = [];
    state.weather.rain = 0;
    state.weather.rainHold = 0;
    state.weather.rainWait = 60 + random() * 70;
    state.gather = { node: null, progress: 0 };
    state.cooking = -1;
    state.build = 'hand';
    state.wallDrag = null;
    state.spawnT = 9;
    state.stats = { kills: 0, gathered: { wood: 0, stone: 0, berry: 0, meat: 0 }, built: 0 };
    state.prompt = '';
    state.promptKey = '';
    state.score = 0;
    state.over = false;
    pushLog(state, 'Day 1. Gather wood and stone, build a campfire before dark.');
    const { phase, t } = phaseAt(state.clock);
    state.phase = phase;
    state.phaseT = t;
    state.night = isNight(phase);
    state.darkness = darkness(phase, t);
    state.warmth = warmth(phase, t);
  }

  function spawnParticles(x, y, color, count, speed = 120, size = 3, grav = 260) {
    for (let i = 0; i < count; i += 1) {
      if (state.particles.length >= MAX_PARTICLES) state.particles.shift();
      const a = random() * Math.PI * 2;
      const v = speed * (0.4 + random() * 0.8);
      state.particles.push({
        x, y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v - 40,
        life: 0.4 + random() * 0.4,
        maxLife: 0.8,
        size: size * (0.6 + random() * 0.8),
        color,
        grav,
      });
    }
  }

  function tryGather(dt, cmd, events) {
    const p = state.player;
    if (!cmd.gather || p.dead) {
      state.gather.progress = Math.max(0, state.gather.progress - dt * 2);
      if (state.gather.progress === 0) state.gather.node = null;
      return;
    }
    const node = gatherTarget(state.nodes, p.x, p.y);
    if (node === null) {
      state.gather.progress = Math.max(0, state.gather.progress - dt * 3);
      state.gather.node = null;
      return;
    }
    if (state.gather.node !== node) {
      state.gather.node = node;
      state.gather.progress = 0;
    }
    // Face what you are gathering.
    p.facing = Math.atan2(node.y - p.y, node.x - p.x);
    state.gather.progress += dt / NODE.gatherTime;
    if (state.gather.progress >= 1) {
      state.gather.progress = 0;
      node.charges -= 1;
      if (node.charges <= 0) emptyNode(node);
      const yield_ = yieldFor(node.kind);
      state.inv.wood += yield_.wood;
      state.inv.stone += yield_.stone;
      state.inv.berry += yield_.berry;
      state.stats.gathered.wood += yield_.wood;
      state.stats.gathered.stone += yield_.stone;
      state.stats.gathered.berry += yield_.berry;
      events.push('gather');
      spawnParticles(node.x, node.y - 10, node.kind === 'bush' ? '#d64545' : '#c9a86a', 8, 110, 3, 200);
      if (node.charges <= 0) {
        pushLog(state, `The ${node.kind} is used up — it will regrow.`);
      }
    }
  }

  function tryCook(dt, events) {
    const p = state.player;
    const near = nearestFireDist(state, p.x, p.y) <= 96;
    if (state.cooking >= 0) {
      if (!near || state.inv.meat <= 0 || p.dead) {
        state.cooking = -1;
        return;
      }
      state.cooking += dt;
      if (state.cooking >= COOK_TIME) {
        state.cooking = -1;
        state.inv.meat -= 1;
        state.inv.steak += 1;
        events.push('cookDone');
        spawnParticles(p.x, p.y - 20, '#ffb35a', 10, 60, 3, -60);
      }
      return;
    }
    if (near && state.inv.meat > 0 && !p.dead) {
      // prompt only; the 'cook' action starts it
    }
  }

  function handleActions(cmd, events) {
    const p = state.player;
    for (const action of cmd.actions) {
      if (action === 'swing') {
        if (startSwing(state)) events.push('swing');
      } else if (action === 'eat') {
        const ate = eatFood(state);
        if (ate) {
          events.push('eat');
          spawnParticles(p.x, p.y - 16, '#9fd67a', 8, 70, 3, -80);
        } else {
          events.push('deny');
        }
      } else if (action === 'cook') {
        if (state.cooking < 0 && nearestFireDist(state, p.x, p.y) <= 96 && state.inv.meat > 0) {
          state.cooking = 0;
          events.push('cookStart');
        } else {
          events.push('deny');
        }
      } else if (action === 'craftAxe') {
        if (craftAxe(state)) {
          events.push('craft');
          pushLog(state, 'Crafted a flint axe — swings hit harder now.');
        } else {
          events.push('deny');
        }
      } else if (action === 'build:hand') {
        state.build = 'hand';
        state.wallDrag = null;
        events.push('ui');
      } else if (action === 'build:campfire') {
        state.build = 'campfire';
        state.wallDrag = null;
        events.push('ui');
      } else if (action === 'build:wall') {
        state.build = 'wall';
        state.wallDrag = null;
        events.push('ui');
      } else if (action === 'pointerDown') {
        if (p.dead) continue;
        if (state.build === 'campfire') {
          if (placeFire(state, cmd.mx, cmd.my)) {
            state.stats.built += 1;
            events.push('build');
            pushLog(state, 'Campfire built — its light keeps wolves at bay.');
          } else {
            events.push('deny');
          }
        } else if (state.build === 'wall') {
          state.wallDrag = { x1: cmd.mx, y1: cmd.my, x2: cmd.mx, y2: cmd.my };
        } else {
          // Bare click swings toward the pointer.
          p.facing = Math.atan2(cmd.my - p.y, cmd.mx - p.x);
          if (startSwing(state)) events.push('swing');
        }
      } else if (action === 'pointerUp') {
        if (state.build === 'wall' && state.wallDrag !== null) {
          const d = state.wallDrag;
          state.wallDrag = null;
          // Clamp the drag length to the allowed maximum.
          const len = Math.hypot(d.x2 - d.x1, d.y2 - d.y1);
          let ex = d.x2;
          let ey = d.y2;
          if (len > BUILD.wall.maxLength) {
            ex = d.x1 + ((d.x2 - d.x1) / len) * BUILD.wall.maxLength;
            ey = d.y1 + ((d.y2 - d.y1) / len) * BUILD.wall.maxLength;
          }
          if (placeWall(state, d.x1, d.y1, ex, ey)) {
            state.stats.built += 1;
            events.push('build');
            pushLog(state, 'Palisade wall raised.');
          } else {
            events.push('deny');
          }
        }
      }
    }
  }

  function spawnLogic(dt, events) {
    // Wolves only stir while the sun is down.
    if (state.phase === PHASE_NIGHT && !state.player.dead) {
      const cap = Math.min(WOLF.maxAlive, 2 + state.nightCount);
      const alive = state.wolves.filter((w) => w.state !== WOLF_DEAD).length;
      state.spawnT -= dt;
      if (state.spawnT <= 0 && alive < cap) {
        const every = Math.max(WOLF.spawnEveryMin, WOLF.spawnEvery - state.nightCount * 0.8);
        state.spawnT = every * (0.7 + random() * 0.6);
        const pt = edgeSpawnPoint(state, random);
        if (pt !== null) {
          const elite = state.nightCount >= 3 && random() < 0.22;
          spawnWolf(state, pt.x, pt.y, elite);
          events.push('wolfSpawn');
          if (state.wolves.filter((w) => w.state !== WOLF_DEAD).length === 1) {
            pushLog(state, 'You hear wolves in the dark…');
            events.push('howl');
          }
        }
      }
    }
    const wolfEvents = [];
    updateWolves(state, dt, random, wolfEvents);
    for (const e of wolfEvents) events.push(e);
  }

  function updateWeather(dt) {
    const w = state.weather;
    if (w.rainHold > 0) {
      w.rainHold -= dt;
      w.rain = Math.min(1, w.rain + dt * 0.5);
      if (w.rainHold <= 0) w.rainWait = 55 + random() * 75;
    } else if (w.rain > 0) {
      w.rain = Math.max(0, w.rain - dt * 0.12);
    } else {
      w.rainWait -= dt;
      if (w.rainWait <= 0) w.rainHold = 14 + random() * 10;
    }
  }

  function updatePrompt() {
    const p = state.player;
    if (p.dead) {
      state.prompt = '';
      state.promptKey = '';
      return;
    }
    // Priority: immediate dangers and context actions first.
    const wolvesNear = state.wolves.some((w) => w.state !== WOLF_DEAD && Math.hypot(w.x - p.x, w.y - p.y) < 200);
    if (wolvesNear && state.build !== 'hand') {
      state.prompt = 'Wolves close! Press 3 for your hands. '; // appended below by build branch
      state.promptKey = 'wolf';
    }
    const node = gatherTarget(state.nodes, p.x, p.y);
    if (node !== null) {
      const name = node.kind === 'tree' ? 'wood' : node.kind === 'rock' ? 'stone' : 'berries';
      state.prompt = `Hold E — gather ${name}`;
      state.promptKey = 'gather';
      return;
    }
    if (nearestFireDist(state, p.x, p.y) <= 96 && state.inv.meat > 0 && state.cooking < 0) {
      state.prompt = 'Press C — cook raw meat';
      state.promptKey = 'cook';
      return;
    }
    if (state.build === 'campfire') {
      state.prompt = `Click — place campfire (${BUILD.campfire.cost.wood} wood)`;
      state.promptKey = 'build';
      return;
    }
    if (state.build === 'wall') {
      state.prompt = `Drag — raise palisade (${BUILD.wall.cost.wood} wood, ${BUILD.wall.cost.stone} stone)`;
      state.promptKey = 'build';
      return;
    }
    if (state.cooking >= 0) {
      state.prompt = 'Cooking… stay near the fire';
      state.promptKey = 'cook';
      return;
    }
    if (p.hunger < 25 && state.inv.berry + state.inv.steak > 0) {
      state.prompt = 'Press R — eat';
      state.promptKey = 'eat';
      return;
    }
    if (p.tool === 'hand' && state.inv.wood >= 3 && state.inv.stone >= 2) {
      state.prompt = 'Press X — craft flint axe (3 wood, 2 stone)';
      state.promptKey = 'craft';
      return;
    }
    if (wolvesNear) {
      state.prompt = 'Wolves near — Space or click to swing';
      state.promptKey = 'wolf';
      return;
    }
    state.prompt = state.day <= 1 && state.clock < CYCLE * 0.4 ? 'WASD move · mouse aim · E gather · 1/2 build · Space swing' : '';
    state.promptKey = '';
  }

  /**
   * One fixed step. `cmd` is { mx, my, moveX, moveY, gather, actions[] } where mx/my are the
   * mouse in world space and actions are strings from input.js ('swing', 'eat', 'cook',
   * 'craftAxe', 'build:*', 'pointerDown', 'pointerUp'). Returns the events as strings.
   */
  function step(dt, cmd) {
    const events = [];
    if (state.over) return events;

    // --- clock and phases -------------------------------------------------
    const before = phaseAt(state.clock);
    state.clock += dt;
    const now = phaseAt(state.clock);
    if (now.phase !== before.phase) {
      state.day += now.phase === PHASE_DAWN ? 1 : 0;
      if (now.phase === PHASE_NIGHT) {
        state.nightCount += 1;
        pushLog(state, `Night ${state.nightCount} falls. The wolves are hunting.`);
        events.push('phase:night');
      } else if (now.phase === PHASE_DAWN) {
        pushLog(state, `Day ${state.day}. You survived the night.`);
        events.push('phase:dawn');
        for (const w of state.wolves) {
          if (w.state !== WOLF_DEAD) w.state = 'flee';
        }
      } else if (now.phase === PHASE_DUSK) {
        pushLog(state, 'Dusk. Build a fire and stand ready.');
        events.push('phase:dusk');
      }
    }
    state.phase = now.phase;
    state.phaseT = now.t;
    state.night = isNight(now.phase);
    state.darkness = darkness(now.phase, now.t);
    state.warmth = warmth(now.phase, now.t);

    handleActions(cmd, events);

    // --- player ------------------------------------------------------------
    const p = state.player;
    if (!p.dead) {
      movePlayer(state, dt, cmd.mx, cmd.my, cmd.moveX, cmd.moveY);
      const landed = updatePlayerTimers(state, dt);
      if (landed) {
        state.stats.kills += applySwingHit(state, events);
      }
      const warm = fireWarmthAt(state, p.x, p.y);
      updateVitals(state, dt, warm);
      if (p.dead) {
        events.push(EVENT_PLAYER_DEAD);
        pushLog(state, 'You collapsed. The wold goes quiet.');
      }
    } else {
      state.over = true;
    }

    // Wall drag preview follows the mouse.
    if (state.wallDrag !== null) {
      state.wallDrag.x2 = cmd.mx;
      state.wallDrag.y2 = cmd.my;
    }

    tryGather(dt, cmd, events);
    tryCook(dt, events);
    spawnLogic(dt, events);
    updateNodes(state.nodes, dt);
    updateWeather(dt);

    // --- particles ---------------------------------------------------------
    for (let i = state.particles.length - 1; i >= 0; i -= 1) {
      const pt = state.particles[i];
      pt.life -= dt;
      if (pt.life <= 0) {
        state.particles.splice(i, 1);
        continue;
      }
      pt.vy += pt.grav * dt;
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
    }

    // --- camera ------------------------------------------------------------
    const targetX = Math.max(0, Math.min(WORLD.width - VIEW.width, p.x - VIEW.width / 2));
    const targetY = Math.max(0, Math.min(WORLD.height - VIEW.height, p.y - VIEW.height / 2));
    const k = Math.min(1, dt * 6);
    state.cam.x += (targetX - state.cam.x) * k;
    state.cam.y += (targetY - state.cam.y) * k;

    state.score = computeScore(state);
    updatePrompt();
    return events;
  }

  reset();
  return { state, reset, step };
}
