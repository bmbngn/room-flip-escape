// main.js — wiring for ROOM FLIP: canvas loop, mouse + keyboard input,
// screen flow, and the frozen ?shot= staging used for screenshots.
// Logic lives in engine.js, rooms in rooms.js, drawing in render.js.

import {
  createGame, startRoom, restartRoom, interact, enterCode, clearCode,
  turnDial, pressRune, useFlipKey, exitRoom, requestHint, tick, currentStage,
} from './engine.js';
import { draw, W, H } from './render.js';
import { unlockAudio, sfx } from './audio.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const status = document.getElementById('status');
const params = new URLSearchParams(location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') || 1);

let state = createGame('campaign', 0);
let hits = [];
let hoverId = null;
let focusIndex = -1;
const t0 = performance.now() / 1000;
const now = () => performance.now() / 1000 - t0 + 1000; // roomy clock for stalls

function say() { if (status) status.textContent = state.message; }

// ---- frozen screenshot staging (deterministic, no running animation) -----
function stageShot(name) {
  const s = createGame('campaign', 0);
  if (name === 'cover') {
    startRoom(s, 0, 0);
    interact(s, 'sofa', 1); // lock 1 open, Brass Hook in inventory
    s.inventory.push({ id: 'moon-token', label: 'Moon Token' });
    s.inventory.push({ id: 'giant-key', label: 'Giant Brass Key' });
    // Full clue code MOON 3 · SUN 1 · STAR 4 · KEY 7 solves lock 2; the
    // solved keypad keeps showing 3 1 4 7 while lock 3 turns (amber).
    enterCode(s, '3', 2); enterCode(s, '1', 2); enterCode(s, '4', 2); enterCode(s, '7', 2);
    s.codeEntry = '3147';
    s.flipping = true;
    s.score = 1240;
    s.message = 'Locks 1–2 open · keypad 3 1 4 7 ✓ · the giant key is flipping the room…';
    s.banner = 'THE ROOM FLIPPED!';
    s.lastProgressAt = -40; // hint ready in the shot
  } else if (name === 'library') {
    startRoom(s, 1, 0);
    interact(s, 'bookshelf', 1);
    pressRune(s, 'ember', 2); pressRune(s, 'wave', 2); // 2 of 4 runes lit
    s.inventory.push({ id: 'giant-key', label: 'Giant Brass Key' });
    s.score = 860;
    s.message = 'Ember, wave… two runes glow. The painting shows the rest.';
    s.lastProgressAt = -40;
  } else if (name === 'boss') {
    startRoom(s, 11, 0);
    s.completed = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    s.unlocked = 11;
    interact(s, 'vault', 1);
    for (const d of '9017') enterCode(s, d, 2);
    for (const r of ['violet', 'ember', 'leaf', 'wave']) pressRune(s, r, 3);
    turnDial(s, 0, 1, 4); turnDial(s, 0, 1, 4); // dials stage, 2 · 0 · 0 so far
    s.inventory.push(
      { id: 'pressure-key', label: 'Pressure Key' },
      { id: 'star-chart', label: 'Star Chart' },
      { id: 'pendulum-weight', label: 'Pendulum Weight' },
      { id: 'giant-key', label: 'Giant Brass Key' },
    );
    s.score = 8420;
    s.banner = "THE WARDEN'S VAULT";
    s.message = 'Stage 4 of 5: dials 6 · 6 · 6. Lasers hum. One flip to freedom.';
    s.lastProgressAt = -40;
  } else if (name === 'map') {
    s.screen = 'map';
    s.completed = [0, 1, 2, 3];
    s.unlocked = 5;
    s.roomIndex = 4;
    s.score = 3210;
  } else {
    return null;
  }
  return s;
}

const staged = shot ? stageShot(shot) : null;
if (staged) state = staged;
window.__roomFlip = { get state() { return state; }, seed, shot };

// ---- actions --------------------------------------------------------------
function act(hit) {
  if (!hit || staged) return;
  unlockAudio();
  const t = now();
  const before = state.stage;
  let result = null;
  switch (hit.action) {
    case 'play': startRoom(state, state.unlocked, t); sfx.unlock(); break;
    case 'again': {
      const mode = state.mode;
      state = createGame(mode, t);
      startRoom(state, 0, t);
      sfx.unlock();
      break;
    }
    case 'map': state.screen = 'map'; sfx.click(); break;
    case 'mode': {
      const keep = { completed: state.completed, unlocked: state.unlocked, score: state.score };
      state = createGame(hit.data, t);
      Object.assign(state, keep);
      state.screen = 'map';
      state.message = `${hit.label} mode. Pick a room.`;
      sfx.click();
      break;
    }
    case 'room':
      if (hit.data <= state.unlocked) { startRoom(state, hit.data, t); sfx.search(); }
      else { state.message = 'Locked — escape the room before it first.'; sfx.wrong(); }
      break;
    case 'hotspot': {
      result = interact(state, hit.data, t);
      if (result && result.found) sfx.found();
      else sfx.search();
      break;
    }
    case 'keypad':
      if (hit.data === 'C' || hit.data === '⌫') { clearCode(state); sfx.click(); }
      else {
        result = enterCode(state, hit.data, t);
        if (result && result.solved) sfx.unlock();
        else if (result && result.ok === false) sfx.wrong();
        else sfx.keypad();
      }
      break;
    case 'dial':
      result = turnDial(state, hit.data.index, hit.data.dir, t);
      if (result && result.solved) sfx.unlock(); else sfx.dial();
      break;
    case 'rune':
      result = pressRune(state, hit.data, t);
      if (result && result.solved) sfx.unlock();
      else if (result && result.ok === false) sfx.wrong();
      else sfx.rune(state.seqProgress);
      break;
    case 'flip':
      result = useFlipKey(state, t);
      if (result && result.flipped) sfx.flip(); else sfx.wrong();
      break;
    case 'exit':
      result = exitRoom(state, t);
      if (result && result.won) sfx.win(); else if (result && result.ok) sfx.exit();
      break;
    case 'hint': {
      result = requestHint(state, t);
      if (result && result.ok) sfx.hint(); else sfx.click();
      break;
    }
    case 'restart': restartRoom(state, t); sfx.search(); break;
    case 'inventory':
      state.message = `${hit.data.label} — carried from room to room. The giant key flips gravity.`;
      sfx.click();
      break;
    default: sfx.click();
  }
  if (result && result.alarm) sfx.alarm();
  if (state.stage > before && hit.action !== 'hotspot') { /* unlock already sounded */ }
  say();
}

function canvasPos(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left) * (W / rect.width),
    y: (event.clientY - rect.top) * (H / rect.height),
  };
}
function hitAt(x, y) {
  // Later hitboxes were drawn on top (door panel, HUD) — search in reverse,
  // but furniture hotspots sit under the HUD, so reverse order is correct.
  for (let i = hits.length - 1; i >= 0; i--) {
    const h = hits[i];
    if (x >= h.x && x <= h.x + h.w && y >= h.y && y <= h.y + h.h) return h;
  }
  return null;
}

canvas.addEventListener('pointermove', (event) => {
  const p = canvasPos(event);
  const hit = hitAt(p.x, p.y);
  hoverId = hit && hit.action === 'hotspot' ? hit.id : null;
  canvas.style.cursor = hit ? 'pointer' : 'default';
});
canvas.addEventListener('pointerdown', (event) => {
  canvas.focus();
  const p = canvasPos(event);
  act(hitAt(p.x, p.y));
});

canvas.addEventListener('keydown', (event) => {
  if (staged) return;
  const t = now();
  const key = event.key;
  if (key === 'Tab' || key.startsWith('Arrow')) {
    event.preventDefault();
    const spots = hits.filter((h) => h.action === 'hotspot' || h.action === 'room');
    if (!spots.length) return;
    focusIndex = (focusIndex + (key === 'ArrowLeft' || key === 'ArrowUp' ? spots.length - 1 : 1)) % spots.length;
    hoverId = spots[focusIndex].id;
    state.message = spots[focusIndex].label;
    say();
    return;
  }
  if (key === 'Enter' || key === ' ') {
    event.preventDefault();
    unlockAudio();
    if (state.screen === 'title') act({ action: 'play' });
    else if (hoverId) act(hits.find((h) => h.id === hoverId));
    else if (currentStage(state).type === 'flip' && !state.flipped) act({ action: 'flip' });
    else if (state.flipped) act({ action: 'exit' });
    return;
  }
  if (/^[0-9]$/.test(key) && state.screen === 'play') {
    act({ action: 'keypad', data: key });
    return;
  }
  const lower = key.toLowerCase();
  if (lower === 'h') act({ action: 'hint' });
  else if (lower === 'm') act({ action: 'map' });
  else if (lower === 'r' && state.screen === 'play') act({ action: 'restart' });
  else if (lower === 'f' && state.screen === 'play') act({ action: state.flipped ? 'exit' : 'flip' });
  void t;
});

// ---- loop -----------------------------------------------------------------
function frame() {
  const t = staged ? 84 : now(); // frozen shots read 1:24 on the clock
  if (!staged) tick(state, t);
  hits = draw(ctx, state, {
    now: t,
    hoverId,
    focusId: hoverId,
    shot,
    frozen: Boolean(staged),
  });
  if (!staged) requestAnimationFrame(frame);
}
say();
frame();
