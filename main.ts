import {
  cpSync,
  mkdirSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { buildDossier } from './vendor/makefun-game.ts';

const ROOT_DIR = import.meta.dirname;
const OUTPUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

const DOSSIER_CAPS = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
};

function clearTarget(dir: string): void {
  mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(dir)) {
    rmSync(join(dir, name), { recursive: true, force: true });
  }
}

function copyEntryAssets(srcRoot: string, outRoot: string): void {
  cpSync(join(srcRoot, 'game'), join(outRoot, 'game'), { recursive: true });
  cpSync(join(srcRoot, 'screenshots'), join(outRoot, 'screenshots'), { recursive: true });
}

clearTarget(OUTPUT_DIR);
copyEntryAssets(ROOT_DIR, OUTPUT_DIR);
const dossierBytes = buildDossier(OUTPUT_DIR, DOSSIER_CAPS);
writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossierBytes);
