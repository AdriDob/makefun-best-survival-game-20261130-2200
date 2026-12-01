// Procedural sound: every effect is synthesised with the Web Audio API, so the game needs no
// audio files at all. The context is created lazily on the first user gesture (browsers refuse
// audio before that) and every call is a no-op until it exists, so the game is silent, never
// broken, where audio is unavailable.

let ctx = null;
let master = null;

export function ensureAudio() {
  if (ctx !== null) {
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return;
  }
  try {
    const Ctor = window.AudioContext ?? window.webkitAudioContext;
    if (!Ctor) return;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0.4;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
}

function tone(freq, dur, type = 'sine', gain = 0.2, slide = 0) {
  if (ctx === null) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slide !== 0) osc.frequency.exponentialRampToValueAtTime(Math.max(30, freq + slide), t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

function noise(dur, gain = 0.2, lowpass = 1200) {
  if (ctx === null) return;
  const t = ctx.currentTime;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = lowpass;
  const g = ctx.createGain();
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(t);
}

export const sfx = {
  ui() { tone(520, 0.07, 'triangle', 0.12); },
  gather() { noise(0.09, 0.22, 900); tone(180, 0.08, 'triangle', 0.14, -60); },
  pickup() { tone(660, 0.06, 'sine', 0.14); tone(880, 0.09, 'sine', 0.1); },
  swing() { noise(0.12, 0.1, 2400); },
  hit() { noise(0.1, 0.3, 700); tone(120, 0.1, 'square', 0.12, -40); },
  hurt() { tone(220, 0.18, 'sawtooth', 0.2, -120); noise(0.12, 0.2, 500); },
  build() { noise(0.16, 0.26, 800); tone(140, 0.12, 'triangle', 0.16, -40); },
  craft() { tone(440, 0.08, 'triangle', 0.16); tone(660, 0.1, 'triangle', 0.14); tone(880, 0.14, 'triangle', 0.12); },
  eat() { noise(0.08, 0.16, 1400); tone(300, 0.1, 'sine', 0.1, 120); },
  cook() { noise(0.3, 0.1, 2000); tone(500, 0.2, 'sine', 0.06, 200); },
  wolfGrowl() { tone(90, 0.5, 'sawtooth', 0.14, -30); noise(0.4, 0.12, 300); },
  wolfDie() { tone(300, 0.3, 'sawtooth', 0.16, -220); noise(0.2, 0.2, 600); },
  night() { tone(330, 0.6, 'sine', 0.1, -140); },
  dawn() { tone(392, 0.4, 'sine', 0.1, 160); },
  death() { tone(200, 0.9, 'sawtooth', 0.2, -160); noise(0.5, 0.2, 400); },
  deny() { tone(160, 0.12, 'square', 0.12, -40); },
};
