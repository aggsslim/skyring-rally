// SkyRing Rally — the entry program (Node 22, standard library only). It hands
// the game in: it copies this repository's game/ and screenshots/ into the
// output directory and writes /output/dossier.json with the kit's vendored
// make.fun library, exactly the dossier the sealed scorer rebuilds and
// compares byte for byte.
//
// The output directory may be a fresh mount the grader provides, so this
// program never removes the directory itself: it creates it, then clears only
// what is inside it, one entry at a time, each removal best-effort. It runs
// twice in grading and must write the same bytes both times, so it reads
// nothing but the files beside it and stamps no times.
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, as the kit's starter passes them: only text_max_bytes
// shapes the dossier's bytes; the others refuse an entry the scorer would
// refuse (more than 4 screenshots or one over 256 KiB; more than 993 files in
// game/ or 48 MiB of game files in all, or a path under game/ over 1000 bytes).
const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

/** Empty a directory without removing the directory itself (it may be a mount). */
function clearDirectoryContents(dir) {
  for (const entry of readdirSync(dir)) {
    try {
      rmSync(join(dir, entry), { recursive: true, force: true });
    } catch {
      // Best effort: a stale entry the platform owns is left alone rather
      // than failing the whole hand-in.
    }
  }
}

mkdirSync(out, { recursive: true });
clearDirectoryContents(out);
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

writeFileSync(join(out, 'dossier.json'), buildDossier(out, DOSSIER_CAPS));

// A run that silently wrote nothing would still exit 0, and the grader would
// refuse the entry far from the cause, so confirm the hand-in landed.
if (!existsSync(join(out, 'game', 'index.html'))) {
  throw new Error('main.ts: game/index.html did not land in the output directory');
}
if (!existsSync(join(out, 'dossier.json'))) {
  throw new Error('main.ts: dossier.json did not land in the output directory');
}
if (readdirSync(join(out, 'screenshots')).length === 0) {
  throw new Error('main.ts: no screenshots landed in the output directory');
}
