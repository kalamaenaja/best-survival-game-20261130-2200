// Emberfall's handoff script.
//
// This is the small program the grader runs to collect the entry. It takes
// the game folder and the screenshots folder that sit next to this file,
// mirrors them into the grading output directory, and then asks the vendored
// make.fun library to describe everything it finds there as a dossier.
// The dossier is written only after both folders are mirrored, so it can
// only describe what was actually handed in.
//
// Run it by hand while developing like this:
//
//   MAKEFUN_OUTPUT_DIR=out node main.ts
//
// Outside the grader the output directory comes from MAKEFUN_OUTPUT_DIR;
// inside the grader it defaults to /output. Only the Node standard library
// is used here, so there is nothing to install first.
import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DossierError,
  type DossierCaps,
} from './vendor/makefun-game.ts';

function repoRoot(): string {
  return dirname(fileURLToPath(import.meta.url));
}

function gradingDir(): string {
  return process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
}

function mirrorTree(fromDir: string, toDir: string): void {
  mkdirSync(toDir, { recursive: true });
  cpSync(fromDir, toDir, { recursive: true });
}

function gatherEntry(root: string, target: string): void {
  mkdirSync(target, { recursive: true });
  mirrorTree(join(root, 'game'), join(target, 'game'));
  const shots = join(root, 'screenshots');
  if (existsSync(shots)) {
    mirrorTree(shots, join(target, 'screenshots'));
  }
}

// The limits the sealed scorer enforces on what we hand in: the dossier's
// prose is capped at 160 KiB, at most four screenshots of 256 KiB each, and
// game/ stays inside 993 entries, 48 MiB, and 1,000-byte paths.
const dossierLimits: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

const root = repoRoot();
const target = gradingDir();
gatherEntry(root, target);

try {
  const dossier = buildDossier(target, dossierLimits);
  writeFileSync(join(target, 'dossier.json'), dossier);
  console.log(`dossier.json written to ${target}`);
} catch (failure) {
  if (failure instanceof DossierError) {
    console.error(`handoff failed: ${failure.message}`);
    process.exitCode = 1;
  } else {
    throw failure;
  }
}
