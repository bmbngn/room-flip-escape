// audio.js — tiny WebAudio synth for ROOM FLIP. No audio files, no network:
// every click, lock and gravity-flip is a few oscillators. Safe before the
// browser grants an AudioContext (calls just no-op until unlock()).

let ctx = null;
let master = null;

export function unlockAudio() {
  try {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.16;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume();
    return true;
  } catch {
    return false;
  }
}

function tone(freq, dur, type = 'sine', when = 0, slideTo = null, vol = 1) {
  if (!ctx || !master) return;
  try {
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t0);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(30, slideTo), t0 + dur);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(vol, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain).connect(master);
    osc.start(t0);
    osc.stop(t0 + dur + 0.05);
  } catch { /* audio is decoration; never break the game for it */ }
}

function noise(dur, when = 0, vol = 0.5, lowpass = 900) {
  if (!ctx || !master) return;
  try {
    const t0 = ctx.currentTime + when;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = lowpass;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter).connect(gain).connect(master);
    src.start(t0);
  } catch { /* see tone() */ }
}

export const sfx = {
  click() { tone(660, 0.07, 'triangle', 0, null, 0.5); },
  search() { noise(0.18, 0, 0.35, 1400); tone(330, 0.12, 'sine', 0.02, 440, 0.4); },
  found() { tone(523, 0.14, 'triangle'); tone(784, 0.2, 'triangle', 0.1); tone(1046, 0.28, 'sine', 0.2, null, 0.7); },
  keypad() { tone(880, 0.08, 'square', 0, null, 0.22); },
  dial() { tone(440, 0.06, 'square', 0, 520, 0.2); noise(0.05, 0, 0.15, 3000); },
  rune(step = 0) { tone(392 * Math.pow(1.335, step), 0.3, 'sine', 0, null, 0.7); },
  unlock() {
    noise(0.12, 0, 0.5, 2600);
    tone(262, 0.16, 'triangle', 0.05);
    tone(392, 0.16, 'triangle', 0.16);
    tone(523, 0.34, 'triangle', 0.27);
  },
  wrong() { tone(196, 0.28, 'sawtooth', 0, 147, 0.4); tone(185, 0.28, 'sawtooth', 0.02, 139, 0.3); },
  alarm() {
    for (let i = 0; i < 3; i++) {
      tone(740, 0.18, 'square', i * 0.36, null, 0.3);
      tone(554, 0.18, 'square', i * 0.36 + 0.18, null, 0.3);
    }
  },
  flip() {
    // The signature sound: a great brass key turning, then gravity sliding.
    noise(0.5, 0, 0.5, 700);
    tone(98, 1.1, 'sine', 0, 49, 0.9);
    tone(147, 0.9, 'triangle', 0.1, 73, 0.6);
    tone(587, 0.5, 'sine', 0.35, 1174, 0.35);
    noise(0.7, 0.45, 0.4, 500);
    tone(784, 0.4, 'triangle', 0.95);
    tone(1046, 0.55, 'triangle', 1.1);
  },
  exit() { tone(523, 0.18, 'triangle'); tone(659, 0.18, 'triangle', 0.12); tone(784, 0.4, 'triangle', 0.24); },
  hint() { tone(1174, 0.25, 'sine', 0, null, 0.5); tone(1568, 0.35, 'sine', 0.12, null, 0.4); },
  win() {
    [523, 659, 784, 1046, 784, 1046, 1318].forEach((f, i) =>
      tone(f, 0.42, 'triangle', i * 0.16, null, 0.7));
  },
};
