import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { generateSeedPhrase, walletFromSeed } from '@lucid-evolution/lucid';

const DEFAULT_COUNT = 5;
const DEFAULT_PRIVATE_PATH = '.dev-wallets/preview-wallets.json';
const DEFAULT_PUBLIC_PATH = '.dev-wallets/preview-wallets.public.json';
const NETWORK = 'Preview';

const args = process.argv.slice(2);
const command = args[0] ?? 'create';

function getOption(name, fallback) {
  const index = args.indexOf(name);
  return index >= 0 ? (args[index + 1] ?? fallback) : fallback;
}

function hasFlag(name) {
  return args.includes(name);
}

function getCount() {
  const raw = getOption('--count', String(DEFAULT_COUNT));
  const count = Number.parseInt(raw, 10);

  if (!Number.isInteger(count) || count <= 0) {
    throw new Error(`Invalid --count value: ${raw}`);
  }

  return count;
}

function getPrivatePath() {
  return resolve(getOption('--out', DEFAULT_PRIVATE_PATH));
}

function getPublicPath() {
  return resolve(getOption('--public-out', DEFAULT_PUBLIC_PATH));
}

async function writeJson(path, value) {
  await mkdir(dirname(path), { mode: 0o700, recursive: true });
  await writeFile(path, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
}

function makeWallet(label) {
  const seedPhrase = generateSeedPhrase();
  const wallet = walletFromSeed(seedPhrase, {
    addressType: 'Base',
    network: NETWORK,
  });

  return {
    label,
    network: NETWORK,
    address: wallet.address,
    rewardAddress: wallet.rewardAddress,
    seedPhrase,
    paymentKey: wallet.paymentKey,
    stakeKey: wallet.stakeKey,
  };
}

function toPublicWallet(wallet) {
  return {
    label: wallet.label,
    network: wallet.network,
    address: wallet.address,
    rewardAddress: wallet.rewardAddress,
  };
}

async function createWallets() {
  const count = getCount();
  const privatePath = getPrivatePath();
  const publicPath = getPublicPath();
  const force = hasFlag('--force');

  if (!force && existsSync(privatePath)) {
    throw new Error(
      `Refusing to overwrite ${privatePath}. Pass --force if you intentionally want new dev wallets.`,
    );
  }

  const wallets = Array.from({ length: count }, (_, index) => makeWallet(`dev${index + 1}`));
  const publicWallets = wallets.map(toPublicWallet);
  const createdAt = new Date().toISOString();

  await writeJson(privatePath, {
    warning:
      'TESTNET ONLY. These seed phrases and keys can spend these Preview test wallets. Do not commit or reuse on mainnet.',
    createdAt,
    network: NETWORK,
    wallets,
  });

  await writeJson(publicPath, {
    createdAt,
    network: NETWORK,
    wallets: publicWallets,
  });

  printPublicSummary(publicWallets);
  console.log(`\nPrivate dev wallet file: ${privatePath}`);
  console.log(`Public address file: ${publicPath}`);
}

async function printExistingPublic() {
  const publicPath = getPublicPath();
  const content = await readFile(publicPath, 'utf8');
  const parsed = JSON.parse(content);
  printPublicSummary(parsed.wallets ?? []);
}

function printPublicSummary(wallets) {
  for (const wallet of wallets) {
    console.log(`${wallet.label}: ${wallet.address}`);
  }
}

try {
  if (command === 'create') {
    await createWallets();
  } else if (command === 'public') {
    await printExistingPublic();
  } else {
    throw new Error(`Unknown command: ${command}`);
  }
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
