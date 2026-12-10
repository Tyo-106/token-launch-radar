// Token Radar entrypoint (Node 22, standard library only, erasable TypeScript).
//
// Reads the sealed DefiLlama snapshot from /input/snapshot.json (or --input <file|dir>),
// runs the hierarchical empirical Bayes valuation and farm-playbook engine in lib/model.ts,
// writes /output/board.json and /output/data.js, copies dashboard/ and screenshots/ into /output,
// and generates /output/dossier.json via the vendored make.fun library.
//
// Local invocation:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <path/to/snapshot.json>

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildRadar, parseSnapshot, serializeDataScript, validateBoard } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const ROOT_DIR = fileURLToPath(new URL('.', import.meta.url));

const TEXT_MAX_BYTES = 65_536;
const DOSSIER_GATE_MAX_BYTES = 1_572_864;
const BOARD_MAX_BYTES = 8 * 1024 * 1024;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const DASHBOARD_CAPS = { max_files: 400, max_bytes: 4_194_304 };
const PLAIN_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

function cmpStr(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}

function readArg(name: string, fallback: string): string {
  const flag = `--${name}`;
  const idx = process.argv.indexOf(flag);
  if (idx >= 0 && idx + 1 < process.argv.length) {
    return process.argv[idx + 1]!;
  }
  const prefix = `${flag}=`;
  const found = process.argv.find((a) => a.startsWith(prefix));
  return found === undefined ? fallback : found.slice(prefix.length);
}

/** Deterministically copy regular non-dot files from `from` into `to`. */
function copyRegularFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const names = readdirSync(from).filter((n) => !n.startsWith('.')).sort(cmpStr);
  const copied: string[] = [];
  for (const name of names) {
    const src = join(from, name);
    if (!statSync(src).isFile()) continue;
    copyFileSync(src, join(to, name));
    copied.push(name);
  }
  return copied;
}

/** Read PNG or JPEG pixel dimensions from file header for local gate validation. */
function imageDimensions(buf: Buffer): { width: number; height: number } | null {
  if (
    buf.length >= 24 &&
    buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47
  ) {
    return { width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  }
  if (buf.length >= 4 && buf[0] === 0xff && buf[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < buf.length) {
      if (buf[offset] !== 0xff) break;
      const marker = buf[offset + 1]!;
      if (marker === 0xc0 || marker === 0xc1 || marker === 0xc2) {
        return { height: buf.readUInt16BE(offset + 5), width: buf.readUInt16BE(offset + 7) };
      }
      if (marker === 0xd9 || marker === 0xda) break;
      const segLen = buf.readUInt16BE(offset + 2);
      if (segLen < 2) break;
      offset += 2 + segLen;
    }
  }
  return null;
}

const inputArg = readArg('input', '/input');
const inputPath = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputPath)) {
  process.stderr.write(`token-radar: snapshot not found at ${inputPath}\n`);
  process.exit(2);
}

const outDir = readArg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');
const snapshot = parseSnapshot(readFileSync(inputPath, 'utf8'));
const { board, payload } = buildRadar(snapshot);

const boardErr = validateBoard(board, snapshot);
if (boardErr !== null) {
  process.stderr.write(`token-radar: board validation failed: ${boardErr}\n`);
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });

const boardBytes = Buffer.from(`${JSON.stringify({ rows: board })}\n`, 'utf8');
if (boardBytes.length > BOARD_MAX_BYTES) {
  process.stderr.write(`token-radar: board.json (${boardBytes.length} bytes) exceeds 8 MiB cap\n`);
  process.exit(1);
}
writeFileSync(join(outDir, 'board.json'), boardBytes);
writeFileSync(join(outDir, 'data.js'), serializeDataScript(payload), 'utf8');

const dashFiles = copyRegularFiles(join(ROOT_DIR, 'dashboard'), join(outDir, 'dashboard'));
if (!dashFiles.includes('index.html')) {
  process.stderr.write('token-radar: dashboard/index.html is missing\n');
  process.exit(1);
}

const shotFiles = copyRegularFiles(join(ROOT_DIR, 'screenshots'), join(outDir, 'screenshots'));
if (shotFiles.length < 3 || shotFiles.length > SCREENSHOT_CAPS.max) {
  process.stderr.write(`token-radar: screenshots/ has ${shotFiles.length} images; gate requires 3..${SCREENSHOT_CAPS.max}\n`);
  process.exit(1);
}
for (const name of shotFiles) {
  if (!PLAIN_NAME.test(name)) {
    process.stderr.write(`token-radar: invalid screenshot filename ${name}\n`);
    process.exit(1);
  }
  const raw = readFileSync(join(outDir, 'screenshots', name));
  if (raw.length > SCREENSHOT_CAPS.max_bytes) {
    process.stderr.write(`token-radar: screenshots/${name} is ${raw.length} bytes (> ${SCREENSHOT_CAPS.max_bytes})\n`);
    process.exit(1);
  }
  const dims = imageDimensions(raw);
  if (dims !== null) {
    const longSide = Math.max(dims.width, dims.height);
    const shortSide = Math.min(dims.width, dims.height);
    if (longSide > 1440 || shortSide < 800) {
      process.stderr.write(
        `token-radar: screenshots/${name} (${dims.width}x${dims.height}) violates long<=1440 & short>=800\n`,
      );
      process.exit(1);
    }
  }
}

const dossierBytes = buildDossier(outDir, {
  text_max_bytes: TEXT_MAX_BYTES,
  screenshots: SCREENSHOT_CAPS,
  dashboard: DASHBOARD_CAPS,
});
if (dossierBytes.length > DOSSIER_GATE_MAX_BYTES) {
  process.stderr.write(`token-radar: dossier.json is ${dossierBytes.length} bytes (> ${DOSSIER_GATE_MAX_BYTES})\n`);
  process.exit(1);
}
writeFileSync(join(outDir, 'dossier.json'), dossierBytes);

process.stdout.write(
  `token-radar: snapshot ${payload.as_of} (${payload.audit.total_protocols} total = ` +
  `${payload.audit.ranked_total} pre-token ranked [${payload.audit.watchlist_covered}/${payload.audit.watchlist_total} watchlist + ${payload.audit.early_total} early], ` +
  `${payload.audit.live_token_total} live-token [${payload.audit.live_token_with_mcap} mcap comps], ` +
  `${payload.audit.excluded_total} excluded)\n` +
  `token-radar: wrote board.json (${boardBytes.length} B), data.js, dashboard/ (${dashFiles.length} files), ` +
  `screenshots/ (${shotFiles.length} images), dossier.json (${dossierBytes.length} B)\n`,
);
