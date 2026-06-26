import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const DEFAULT_DATABASE_URL = 'postgresql://outcome:outcome@localhost:54329/outcome_draw_escrow';
const LOVELACE_PER_ADA = 1_000_000n;
const { Pool } = pg;

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const migrationsDir = path.join(repoRoot, 'db', 'migrations');
const verifiedReceiptsPath = path.join(
  repoRoot,
  'src',
  'features',
  'markets',
  'verified-preview-receipts.json',
);

function getDatabaseUrl() {
  return process.env.DATABASE_URL ?? DEFAULT_DATABASE_URL;
}

function adaToLovelace(ada) {
  return (BigInt(Math.round(Number(ada) * Number(LOVELACE_PER_ADA)))).toString();
}

function nullableAdaToLovelace(ada) {
  return ada === undefined || ada === null ? null : adaToLovelace(ada);
}

async function withClient(run) {
  const pool = new Pool({ connectionString: getDatabaseUrl() });
  const client = await pool.connect();

  try {
    return await run(client);
  } finally {
    client.release();
    await pool.end();
  }
}

async function ensureMigrationTable(client) {
  await client.query(
    `CREATE TABLE IF NOT EXISTS schema_migrations (
      filename TEXT PRIMARY KEY,
      applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
    )`,
  );
}

async function migrate() {
  await withClient(async (client) => {
    await ensureMigrationTable(client);

    const migrationFiles = (await readdir(migrationsDir))
      .filter((file) => file.endsWith('.sql'))
      .sort();

    for (const filename of migrationFiles) {
      const applied = await client.query(
        'SELECT 1 FROM schema_migrations WHERE filename = $1',
        [filename],
      );

      if (applied.rowCount > 0) {
        console.log(`skip ${filename}`);
        continue;
      }

      const sql = await readFile(path.join(migrationsDir, filename), 'utf8');

      await client.query('BEGIN');
      try {
        await client.query(sql);
        await client.query('INSERT INTO schema_migrations (filename) VALUES ($1)', [filename]);
        await client.query('COMMIT');
        console.log(`applied ${filename}`);
      } catch (error) {
        await client.query('ROLLBACK');
        throw error;
      }
    }
  });
}

async function backfillPreviewReceipts() {
  const receipts = JSON.parse(await readFile(verifiedReceiptsPath, 'utf8'));

  await withClient(async (client) => {
    await client.query('BEGIN');

    try {
      for (const receipt of receipts) {
        await client.query(
          `INSERT INTO market_history_markets (
            market_id, title, description, category, status, close_at, prize_pool_lovelace,
            ticket_count, winning_option_id, randomness_hex, script_address, settlement,
            chain_state, verified_at, source, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7,
            $8, $9, $10, $11, $12,
            $13, $14, $15, now()
          )
          ON CONFLICT (market_id) DO UPDATE SET
            title = EXCLUDED.title,
            description = EXCLUDED.description,
            category = EXCLUDED.category,
            status = EXCLUDED.status,
            close_at = EXCLUDED.close_at,
            prize_pool_lovelace = EXCLUDED.prize_pool_lovelace,
            ticket_count = EXCLUDED.ticket_count,
            winning_option_id = EXCLUDED.winning_option_id,
            randomness_hex = EXCLUDED.randomness_hex,
            script_address = EXCLUDED.script_address,
            settlement = EXCLUDED.settlement,
            chain_state = EXCLUDED.chain_state,
            verified_at = EXCLUDED.verified_at,
            source = EXCLUDED.source,
            updated_at = now()`,
          [
            receipt.id,
            receipt.title,
            receipt.description,
            receipt.category,
            receipt.status,
            receipt.closeAt,
            adaToLovelace(receipt.prizePoolAda),
            receipt.ticketCount,
            receipt.winningOptionId ?? null,
            receipt.randomnessHex ?? null,
            receipt.scriptAddress,
            receipt.settlement,
            receipt.chainState,
            receipt.verifiedAt,
            'verified-preview-seed',
          ],
        );

        await client.query('DELETE FROM market_history_options WHERE market_id = $1', [receipt.id]);
        await client.query('DELETE FROM market_history_transactions WHERE market_id = $1', [
          receipt.id,
        ]);

        for (const [index, option] of receipt.outcomeOptions.entries()) {
          await client.query(
            `INSERT INTO market_history_options (
              market_id, option_id, label, pool_lovelace, option_order
            ) VALUES ($1, $2, $3, $4, $5)`,
            [receipt.id, option.id, option.label, adaToLovelace(option.poolAda), index],
          );
        }

        for (const [index, transaction] of receipt.transactions.entries()) {
          await client.query(
            `INSERT INTO market_history_transactions (
              market_id, tx_hash, label, participant, amount_lovelace, tx_order
            ) VALUES ($1, $2, $3, $4, $5, $6)`,
            [
              receipt.id,
              transaction.txHash,
              transaction.label,
              transaction.participant ?? null,
              nullableAdaToLovelace(transaction.amountAda),
              index,
            ],
          );
        }
      }

      await client.query(
        `INSERT INTO indexer_cursors (source, updated_at)
         VALUES ('verified-preview-receipt-backfill', now())
         ON CONFLICT (source) DO UPDATE SET updated_at = now()`,
      );

      await client.query('COMMIT');
      console.log(`backfilled ${receipts.length} verified Preview receipts`);
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    }
  });
}

async function status() {
  await withClient(async (client) => {
    const result = await client.query(
      `SELECT
        (SELECT count(*)::int FROM market_history_markets) AS markets,
        (SELECT count(*)::int FROM market_history_options) AS options,
        (SELECT count(*)::int FROM market_history_transactions) AS transactions`,
    );

    console.log(JSON.stringify(result.rows[0], null, 2));
  });
}

const command = process.argv[2];

if (command === 'migrate') {
  await migrate();
} else if (command === 'backfill-preview-receipts') {
  await backfillPreviewReceipts();
} else if (command === 'status') {
  await status();
} else {
  console.error('Usage: node scripts/db-market-history.mjs <migrate|backfill-preview-receipts|status>');
  process.exitCode = 1;
}
