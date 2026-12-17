// Small, soft sounds made on the fly (no sound files to download).
let ctx = null;
let master = null;
export let enabled = true;

export function setEnabled(on) {
  enabled = on;
}

function audio() {
  if (!enabled) return null;
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.5;
    const comp = ctx.createDynamicsCompressor();
    master.connect(comp);
    comp.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume();
  return ctx;
}

// a struck note: sine plus a little of its octave, quick attack, gentle fall
function note(freq, at, len = 0.5, vol = 0.18, type = 'sine') {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + at;
  const g = c.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  g.connect(master);
  const o = c.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.connect(g);
  o.start(t);
  o.stop(t + len + 0.05);
  const o2 = c.createOscillator();
  const g2 = c.createGain();
  g2.gain.value = 0.18;
  o2.frequency.setValueAtTime(freq * 2, t);
  o2.connect(g2);
  g2.connect(g);
  o2.start(t);
  o2.stop(t + len * 0.6);
}

// a wooden knock: a short filtered noise burst
function knock(at = 0, pitch = 900, vol = 0.22) {
  const c = audio();
  if (!c) return;
  const t = c.currentTime + at;
  const len = 0.06;
  const buf = c.createBuffer(1, Math.ceil(c.sampleRate * len), c.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
  const src = c.createBufferSource();
  src.buffer = buf;
  const f = c.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = pitch;
  f.Q.value = 3.5;
  const g = c.createGain();
  g.gain.value = vol;
  src.connect(f);
  f.connect(g);
  g.connect(master);
  src.start(t);
}

const SCALE = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5, 1174.66, 1318.51];

export function tap(index = 0) {
  knock(0, 700 + index * 90, 0.2);
  note(SCALE[Math.min(index, SCALE.length - 1)] / 2, 0, 0.18, 0.05, 'triangle');
}
export function word() {
  [0, 2, 4].forEach((k, i) => note(SCALE[k], i * 0.075, 0.7, 0.13, 'triangle'));
}
export function extra() {
  note(1318.51, 0, 0.5, 0.07);
  note(1567.98, 0.09, 0.7, 0.07);
}
export function miss() {
  knock(0, 260, 0.25);
  note(196, 0, 0.22, 0.06, 'triangle');
}
export function hint() {
  note(987.77, 0, 0.6, 0.08);
}
export function shuffle() {
  for (let i = 0; i < 5; i++) knock(i * 0.035, 500 + i * 160, 0.12);
}
export function complete() {
  [0, 2, 4, 5, 7].forEach((k, i) => note(SCALE[k], i * 0.1, 1.1, 0.12, 'triangle'));
}
