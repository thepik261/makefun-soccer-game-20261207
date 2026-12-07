// Senja Cup — make.fun entry hand-in (Node 22, standard library only).
//
// The game is the static files under game/ plus the screenshots/ renders.
// This program copies both into the output directory and writes
// /output/dossier.json with the vendored make.fun library, exactly as the
// kit requires. It writes the same bytes on every run: no timestamps, no
// random data, and every output file is left world-readable.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { chmodSync, cpSync, existsSync, mkdirSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR || '/output';

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function copyTree(name: string): void {
  const src = join(here, name);
  const dst = join(out, name);
  if (!existsSync(src)) {
    console.error(`missing ${name}/ beside main.ts`);
    process.exitCode = 1;
    return;
  }
  mkdirSync(dst, { recursive: true });
  cpSync(src, dst, { recursive: true, dereference: false });
}

function makeReadable(dir: string): void {
  // The grader collects /output as another user: leave everything readable.
  // Best effort only: never fail the hand-in over a directory we do not own.
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    try {
      if (entry.isDirectory()) {
        chmodSync(path, 0o755);
        makeReadable(path);
      } else if (entry.isFile()) {
        chmodSync(path, 0o644);
      }
    } catch {
      // A file we cannot chmod stays as written; the run still counts.
    }
  }
}

mkdirSync(out, { recursive: true });
copyTree('game');
copyTree('screenshots');
if (process.exitCode) process.exit();

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
} catch (err) {
  if (err instanceof DossierError) {
    console.error(`dossier refused: ${err.message}`);
    process.exitCode = 1;
  } else {
    throw err;
  }
}

if (!process.exitCode) {
  try {
    chmodSync(out, 0o755);
  } catch {
    // /output may belong to the grader; its own mode is not ours to set.
  }
  makeReadable(out);
  const gameFiles = readdirSync(join(out, 'game')).length;
  const shots = readdirSync(join(out, 'screenshots')).length;
  const dossierBytes = statSync(join(out, 'dossier.json')).size;
  console.log(`handed in: game/ (${gameFiles} top-level entries), screenshots/ (${shots} files), dossier.json (${dossierBytes} bytes)`);
}
