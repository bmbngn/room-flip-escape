// test.mjs — Node logic tests for ROOM FLIP (engine + rooms, no DOM).
// Run: node test.mjs
import { ROOMS } from './game/src/rooms.js';
import {
  createGame, startRoom, interact, enterCode, turnDial, pressRune,
  useFlipKey, exitRoom, requestHint, tick, currentStage, roomStages,
} from './game/src/engine.js';

let passed = 0;
let failed = 0;
function check(name, cond) {
  if (cond) { passed += 1; console.log(`  ok  ${name}`); }
  else { failed += 1; console.log(`FAIL  ${name}`); }
}

function solveStage(state, now) {
  const room = ROOMS[state.roomIndex];
  const stage = currentStage(state);
  if (stage.type === 'search') return interact(state, room.lock1.hotspot, now);
  if (stage.type === 'code') {
    let r;
    for (const d of stage.code) r = enterCode(state, d, now);
    return r;
  }
  if (stage.type === 'dials') {
    let r;
    const stageIdx = state.stage;
    stage.dials.forEach((target, i) => {
      // solving resets dialValues for the next stage — stop once it advances
      while (state.stage === stageIdx && state.dialValues[i] !== target) {
        r = turnDial(state, i, 1, now);
      }
    });
    return r;
  }
  if (stage.type === 'sequence') {
    let r;
    for (const rune of stage.sequence) r = pressRune(state, rune, now);
    return r;
  }
  if (stage.type === 'flip') return useFlipKey(state, now);
  return { ok: false };
}

console.log('ROOM FLIP logic tests');

// (a) all 12 rooms solvable in order, inventory grows
{
  const s = createGame('campaign', 0);
  startRoom(s, 0, 0);
  let now = 0;
  let allOk = true;
  for (let r = 0; r < ROOMS.length; r++) {
    if (s.roomIndex !== r) { allOk = false; break; }
    const stages = roomStages(ROOMS[r]).length;
    for (let i = 0; i < stages; i++) {
      now += 5;
      const res = solveStage(s, now);
      if (!res || res.ok === false) { allOk = false; }
    }
    now += 5;
    const exit = exitRoom(s, now);
    if (!exit.ok) allOk = false;
  }
  check('all 12 rooms solvable in order (search -> lock2 -> flip -> exit)', allOk);
  check('run ends in win state', s.won === true && s.screen === 'win');
  check('all rooms recorded completed', s.completed.length === 12);
  // (g) inventory grew: one tool per room
  check('inventory holds one tool per room (12)', s.inventory.length === 12);
  check('score is positive', s.score > 0);
}

// (b) wrong code rejected, attempt counted
{
  const s = createGame('campaign', 0);
  startRoom(s, 0, 0);
  interact(s, ROOMS[0].lock1.hotspot, 1);
  let r;
  for (const d of '9999') r = enterCode(s, d, 2);
  check('wrong keypad code rejected', r.ok === false && s.stage === 1);
  check('wrong attempt counted', s.attempts === 1);
  check('code entry cleared after wrong try', s.codeEntry === '');
}

// (c) flip before lock2 is open is refused; exit before flip refused
{
  const s = createGame('campaign', 0);
  startRoom(s, 0, 0);
  check('flip refused before search', useFlipKey(s, 1).ok === false);
  interact(s, ROOMS[0].lock1.hotspot, 2);
  check('flip refused before keypad solved', useFlipKey(s, 3).ok === false);
  check('exit refused before flip', exitRoom(s, 4).ok === false);
}

// (d) hint only after a stall (30s campaign, 10s zen)
{
  const s = createGame('campaign', 0);
  startRoom(s, 0, 100);
  check('hint refused before stall', requestHint(s, 110).ok === false);
  const h = requestHint(s, 131);
  check('hint granted after 30s stall', h.ok === true && typeof h.hint === 'string');
  const z = createGame('zen', 0);
  startRoom(z, 0, 0);
  check('zen hint refused at 5s', requestHint(z, 5).ok === false);
  check('zen hint granted at 11s', requestHint(z, 11).ok === true);
}

// (e) rush timeout restarts room; hardcore 3 wrong = alarm restart
{
  const s = createGame('rush', 0);
  startRoom(s, 0, 0);
  interact(s, ROOMS[0].lock1.hotspot, 5);
  const r = tick(s, 200);
  check('rush timeout restarts the room', r.timeout === true && s.stage === 0 && !s.flipped);

  const h = createGame('hardcore', 0);
  startRoom(h, 0, 0);
  interact(h, ROOMS[0].lock1.hotspot, 1);
  let last;
  for (let tryN = 0; tryN < 3; tryN++) {
    for (const d of '0000') last = enterCode(h, d, 2 + tryN);
  }
  check('hardcore 3 wrong tries trip the alarm', last.alarm === true && h.alarms === 1);
  check('alarm resets room to stage 0', h.stage === 0);
}

// (f) boss vault needs every one of its 5 stages
{
  const s = createGame('campaign', 0);
  s.unlocked = 11;
  startRoom(s, 11, 0);
  check('boss has 5 stages', roomStages(ROOMS[11]).length === 5);
  check('boss flip refused at stage 1', useFlipKey(s, 1).ok === false);
  solveStage(s, 2); // search
  solveStage(s, 3); // code
  check('boss flip refused mid-chain', useFlipKey(s, 4).ok === false);
  solveStage(s, 5); // sequence
  solveStage(s, 6); // dials
  check('boss flip allowed after 4 stages', useFlipKey(s, 7).ok === true);
  check('boss exit wins the game', exitRoom(s, 8).won === true);
}

// wrong rune order resets sequence progress
{
  const s = createGame('campaign', 0);
  startRoom(s, 1, 0);
  interact(s, ROOMS[1].lock1.hotspot, 1);
  pressRune(s, 'ember', 2);
  const r = pressRune(s, 'leaf', 3); // wave was next
  check('wrong rune resets sequence', r.ok === false && s.seqProgress === 0);
}

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
