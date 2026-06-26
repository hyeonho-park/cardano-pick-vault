import type { NextConfig } from 'next';
import { copyFileSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';

const CARDANO_WASM_FILES = new Set([
  'cardano_message_signing_bg.wasm',
  'cardano_multiplatform_lib_bg.wasm',
  'uplc_tx_bg.wasm',
]);

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.resolve(__dirname),
  reactStrictMode: true,
  serverExternalPackages: ['@anastasia-labs/cardano-multiplatform-lib-nodejs'],
  webpack(config, { isServer }) {
    config.experiments = {
      ...config.experiments,
      asyncWebAssembly: true,
    };
    config.output = {
      ...config.output,
      environment: {
        ...config.output?.environment,
        asyncFunction: true,
      },
    };

    if (isServer) {
      config.plugins = [...(config.plugins ?? []), new CardanoWasmCopyPlugin()];
    }

    return config;
  },
  experimental: {
    optimizePackageImports: ['@lucid-evolution/lucid'],
  },
};

export default nextConfig;

interface WasmCandidate {
  path: string;
  score: number;
}

class CardanoWasmCopyPlugin {
  apply(compiler: { hooks: { afterEmit: { tap: (name: string, callback: () => void) => void } }; outputPath: string }) {
    compiler.hooks.afterEmit.tap('CardanoWasmCopyPlugin', () => {
      copyCardanoWasmFiles(compiler.outputPath);
      copyCardanoWasmFiles(path.resolve(__dirname, '.next/server/chunks'));
    });
  }
}

function copyCardanoWasmFiles(targetDir: string): void {
  const candidates = new Map<string, WasmCandidate>();
  collectWasmCandidates(path.resolve(__dirname, 'node_modules'), candidates);

  for (const fileName of CARDANO_WASM_FILES) {
    const candidate = candidates.get(fileName);

    if (!candidate) {
      continue;
    }

    mkdirSync(targetDir, { recursive: true });
    copyFileSync(candidate.path, path.join(targetDir, fileName));
  }
}

function collectWasmCandidates(dir: string, candidates: Map<string, WasmCandidate>): void {
  let entries: Array<{ isDirectory(): boolean; name: string }>;

  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return;
  }

  for (const entry of entries) {
    const candidatePath = path.join(dir, entry.name);

    if (entry.isDirectory()) {
      collectWasmCandidates(candidatePath, candidates);
      continue;
    }

    if (!CARDANO_WASM_FILES.has(entry.name)) {
      continue;
    }

    const next = { path: candidatePath, score: scoreWasmCandidate(candidatePath) };
    const current = candidates.get(entry.name);

    if (!current || next.score > current.score) {
      candidates.set(entry.name, next);
    }
  }
}

function scoreWasmCandidate(candidatePath: string): number {
  const normalized = candidatePath.toLowerCase();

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
