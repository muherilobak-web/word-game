// Wordlock submission program: copies the finished game and its screenshots
// into the output folder, then asks the vendored dossier library to write
// dossier.json describing the entry for make.fun.
import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { buildDossier, DossierError } from "./vendor/makefun-game.ts";

const entryDir = dirname(fileURLToPath(import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR
  ? resolve(process.env.MAKEFUN_OUTPUT_DIR)
  : join(entryDir, "output");

mkdirSync(outputDir, { recursive: true });

cpSync(join(entryDir, "game"), join(outputDir, "game"), { recursive: true });

const screenshotsDir = join(entryDir, "screenshots");
const outputScreenshotsDir = join(outputDir, "screenshots");
mkdirSync(outputScreenshotsDir, { recursive: true });
if (existsSync(screenshotsDir)) {
  cpSync(screenshotsDir, outputScreenshotsDir, { recursive: true });
}

const caps = {
  text_max_bytes: 163840,
  screenshots_max_files: 4,
  screenshot_max_bytes: 262144,
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

try {
  const dossierBytes = await buildDossier(outputDir, caps);
  writeFileSync(join(outputDir, "dossier.json"), dossierBytes);
} catch (error) {
  if (error instanceof DossierError) {
    console.error(error.message);
    process.exit(1);
  }
  throw error;
}
