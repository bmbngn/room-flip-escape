// main.ts — ROOM FLIP entry program.
// Copies the playable game/ and the screenshots/ into the output directory,
// then builds dossier.json with the vendored make.fun dossier builder using
// exactly the caps the bounty gate applies. Any failure exits 1 with a
// plain message instead of handing in a half-built entry.

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

function fail(message: string): never {
  console.error(`room-flip: ${message}`);
  process.exit(1);
}

for (const part of ['game', 'screenshots']) {
  if (!existsSync(join(here, part))) {
    fail(`missing ${part}/ next to main.ts — cannot build the entry`);
  }
}
if (!existsSync(join(here, 'game', 'index.html'))) {
  fail('game/index.html is missing — the entry would not load');
}

try {
  mkdirSync(outDir, { recursive: true });
  cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
  cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
} catch (error) {
  fail(`could not copy game/ and screenshots/ into ${outDir}: ${error.message}`);
}

let dossier: string;
try {
  dossier = buildDossier(outDir, {
    text_max_bytes: 163840,
    screenshots: { max: 4, max_bytes: 262144 },
    game_max_files: 993,
    game_max_bytes: 50331648,
    game_path_max_bytes: 1000,
  });
} catch (error) {
  fail(`dossier build refused the entry: ${error.message}`);
}

try {
  writeFileSync(join(outDir, 'dossier.json'), dossier);
} catch (error) {
  fail(`could not write dossier.json in ${outDir}: ${error.message}`);
}

console.log(`room-flip: entry written to ${outDir} (game/, screenshots/, dossier.json)`);
