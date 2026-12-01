// The day-night clock: one cycle is dawn, day, dusk, night, and the world asks this module what
// phase the clock is in and how dark it should be. Everything here is a pure function of the
// cycle clock so the render, the wolf spawner and the hunger rules all agree on the same sky.

import { DAYNIGHT } from './config.js';

export const PHASE_DAWN = 'dawn';
export const PHASE_DAY = 'day';
export const PHASE_DUSK = 'dusk';
export const PHASE_NIGHT = 'night';

const ORDER = [PHASE_DAWN, PHASE_DAY, PHASE_DUSK, PHASE_NIGHT];
const LENGTHS = {
  [PHASE_DAWN]: DAYNIGHT.dawn,
  [PHASE_DAY]: DAYNIGHT.day,
  [PHASE_DUSK]: DAYNIGHT.dusk,
  [PHASE_NIGHT]: DAYNIGHT.night,
};
export const CYCLE = DAYNIGHT.dawn + DAYNIGHT.day + DAYNIGHT.dusk + DAYNIGHT.night;

/** { phase, t } for `clock` seconds into the cycle: t runs 0..1 through that phase. */
export function phaseAt(clock) {
  let t = ((clock % CYCLE) + CYCLE) % CYCLE;
  for (const phase of ORDER) {
    const len = LENGTHS[phase];
    if (t < len) return { phase, t: t / len };
    t -= len;
  }
  return { phase: PHASE_DAY, t: 0 };
}

export function isNight(phase) {
  return phase === PHASE_NIGHT || phase === PHASE_DUSK;
}

/**
 * How much of the scene the darkness layer should cover, 0 (full day) to ~0.8 (deep night).
 * Dawn and dusk ramp smoothly so the light never pops.
 */
export function darkness(phase, t) {
  switch (phase) {
    case PHASE_DAY:
      return 0;
    case PHASE_DAWN:
      return 0.42 * (1 - t);
    case PHASE_DUSK:
      return 0.3 + 0.28 * t;
    case PHASE_NIGHT:
      return t < 0.15 ? 0.58 + (0.74 - 0.58) * (t / 0.15) : 0.74;
    default:
      return 0;
  }
}

/** A warm multiplier for the scene tint: 1 neutral, higher at dusk, cooler at night. */
export function warmth(phase, t) {
  if (phase === PHASE_DUSK) return 0.5 + 0.5 * t;
  if (phase === PHASE_NIGHT) return 0.15;
  if (phase === PHASE_DAWN) return 0.4 * (1 - t);
  return 0;
}
