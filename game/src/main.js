// Boot and the one loop: input is read every frame, the world advances in fixed 1/60 s steps
// (several in a slow frame, none in a fast one), and the renderer paints what is there. The
// game moves between four screens: title, play, paused and game over.
//
// ?seed=N fixes the world. ?shot=cover|gather|night|over|title (with &seed=N) stages that
// scene instead of running the loop, paints it twice and sets window.__shotReady for a
// screenshot.
import { STEP, STORAGE } from './config.js';
import { createWorld } from './world.js';
import { createInput, ACTION_CONFIRM, ACTION_PAUSE } from './input.js';
import { createRenderer } from './render.js';
import { stageShot } from './shots.js';
import { ensureAudio, sfx } from './audio.js';

/** The longest frame the loop catches up on; a longer stall (a hidden tab) is dropped. */
const MAX_FRAME = 0.25;

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const canvas = document.getElementById('game');
const status = document.getElementById('status');
const world = createWorld(seed);
const renderer = createRenderer(canvas);
const input = createInput(canvas);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(STORAGE.bestKey) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(STORAGE.bestKey, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

/** Screen-pixel pointer position → world coordinates through the camera. */
function pointerWorld() {
  const cam = world.state.cam;
  return {
    x: input.pointer.x + cam.x,
    y: input.pointer.y + cam.y,
  };
}

function buildCmd() {
  const move = input.move();
  const w = pointerWorld();
  world.state.pointerWorldX = w.x;
  world.state.pointerWorldY = w.y;
  return {
    mx: w.x,
    my: w.y,
    moveX: move.x,
    moveY: move.y,
    gather: input.gatherHeld(),
    actions: input.takeActions(),
  };
}

/** World events → sound effects and screen-reader announcements. */
function handleEvents(events) {
  for (const e of events) {
    if (e === 'gather') sfx.gather();
    else if (e === 'gatherDone') sfx.pickup();
    else if (e === 'swing') sfx.swing();
    else if (e === 'wolfHit') sfx.hit();
    else if (e === 'wolfKill') sfx.wolfDie();
    else if (e === 'swingHit') sfx.hit();
    else if (e === 'playerHurt') sfx.hurt();
    else if (e === 'playerDead') sfx.death();
    else if (e === 'build') sfx.build();
    else if (e === 'deny') sfx.deny();
    else if (e === 'eat') sfx.eat();
    else if (e === 'cookStart') sfx.cook();
    else if (e === 'cookDone') sfx.craft();
    else if (e === 'craft') sfx.craft();
    else if (e === 'phase:night') sfx.night();
    else if (e === 'phase:dawn') sfx.dawn();
    else if (e === 'howl') sfx.wolfGrowl();
    else if (e === 'wolfSpawn') sfx.wolfGrowl();
    else if (e === 'wallHit' || e === 'wallBreak') sfx.hit();
    else if (e === 'ui') sfx.ui();
  }
}

function runShot(name) {
  const scene = stageShot(name, world);
  const w = pointerWorld();
  world.state.pointerWorldX = w.x;
  world.state.pointerWorldY = w.y;
  let painted = 0;
  function paint() {
    renderer.draw(world.state, scene.screen, { best: readBest() });
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let screen = 'title';
  let best = readBest();
  let accumulator = 0;
  let last = performance.now();

  function announce(message) {
    status.textContent = message;
  }

  function startGame() {
    world.reset();
    accumulator = 0;
    screen = 'play';
    sfx.ui();
    announce('Emberwold. Day 1. Gather wood and stone, and build a campfire before dark.');
  }

  function endGame() {
    screen = 'over';
    if (world.state.score > best) {
      best = world.state.score;
      saveBest(best);
    }
    sfx.death();
    announce(`Game over. Score ${world.state.score}. Best ${best}.`);
  }

  /** Route one-shot UI actions (confirm/pause) for the current screen. */
  function handleScreenActions(actions) {
    for (const a of actions) {
      if (a === ACTION_CONFIRM) {
        if (screen === 'title' || screen === 'over') startGame();
        else if (screen === 'pause') {
          screen = 'play';
          sfx.ui();
        }
      } else if (a === ACTION_PAUSE) {
        if (screen === 'play') {
          screen = 'pause';
          sfx.ui();
          announce('Paused.');
        } else if (screen === 'pause') {
          screen = 'play';
          sfx.ui();
        }
      }
    }
    // The world only sees gameplay actions; confirm/pause are consumed here.
    return actions.filter((a) => a !== ACTION_CONFIRM && a !== ACTION_PAUSE);
  }

  function frame(now) {
    requestAnimationFrame(frame);
    accumulator += Math.min((now - last) / 1000, MAX_FRAME);
    last = now;

    const cmd = buildCmd();
    cmd.actions = handleScreenActions(cmd.actions);

    // Gameplay only advances on the play screen; title/pause/over leave the world still.
    if (screen === 'play') {
      while (accumulator >= STEP) {
        const events = world.step(STEP, cmd);
        handleEvents(events);
        if (world.state.over) endGame();
        accumulator -= STEP;
        if (screen !== 'play') break;
      }
      if (accumulator > STEP * 4) accumulator = STEP * 4;
    } else {
      accumulator = 0;
      input.takeActions(); // drain any queued actions so they don't fire later
    }

    renderer.draw(world.state, screen, { best });
  }

  // Leaving the tab pauses a running game rather than letting the dark come unseen.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && screen === 'play') {
      screen = 'pause';
      announce('Paused.');
    }
  });

  // First gesture unlocks audio.
  const unlock = () => {
    ensureAudio();
    window.removeEventListener('pointerdown', unlock);
    window.removeEventListener('keydown', unlock);
  };
  window.addEventListener('pointerdown', unlock);
  window.addEventListener('keydown', unlock);

  announce('Emberwold. Press Space or click to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
