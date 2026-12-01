// Synthesised sound for Emberfall — no audio files, no network.
// Every effect is a small WebAudio recipe (oscillator + noise + envelope),
// and a soft two-note pad drifts underneath at night. Created lazily on
// the first user gesture so browsers allow it.
let ctx = null;
let master = null;
let muted = false;
let padNodes = null;

function ensure() {
  if (ctx) {
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  }
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    master.connect(ctx.destination);
    return true;
  } catch {
    return false;
  }
}

export function unlockAudio() {
  ensure();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, dur, type, vol, slideTo, delay = 0) {
  if (!ensure() || muted) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), t0 + dur);
  g.gain.setValueAtTime(0, t0);
  g.gain.linearRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, vol, filterFreq, delay = 0) {
  if (!ensure() || muted) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t0);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(t0);
}

// Named effects. main.js calls these at the moment something happens.
export const sfx = {
  chop() { noiseBurst(0.09, 0.5, 900); tone(140, 0.08, 'triangle', 0.35, 70); },
  mine() { tone(420, 0.07, 'square', 0.16, 180); noiseBurst(0.06, 0.3, 2400); },
  pick() { tone(660, 0.09, 'sine', 0.3, 990); },
  gather() { tone(520, 0.1, 'sine', 0.3, 780); tone(780, 0.12, 'sine', 0.22, 1040, 0.06); },
  build() { noiseBurst(0.12, 0.4, 700); tone(180, 0.14, 'triangle', 0.3, 90); },
  error() { tone(160, 0.16, 'square', 0.18, 110); },
  eat() { tone(300, 0.08, 'sine', 0.3, 420); tone(380, 0.08, 'sine', 0.25, 520, 0.09); },
  cook() { noiseBurst(0.3, 0.25, 1200); tone(240, 0.25, 'sine', 0.2, 480); },
  fire() { noiseBurst(0.4, 0.2, 800); },
  hurt() { tone(220, 0.18, 'sawtooth', 0.3, 90); noiseBurst(0.12, 0.3, 500); },
  wolfDie() { tone(320, 0.3, 'sawtooth', 0.25, 60); },
  howl() { tone(620, 0.9, 'sine', 0.14, 880); tone(620, 0.9, 'sine', 0.1, 740, 0.35); },
  dawn() { tone(392, 0.4, 'sine', 0.22); tone(523, 0.5, 'sine', 0.22, 0, 0.18); tone(659, 0.6, 'sine', 0.2, 0, 0.36); },
  win() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.5, 'triangle', 0.25, 0, i * 0.16)); },
  lose() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.6, 'triangle', 0.22, 0, i * 0.2)); },
  click() { tone(800, 0.05, 'sine', 0.18); },
};

// A quiet night pad: two detuned sines that fade in at dusk and out at dawn.
export function setNightPad(on) {
  if (!ensure()) return;
  if (on && !padNodes) {
    const g = ctx.createGain();
    g.gain.value = 0;
    g.gain.linearRampToValueAtTime(0.05, ctx.currentTime + 2);
    g.connect(master);
    const o1 = ctx.createOscillator();
    o1.type = 'sine';
    o1.frequency.value = 110;
    const o2 = ctx.createOscillator();
    o2.type = 'sine';
    o2.frequency.value = 164.8;
    const o3 = ctx.createOscillator();
    o3.type = 'sine';
    o3.frequency.value = 55;
    o1.connect(g);
    o2.connect(g);
    o3.connect(g);
    o1.start();
    o2.start();
    o3.start();
    padNodes = { g, oscs: [o1, o2, o3] };
  } else if (!on && padNodes) {
    const { g, oscs } = padNodes;
    g.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.5);
    const stopAt = ctx.currentTime + 1.6;
    oscs.forEach((o) => o.stop(stopAt));
    padNodes = null;
  }
}
