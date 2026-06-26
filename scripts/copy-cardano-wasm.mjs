import { mkdir, readdir, copyFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';

const REQUIRED_WASM_FILES = new Set([
  'cardano_message_signing_bg.wasm',
  'cardano_multiplatform_lib_bg.wasm',
  'uplc_tx_bg.wasm',
]);

const SEARCH_ROOT = resolve('node_modules');
const TARGET_DIRS = [
  '.next/dev/server/vendor-chunks',
  '.next/server/vendor-chunks',
  '.next/server/app/api/cardano/provider',
].map((path) => resolve(path));

function scoreCandidate(path) {
  const normalized = path.toLowerCase();

  if (
    normalized.includes('nodejs') ||
    normalized.includes('/node/') ||
    normalized.includes('/dist/node/')
  ) {
    return 3;
  }

  if (normalized.includes('browser') || normalized.includes('/dist/browser/')) {
    return 1;
  }

  return 2;
}

async function collectCandidates(dir, candidates) {
  let entries;

  try {
    entries = await readdir(dir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    const path = join(dir, entry.name);

    if (entry.isDirectory()) {
      await collectCandidates(path, candidates);
      continue;
    }

    if (!REQUIRED_WASM_FILES.has(entry.name)) {
      continue;
    }

    const current = candidates.get(entry.name);
    const next = { path, score: scoreCandidate(path) };

    if (!current || next.score > current.score) {
      candidates.set(entry.name, next);
    }
  }
}

async function main() {
  const candidates = new Map();
  await collectCandidates(SEARCH_ROOT, candidates);

  const missing = [...REQUIRED_WASM_FILES].filter((name) => !candidates.has(name));

  if (missing.length > 0) {
    throw new Error(`Missing Cardano WASM dependencies: ${missing.join(', ')}`);
  }

  for (const targetDir of TARGET_DIRS) {
    await mkdir(targetDir, { recursive: true });

    for (const [name, candidate] of candidates) {
      const targetPath = join(targetDir, name);
      await copyFile(candidate.path, targetPath);
      console.log(`${name} -> ${relative(process.cwd(), targetPath)}`);
    }
  }
}

try {
  await main();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
