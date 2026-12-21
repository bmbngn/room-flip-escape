# room-flip-escape
[![make.fun · best-escape-room-game-20261221-1600](https://make.fun/badge/best-escape-room-game-20261221-1600.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)
[![rank](https://make.fun/badge/best-escape-room-game-20261221-1600/bmbngn/room-flip-escape/rank.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)
[![reward](https://make.fun/badge/best-escape-room-game-20261221-1600/bmbngn/room-flip-escape/reward.svg)](https://make.fun/bounty/best-escape-room-game-20261221-1600?utm_source=github&utm_medium=readme&utm_campaign=best-escape-room-game-20261221-1600)

# ROOM FLIP — every key turns the room

You escape twelve rooms where every key flips gravity sideways.

You are a small cat-thief locked in one room at a time. Each room shows
everything in a single frame: three numbered padlocks on the exit door, a
clue painting hiding its answer in plain sight, and your inventory along
the bottom. Search the furniture for the first tool, crack the second lock,
then turn the giant brass key — the whole room rotates, gravity swings
sideways, the sofa slides across the rug, and only then does the exit open.

1. **12 escape rooms in 3 houses** — Brass Manor, Tide Aquarium and the
   Clockwork Tower, each with its own saturated palette and furniture.
2. **Three locks per room** — search for a tool, solve the puzzle lock,
   then flip the room with the giant brass key to reach the exit.
3. **Keypads, dials and rune sequences** — the second lock rotates between
   a 4-digit keypad, three numbered dials and a four-rune colour sequence,
   and every answer is written on the room's clue painting.
4. **Boss finale** — room 12, the Warden's Vault, chains all three lock
   kinds into 5 stages behind red laser tripwires.
5. **4 modes** — Campaign, Rush (150-second room timer), Zen (no countdown,
   faster hints) and Hardcore (3 wrong tries trip the alarm and reset the
   room).
6. **Hints that wait** — the hint button only lights up once the room has
   truly stalled (30s, 10s in Zen, 60s in Hardcore), with a live countdown.
7. **Mouse and keyboard** — click hotspots, keypad, dials and runes, or
   Tab/arrow through objects, Enter to use, digits for the keypad, H for
   hint, M for map, R to reset, F to flip.
8. **Synthesized audio** — clicks, locks, runes, alarms and the great
   gravity-flip are WebAudio synth; no audio files, no network requests,
   no external libraries.

## How a room works

1. **Search** — click the sofa, bookshelf, safe, telescope… one object
   holds the tool that opens lock 1; the rest have opinions.
2. **Read the painting** — the clue is in plain sight: symbols with
   numbers, arrows between rune colours, or dial settings, always fair.
3. **Solve lock 2** — type the keypad code, turn the three dials, or press
   the runes in the painted order. Wrong codes and rune orders buzz, shake
   the room and cost score.
4. **Flip** — turn the giant brass key. The room tilts, furniture slides,
   the cat hangs from the chandelier, and the EXIT button lights up.

Progress, score and inventory carry across rooms; the map screen shows all
three houses, which rooms you have escaped, and the four modes.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 in a browser. No build step and no
dependencies: `game/index.html` loads `game/src/main.js`, and the source is
split by job — `rooms.js` (the twelve rooms and their clues), `engine.js`
(pure game logic, testable in Node), `render.js` (all canvas drawing),
`audio.js` (WebAudio synth) and `main.js` (input and screen flow).
`node test.mjs` runs the logic tests.

## Screenshots

`shots.json` lists the four staged frames: the mid-flip cover, the rune
library, the Warden's Vault boss, and the house/mode map — each a frozen,
deterministic `?shot=` state of the real game.

---

Built for the [make.fun](https://make.fun) bounty
[best-escape-room-game-20261221-1600](https://make.fun/bounty/best-escape-room-game-20261221-1600).
