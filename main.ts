// Emberwold hand-in: a Node 22 entrypoint, standard library only.
//
// The game is a directory of static files under game/ (index.html plus ES-module
// sources, no build step, nothing fetched at run time), and screenshots/ holds
// 3 or 4 PNG/JPEG captures the game took of itself. This program stages both
// beside dossier.json into the grader's output directory so the sealed scorer
// sees one flat /output tree: game/, screenshots/, dossier.json.
//
// Locally, point MAKEFUN_OUTPUT_DIR at any writable dir instead of /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// and serve the game itself with `node serve.ts` -> http://localhost:8080.

import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  buildDossier,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const repoRoot = fileURLToPath(new URL('.', import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// Stage the payload: game/ and screenshots/ are copied verbatim; anything else
// the grader needs is generated below.
mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, 'game'), join(outputDir, 'game'), { recursive: true });
mkdirSync(join(outputDir, 'screenshots'), { recursive: true });
const shotsSource = join(repoRoot, 'screenshots');
if (existsSync(shotsSource)) cpSync(shotsSource, join(outputDir, 'screenshots'), { recursive: true });

// The caps mirror the sealed scorer's game_files and screenshots rows: they are
// what /output's own platform limits leave after game/, screenshots/ and
// dossier.json share one tree, so the dossier is built to the tightest reading.
const caps: DossierCaps = {
  text_max_bytes: 163_840,
  screenshots: { max: 4, max_bytes: 262_144 },
  game_max_files: 993,
  game_max_bytes: 50_331_648,
  game_path_max_bytes: GAME_PATH_MAX_BYTES,
};

try {
  writeFileSync(join(outputDir, 'dossier.json'), buildDossier(outputDir, caps));
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier refuses at its first problem; run our own pass over the staged
  // tree so the report names every violation, not just the first, then exit
  // nonzero. The two runs must still write identical bytes, and a refusal means
  // nothing valid is written either way.
  const problems = auditOutput(outputDir, caps);
  console.error(
    problems.length === 0
      ? `main.ts: dossier.json was not written: ${err.message}`
      : [
          `main.ts: dossier.json was not written; buildDossier refused (${problems.length} problem${problems.length === 1 ? '' : 's'}):`,
          ...problems.map((p) => `  ${p}`),
          `buildDossier stopped first at: ${err.message}`,
        ].join('\n'),
  );
  process.exitCode = 1;
}

// ---------------------------------------------------------------------------
// Pre-flight audit: the same limits the scorer applies, reported all at once.
// ---------------------------------------------------------------------------

interface ScannedFile {
  rel: string;
  bytes: number;
}

/** Walk `dir` recursively; returns plain-file entries relative to it, or null if unreadable. */
function scanTree(dir: string): ScannedFile[] | null {
  const out: ScannedFile[] = [];
  const walk = (rel: string): boolean => {
    let entries;
    try {
      entries = readdirSync(join(dir, rel), { withFileTypes: true });
    } catch {
      return false;
    }
    for (const e of entries) {
      const child = rel === '' ? e.name : `${rel}/${e.name}`;
      const st = lstatSync(join(dir, child), { throwIfNoEntry: false });
      if (st === undefined) continue;
      if (st.isDirectory()) {
        if (!walk(child)) return false;
      } else if (st.isFile()) {
        out.push({ rel: child, bytes: st.size });
      } else {
        // Symlinks and special files can never appear in a valid game/ tree.
        out.push({ rel: child, bytes: -1 });
      }
    }
    return true;
  };
  return walk('') ? out : null;
}

const PNG_MAGIC = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const isPng = (path: string): boolean => {
  const head = Buffer.alloc(8);
  try {
    const fd = readFileSync(path);
    head.set(fd.subarray(0, 8));
  } catch {
    return false;
  }
  return head.equals(PNG_MAGIC);
};
const isJpeg = (path: string): boolean => {
  try {
    const head = readFileSync(path).subarray(0, 3);
    return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  } catch {
    return false;
  }
};

/** Every dossier-level problem under `out`, phrased for a human reading stderr. */
function auditOutput(out: string, caps: DossierCaps): string[] {
  const problems: string[] = [];
  const gameFiles = scanTree(join(out, 'game'));
  if (gameFiles === null) {
    problems.push('game/ is missing or unreadable (it must be a directory of plain files with index.html at its root)');
  } else {
    const totalBytes = gameFiles.reduce((sum, f) => sum + Math.max(f.bytes, 0), 0);
    if (gameFiles.length > (caps.game_max_files ?? Infinity)) {
      problems.push(`game/ holds ${gameFiles.length} files and directories (cap ${caps.game_max_files})`);
    }
    if (totalBytes > (caps.game_max_bytes ?? Infinity)) {
      problems.push(`game/ files total ${totalBytes} bytes (cap ${caps.game_max_bytes})`);
    }
    for (const f of gameFiles) {
      const pathBytes = Buffer.byteLength(`game/${f.rel}`, 'utf8');
      if (f.bytes < 0) problems.push(`game/${f.rel} is a link or special file; game/ holds plain files and directories only`);
      else if (pathBytes > (caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES)) {
        problems.push(`game/${f.rel} path is ${pathBytes} bytes (cap ${caps.game_path_max_bytes ?? GAME_PATH_MAX_BYTES})`);
      }
    }
    const index = gameFiles.find((f) => f.rel === 'index.html');
    if (index === undefined) problems.push('game/index.html is missing');
    else if (index.bytes > INDEX_HTML_MAX_BYTES) problems.push(`game/index.html is ${index.bytes} bytes (cap ${INDEX_HTML_MAX_BYTES})`);
  }

  const shotsDir = join(out, 'screenshots');
  const shots = existsSync(shotsDir)
    ? (scanTree(shotsDir) ?? []).map((f) => f.rel).sort()
    : null;
  if (shots === null) {
    problems.push('screenshots/ is missing or unreadable (3 or 4 PNG/JPEG captures, first by name the cover)');
  } else {
    const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
    const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
    if (shots.length === 0) problems.push('screenshots/ holds no image');
    if (shots.length > maxShots) problems.push(`screenshots/ holds ${shots.length} files (cap ${maxShots})`);
    for (const name of shots) {
      const full = join(shotsDir, name);
      const st = lstatSync(full, { throwIfNoEntry: false });
      if (st === undefined || !st.isFile()) continue;
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        problems.push(`screenshots/${name}: name must be letters, digits and . _ -, 1-128 chars, not starting with . or -`);
      }
      if (st.size > maxShotBytes) problems.push(`screenshots/${name} is ${st.size} bytes (cap ${maxShotBytes})`);
      if (!isPng(full) && !isJpeg(full)) problems.push(`screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }
  return problems;
}
