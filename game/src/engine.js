// engine.js — pure escape-room logic for ROOM FLIP. No DOM, no canvas, no
// timers of its own: callers pass `now` in seconds, so Node tests can drive
// stalls, rush deadlines and hardcore alarms deterministically.
//
// A room is a chain of stages. Normal rooms: search → lock2 (keypad code,
// three dials, or a four-rune sequence) → flip. The boss vault chains
// search → code → sequence → dials → flip. The flip is the twist: turning
// the giant brass key rotates the whole room, gravity swings sideways and
// only then does the exit door open.

import { ROOMS, MODES } from './rooms.js';

export const HINT_STALL = { campaign: 30, rush: 30, zen: 10, hardcore: 60 };
export const RUSH_SECONDS = 150;

export function roomStages(room) {
  if (room.stages) return room.stages;
  return [
    { type: 'search', label: `Find the ${room.lock1.itemLabel}` },
    { ...room.lock2, label: room.lock2.label },
    { type: 'flip', label: 'Turn the Giant Brass Key' },
  ];
}

export function createGame(mode = 'campaign', now = 0) {
  if (!MODES.some((m) => m.id === mode)) mode = 'campaign';
  const state = {
    mode,
    screen: 'title', // title | map | play | win
    roomIndex: 0,
    houseIndex: 0,
    unlocked: 0, // highest room index the player may enter
    completed: [], // room indices escaped, in order
    inventory: [], // [{id, label}] tools kept across rooms
    score: 0,
    attempts: 0, // wrong tries, whole run
    wrongStreak: 0, // wrong tries in this room (hardcore alarm at 3)
    hintsUsed: 0,
    alarms: 0,
    startedAt: now,
    roomStartedAt: now,
    lastProgressAt: now,
    message: 'Pick a house, pick a room, flip your way out.',
    banner: '',
    bannerUntil: 0,
    won: false,
    // per-room working state, reset by startRoom:
    stage: 0,
    codeEntry: '',
    dialValues: [0, 0, 0],
    seqProgress: 0,
    flipped: false,
    searched: [],
    shakeUntil: 0,
    flipStartedAt: -10,
    hintText: '',
  };
  return state;
}

export function currentRoom(state) {
  return ROOMS[state.roomIndex];
}

export function currentStage(state) {
  const stages = roomStages(currentRoom(state));
  return stages[Math.min(state.stage, stages.length - 1)];
}

export function locksOpen(state) {
  // How the three door padlocks read: search, middle lock(s), flip.
  const stages = roomStages(currentRoom(state));
  const done = (i) => state.stage > i || state.flipped;
  return {
    search: done(0),
    middle: state.flipped || state.stage >= stages.length - 1,
    flip: state.flipped,
    stageDone: stages.map((_, i) => done(i)),
  };
}

function progress(state, now, points, message) {
  state.lastProgressAt = now;
  state.score += points;
  if (message) state.message = message;
  state.hintText = '';
}

function wrong(state, now, message) {
  state.attempts += 1;
  state.wrongStreak += 1;
  state.shakeUntil = now + 0.45;
  state.score = Math.max(0, state.score - 15);
  state.message = message;
  if (state.mode === 'hardcore' && state.wrongStreak >= 3) {
    state.alarms += 1;
    restartRoom(state, now);
    state.banner = 'ALARM! THE ROOM RESETS';
    state.bannerUntil = now + 2.2;
    state.message = 'Three wrong tries — the alarm resets the room. Locks re-engage.';
    return { ok: false, alarm: true };
  }
  return { ok: false };
}

export function startRoom(state, roomIndex, now = 0) {
  state.roomIndex = Math.max(0, Math.min(ROOMS.length - 1, roomIndex));
  state.houseIndex = currentRoom(state).house;
  state.screen = 'play';
  state.stage = 0;
  state.codeEntry = '';
  state.dialValues = [0, 0, 0];
  state.seqProgress = 0;
  state.flipped = false;
  state.searched = [];
  state.wrongStreak = 0;
  state.roomStartedAt = now;
  state.lastProgressAt = now;
  state.hintText = '';
  state.banner = currentRoom(state).boss ? "THE WARDEN'S VAULT" : '';
  state.bannerUntil = now + 2;
  state.message = currentRoom(state).objective;
  return state;
}

export function restartRoom(state, now = 0) {
  const keep = state.inventory.filter((it) => it.id !== currentRoom(state).lock1.item);
  const idx = state.roomIndex;
  startRoom(state, idx, now);
  state.inventory = keep;
  return state;
}

function advanceStage(state, now, points, message) {
  state.stage += 1;
  state.codeEntry = '';
  state.seqProgress = 0;
  state.dialValues = [0, 0, 0];
  progress(state, now, points, message);
}

export function interact(state, hotspotId, now = 0) {
  const room = currentRoom(state);
  const spot = room.hotspots.find((h) => h.id === hotspotId);
  if (!spot) return { ok: false, reason: 'no-hotspot' };
  if (hotspotId === 'painting') {
    state.message = `${room.clue.title}: ${room.clue.lines.join('  ')} — ${room.clue.note}`;
    return { ok: true, clue: true };
  }
  const stage = currentStage(state);
  if (stage.type === 'search' && hotspotId === room.lock1.hotspot) {
    if (!state.inventory.some((it) => it.id === room.lock1.item)) {
      state.inventory.push({ id: room.lock1.item, label: room.lock1.itemLabel });
    }
    advanceStage(state, now, 100, `${room.lock1.verb} Lock 1 open!`);
    return { ok: true, found: room.lock1.item };
  }
  if (!state.searched.includes(hotspotId)) {
    state.searched.push(hotspotId);
    if (stage.type === 'search') {
      state.message = room.flavors[hotspotId] || 'Nothing here but dust and secrets.';
    } else {
      state.message = room.flavors[hotspotId] || 'Searched already. The lock panel wants attention.';
    }
    return { ok: true, flavor: true };
  }
  state.message = room.flavors[hotspotId] || 'Already searched.';
  return { ok: true, flavor: true };
}

export function enterCode(state, digit, now = 0) {
  const stage = currentStage(state);
  if (stage.type !== 'code') return { ok: false, reason: 'no-keypad' };
  if (!/^[0-9]$/.test(String(digit))) return { ok: false, reason: 'bad-digit' };
  state.codeEntry += String(digit);
  if (state.codeEntry.length < stage.code.length) {
    state.message = `Keypad: ${state.codeEntry}…`;
    return { ok: true, partial: true };
  }
  if (state.codeEntry === stage.code) {
    advanceStage(state, now, 150, 'Keypad chirps green. Lock open!');
    return { ok: true, solved: true };
  }
  state.codeEntry = '';
  return wrong(state, now, 'Keypad buzzes red. Wrong code — read the painting again.');
}

export function clearCode(state) {
  state.codeEntry = '';
  return { ok: true };
}

export function turnDial(state, index, dir = 1, now = 0) {
  const stage = currentStage(state);
  if (stage.type !== 'dials') return { ok: false, reason: 'no-dials' };
  if (index < 0 || index > 2) return { ok: false, reason: 'bad-dial' };
  state.dialValues[index] = (state.dialValues[index] + (dir >= 0 ? 1 : 9)) % 10;
  state.message = `Dials: ${state.dialValues.join(' · ')}`;
  if (state.dialValues.every((v, i) => v === stage.dials[i])) {
    advanceStage(state, now, 150, 'All three dials click home. Lock open!');
    return { ok: true, solved: true };
  }
  return { ok: true, values: [...state.dialValues] };
}

export function pressRune(state, runeId, now = 0) {
  const stage = currentStage(state);
  if (stage.type !== 'sequence') return { ok: false, reason: 'no-runes' };
  if (runeId === stage.sequence[state.seqProgress]) {
    state.seqProgress += 1;
    if (state.seqProgress >= stage.sequence.length) {
      advanceStage(state, now, 150, 'The runes sing in order. Lock open!');
      return { ok: true, solved: true };
    }
    state.message = `Rune ${state.seqProgress} of ${stage.sequence.length} glows. Keep going.`;
    return { ok: true, partial: true, progress: state.seqProgress };
  }
  state.seqProgress = 0;
  return wrong(state, now, 'The runes flare and reset. Wrong order — check the painting.');
}

export function useFlipKey(state, now = 0) {
  const stage = currentStage(state);
  if (state.flipped) return { ok: false, reason: 'already-flipped' };
  if (stage.type !== 'flip') {
    state.message = 'The giant key will not turn yet — an earlier lock still holds.';
    return { ok: false, reason: 'locked' };
  }
  state.flipped = true;
  state.flipStartedAt = now;
  state.banner = 'THE ROOM FLIPPED!';
  state.bannerUntil = now + 2.4;
  progress(state, now, 200, 'Gravity swings sideways! Furniture slides, the exit door lands on the far wall. Go!');
  return { ok: true, flipped: true };
}

export function exitRoom(state, now = 0) {
  if (!state.flipped) {
    state.message = 'The exit is sealed until the room flips.';
    return { ok: false, reason: 'not-flipped' };
  }
  const idx = state.roomIndex;
  if (!state.completed.includes(idx)) state.completed.push(idx);
  state.unlocked = Math.max(state.unlocked, Math.min(ROOMS.length - 1, idx + 1));
  const rushBonus = state.mode === 'rush'
    ? Math.max(0, Math.round(rushLeft(state, now))) : 0;
  progress(state, now, 250 + rushBonus, `Escaped ${currentRoom(state).name}!`);
  if (idx >= ROOMS.length - 1) {
    state.won = true;
    state.screen = 'win';
    state.banner = 'YOU FLIPPED EVERY ROOM!';
    state.bannerUntil = now + 4;
    return { ok: true, won: true };
  }
  startRoom(state, idx + 1, now);
  return { ok: true, next: idx + 1 };
}

export function hintWait(state, now = 0) {
  const need = HINT_STALL[state.mode] ?? 30;
  return Math.max(0, Math.ceil(need - (now - state.lastProgressAt)));
}

export function requestHint(state, now = 0) {
  const wait = hintWait(state, now);
  if (wait > 0) {
    state.message = `The room has not stalled yet — hint in ${wait}s. Keep poking things.`;
    return { ok: false, wait };
  }
  state.hintsUsed += 1;
  state.score = Math.max(0, state.score - 25);
  state.hintText = currentRoom(state).hint;
  state.message = state.hintText;
  state.lastProgressAt = now; // next hint needs a fresh stall
  return { ok: true, hint: state.hintText };
}

export function rushLeft(state, now = 0) {
  if (state.mode !== 'rush') return Infinity;
  return RUSH_SECONDS - (now - state.roomStartedAt);
}

export function tick(state, now = 0) {
  if (state.screen !== 'play') return { ok: true };
  if (state.mode === 'rush' && rushLeft(state, now) <= 0) {
    state.score = Math.max(0, state.score - 100);
    restartRoom(state, now);
    state.banner = 'TIME! ROOM RESTARTS';
    state.bannerUntil = now + 2.2;
    state.message = 'The rush clock ran out — the room resets, locks and all.';
    return { ok: false, timeout: true };
  }
  return { ok: true };
}

export function elapsed(state, now = 0) {
  return Math.max(0, now - state.startedAt);
}
