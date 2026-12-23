// Sunspill Grand Prix hand-in. Copies the static kart game and its
// four screenshots into the output folder, then writes dossier.json
// using the kit helper so judges get the summary they expect.
// Local test: MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const root = dirname(fileURLToPath(import.meta.url));
const target = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
mkdirSync(target, { recursive: true });
cpSync(join(root, 'game'), join(target, 'game'), { recursive: true });
const shots = join(root, 'screenshots');
if (existsSync(shots)) cpSync(shots, join(target, 'screenshots'), { recursive: true });

const limits: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(target, 'dossier.json'), buildDossier(target, limits));
  console.log('Sunspill dossier ready for judging');
  // eight karts, three laps, drift boost and items
} catch (e) {
  console.error(e instanceof Error ? e.message : String(e));
  process.exitCode = 1;
}
