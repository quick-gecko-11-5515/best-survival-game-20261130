import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, type DossierCaps } from './vendor/makefun-game.ts';

const ROOT_DIR = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = resolve(process.env.MAKEFUN_OUTPUT_DIR || '/output');

const DOSSIER_LIMITS: DossierCaps = {
  text_max_bytes: 163_840,
  screenshots: {
    max: 4,
    max_bytes: 256 * 1024,
  },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
};

function copyDirectoryClean(sourceDir: string, targetDir: string): void {
  if (!existsSync(sourceDir)) {
    throw new Error(`Required directory missing: ${sourceDir}`);
  }
  rmSync(targetDir, { recursive: true, force: true });
  mkdirSync(targetDir, { recursive: true });
  cpSync(sourceDir, targetDir, { recursive: true, preserveTimestamps: false });
}

function packageSubmission(): void {
  mkdirSync(OUTPUT_DIR, { recursive: true });

  const gameSrc = join(ROOT_DIR, 'game');
  const shotsSrc = join(ROOT_DIR, 'screenshots');
  const gameDst = join(OUTPUT_DIR, 'game');
  const shotsDst = join(OUTPUT_DIR, 'screenshots');

  copyDirectoryClean(gameSrc, gameDst);
  copyDirectoryClean(shotsSrc, shotsDst);

  const dossierBytes = buildDossier(OUTPUT_DIR, DOSSIER_LIMITS);
  writeFileSync(join(OUTPUT_DIR, 'dossier.json'), dossierBytes);
}

packageSubmission();
