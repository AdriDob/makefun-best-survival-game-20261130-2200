// Keyboard and pointer input. Held keys give a move vector; the mouse is tracked in screen
// pixels and converted to world space by the caller (it needs the camera). One-shot presses are
// queued as named actions and taken once by the loop, so a press between two frames is never
// lost and never counted twice. Pointer down/up edges drive building placement.

export const ACTION_CONFIRM = 'confirm';
export const ACTION_PAUSE = 'pause';

const MOVE_UP = new Set(['KeyW', 'ArrowUp']);
const MOVE_DOWN = new Set(['KeyS', 'ArrowDown']);
const MOVE_LEFT = new Set(['KeyA', 'ArrowLeft']);
const MOVE_RIGHT = new Set(['KeyD', 'ArrowRight']);
const CONFIRM = new Set(['Space', 'Enter']);
const PAUSE = new Set(['KeyP', 'Escape']);
const GATHER = new Set(['KeyE', 'KeyF']);
const SWING = new Set(['KeyQ']);
const EAT = new Set(['KeyR']);
const COOK = new Set(['KeyC']);
const CRAFT_AXE = new Set(['KeyX']);
const BUILD_HAND = new Set(['Digit3', 'Backquote']);
const BUILD_FIRE = new Set(['Digit1']);
const BUILD_WALL = new Set(['Digit2']);

export function createInput(target) {
  const held = new Set();
  const pointer = { x: 0, y: 0, down: false, downAt: null, upAt: null, moved: false };
  let actions = [];

  window.addEventListener('keydown', (event) => {
    if (MOVE_UP.has(event.code) || MOVE_DOWN.has(event.code) || MOVE_LEFT.has(event.code) || MOVE_RIGHT.has(event.code)) {
      held.add(event.code);
    } else if (CONFIRM.has(event.code)) {
      if (!event.repeat) actions.push(ACTION_CONFIRM);
    } else if (PAUSE.has(event.code)) {
      if (!event.repeat) actions.push(ACTION_PAUSE);
    } else if (GATHER.has(event.code)) {
      held.add(event.code);
    } else if (SWING.has(event.code)) {
      if (!event.repeat) actions.push('swing');
    } else if (EAT.has(event.code)) {
      if (!event.repeat) actions.push('eat');
    } else if (COOK.has(event.code)) {
      if (!event.repeat) actions.push('cook');
    } else if (CRAFT_AXE.has(event.code)) {
      if (!event.repeat) actions.push('craftAxe');
    } else if (BUILD_HAND.has(event.code)) {
      actions.push('build:hand');
    } else if (BUILD_FIRE.has(event.code)) {
      actions.push('build:campfire');
    } else if (BUILD_WALL.has(event.code)) {
      actions.push('build:wall');
    } else return;
    event.preventDefault();
  });
  window.addEventListener('keyup', (event) => {
    held.delete(event.code);
  });
  // A key released while the tab is hidden never sends keyup: let go of everything on blur.
  window.addEventListener('blur', () => {
    held.clear();
    pointer.down = false;
  });

  function toLocal(event) {
    const rect = target.getBoundingClientRect();
    return {
      x: ((event.clientX - rect.left) / rect.width) * 1280,
      y: ((event.clientY - rect.top) / rect.height) * 720,
    };
  }

  window.addEventListener('pointermove', (event) => {
    const p = toLocal(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.moved = true;
  });
  target.addEventListener('pointerdown', (event) => {
    const p = toLocal(event);
    pointer.x = p.x;
    pointer.y = p.y;
    pointer.down = true;
    pointer.downAt = { x: p.x, y: p.y };
    actions.push('pointerDown');
  });
  window.addEventListener('pointerup', (event) => {
    if (!pointer.down) return;
    pointer.down = false;
    pointer.upAt = { x: pointer.x, y: pointer.y };
    actions.push('pointerUp');
  });
  target.addEventListener('contextmenu', (event) => event.preventDefault());

  return {
    pointer,
    /** -1..1 move vector from the held keys (normalised by the caller). */
    move() {
      const has = (set) => [...held].some((c) => set.has(c));
      return {
        x: (has(MOVE_RIGHT) ? 1 : 0) - (has(MOVE_LEFT) ? 1 : 0),
        y: (has(MOVE_DOWN) ? 1 : 0) - (has(MOVE_UP) ? 1 : 0),
      };
    },
    gatherHeld() {
      return [...held].some((c) => GATHER.has(c));
    },
    /** The queued one-shot actions since the last call. */
    takeActions() {
      const taken = actions;
      actions = [];
      return taken;
    },
  };
}
