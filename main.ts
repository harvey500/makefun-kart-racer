// Sunspill Grand Prix hand-in program (Node standard library only).
// The game itself is the static site under game/; this copies game/
// and screenshots/ into the output folder and writes dossier.json
// through the kit helper, which is the summary the judges read.
// Local check: mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = dirname(fileURLToPath(import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
const shots = join(here, 'screenshots');
if (existsSync(shots)) {
  cpSync(shots, join(out, 'screenshots'), { recursive: true });
}

// Mirror the gate's caps locally so a bad hand-in fails here first:
// four screenshots at most, a bounded game tree, a bounded dossier.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('dossier.json written — Sunspill is ready to hand in');
  console.log('eight karts, three laps, drift boosts and four items');
} catch (err) {
  console.error(`no dossier written: ${err instanceof Error ? err.message : err}`);
  process.exitCode = 1;
}
