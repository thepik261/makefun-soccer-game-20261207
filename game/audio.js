// audio.js — all sound is synthesized with WebAudio: no audio files.
// A kick thump, the referee's whistle, a goal cheer and a menu click.

export function makeAudio() {
  return {
    ctx: null,
    enabled: true,
    cheerUntil: 0,
  };
}

function ensureCtx(audio) {
  if (!audio.ctx) {
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      audio.ctx = new AC();
    } catch {
      audio.ctx = null;
    }
  }
  if (audio.ctx && audio.ctx.state === 'suspended') audio.ctx.resume();
  return audio.ctx;
}

function blip(ctx, freq, dur, type, gain, when) {
  const t = ctx.currentTime + (when || 0);
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t);
  g.gain.setValueAtTime(gain || 0.12, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  osc.connect(g);
  g.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function playKick(audio) {
  const ctx = ensureCtx(audio);
  if (!ctx || !audio.enabled) return;
  blip(ctx, 160, 0.12, 'sine', 0.25);
  blip(ctx, 70, 0.16, 'triangle', 0.2);
}

export function playPass(audio) {
  const ctx = ensureCtx(audio);
  if (!ctx || !audio.enabled) return;
  blip(ctx, 520, 0.07, 'sine', 0.1);
  blip(ctx, 780, 0.06, 'sine', 0.08, 0.05);
}

export function playWhistle(audio, long) {
  const ctx = ensureCtx(audio);
  if (!ctx || !audio.enabled) return;
  const blasts = long ? [0, 0.22, 0.44] : [0];
  for (const w of blasts) {
    blip(ctx, 2350, 0.18, 'square', 0.06, w);
    blip(ctx, 2450, 0.18, 'square', 0.04, w);
  }
}

export function playClick(audio) {
  const ctx = ensureCtx(audio);
  if (!ctx || !audio.enabled) return;
  blip(ctx, 880, 0.05, 'sine', 0.08);
}

export function playGoal(audio) {
  const ctx = ensureCtx(audio);
  if (!ctx || !audio.enabled) return;
  // Cheer: a burst of filtered noise, then a little rising melody.
  const dur = 1.6;
  const buffer = ctx.createBuffer(1, ctx.sampleRate * dur, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) {
    data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) * 0.5;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 900;
  filter.Q.value = 0.6;
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.22, ctx.currentTime);
  g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
  src.connect(filter);
  filter.connect(g);
  g.connect(ctx.destination);
  src.start();
  const notes = [523, 659, 784, 1047];
  notes.forEach((f, i) => blip(ctx, f, 0.22, 'triangle', 0.12, 0.15 + i * 0.12));
  audio.cheerUntil = performance.now() + 2600;
}

export function isCheering(audio) {
  return performance.now() < audio.cheerUntil;
}
