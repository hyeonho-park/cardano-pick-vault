import { Pool } from 'pg';
import type {
  CompletedMarketReceipt,
  MarketHistorySnapshot,
  MarketTransactionReceipt,
  OutcomeOption,
} from '../types';

const LOVELACE_PER_ADA = 1_000_000n;

interface MarketHistoryMarketRow {
  market_id: string;
  title: string;
  description: string;
  category: string;
  close_at: string;
  prize_pool_lovelace: string;
  ticket_count: number;
  winning_option_id: string | null;
  randomness_hex: string | null;
  script_address: string;
  settlement: 'paid-out' | 'refunded';
  chain_state: string;
  verified_at: Date | string;
}

interface MarketHistoryOptionRow {
  market_id: string;
  option_id: string;
  label: string;
  pool_lovelace: string;
}

interface MarketHistoryTransactionRow {
  market_id: string;
  tx_hash: string;
  label: string;
  participant: string | null;
  amount_lovelace: string | null;
}

let pool: Pool | null = null;

function getDatabaseUrl(): string {
  const databaseUrl = process.env.DATABASE_URL;

  if (!databaseUrl) {
    throw new Error('DATABASE_URL is required when MARKET_HISTORY_STORE=database.');
  }

  return databaseUrl;
}

function getPool(): Pool {
  if (!pool) {
    pool = new Pool({
      connectionString: getDatabaseUrl(),
      max: 5,
    });
  }

  return pool;
}

function lovelaceToAda(lovelace: string): number {
  return Number(BigInt(lovelace)) / Number(LOVELACE_PER_ADA);
}

function formatVerifiedDate(value: Date | string): string {
  if (value instanceof Date) {
    return value.toISOString().slice(0, 10);
  }

  return value.slice(0, 10);
}

function groupByMarketId<T extends { market_id: string }>(rows: T[]): Map<string, T[]> {
  const grouped = new Map<string, T[]>();

  for (const row of rows) {
    const group = grouped.get(row.market_id) ?? [];
    group.push(row);
    grouped.set(row.market_id, group);
  }

  return grouped;
}

function mapReceipt(
  market: MarketHistoryMarketRow,
  optionRows: MarketHistoryOptionRow[],
  transactionRows: MarketHistoryTransactionRow[],
): CompletedMarketReceipt {
  const outcomeOptions: OutcomeOption[] = optionRows.map((option) => ({
    id: option.option_id,
    label: option.label,
    poolAda: lovelaceToAda(option.pool_lovelace),
  }));

  const transactions: MarketTransactionReceipt[] = transactionRows.map((transaction) => ({
    label: transaction.label,
    txHash: transaction.tx_hash,
    participant: transaction.participant ?? undefined,
    amountAda:
      transaction.amount_lovelace === null
        ? undefined
        : lovelaceToAda(transaction.amount_lovelace),
  }));

  return {
    id: market.market_id,
    title: market.title,
    description: market.description,
    category: market.category,
    status: 'completed',
    closeAt: market.close_at,
    outcomeOptions,
    prizePoolAda: lovelaceToAda(market.prize_pool_lovelace),
    ticketCount: market.ticket_count,
    winningOptionId: market.winning_option_id ?? undefined,
    randomnessHex: market.randomness_hex ?? undefined,
    scriptAddress: market.script_address,
    settlement: market.settlement,
    chainState: market.chain_state,
    verifiedAt: formatVerifiedDate(market.verified_at),
    transactions,
  };
}

export async function listDatabaseMarketHistory(): Promise<MarketHistorySnapshot> {
  const db = getPool();
  const [marketsResult, optionsResult, transactionsResult] = await Promise.all([
    db.query<MarketHistoryMarketRow>(
      `SELECT market_id, title, description, category, close_at, prize_pool_lovelace,
        ticket_count, winning_option_id, randomness_hex, script_address, settlement,
        chain_state, verified_at
       FROM market_history_markets
       ORDER BY verified_at DESC, market_id ASC`,
    ),
    db.query<MarketHistoryOptionRow>(
      `SELECT market_id, option_id, label, pool_lovelace
       FROM market_history_options
       ORDER BY market_id ASC, option_order ASC`,
    ),
    db.query<MarketHistoryTransactionRow>(
      `SELECT market_id, tx_hash, label, participant, amount_lovelace
       FROM market_history_transactions
       ORDER BY market_id ASC, tx_order ASC`,
    ),
  ]);

  const optionsByMarketId = groupByMarketId(optionsResult.rows);
  const transactionsByMarketId = groupByMarketId(transactionsResult.rows);
  const receipts = marketsResult.rows.map((market) =>
    mapReceipt(
      market,
      optionsByMarketId.get(market.market_id) ?? [],
      transactionsByMarketId.get(market.market_id) ?? [],
    ),
  );

  return {
    receipts,
    source: 'indexer-db',
  };
}

export async function findDatabaseMarketReceipt(
  marketId: string,
): Promise<CompletedMarketReceipt | null> {
  const db = getPool();
  const [marketResult, optionsResult, transactionsResult] = await Promise.all([
    db.query<MarketHistoryMarketRow>(
      `SELECT market_id, title, description, category, close_at, prize_pool_lovelace,
        ticket_count, winning_option_id, randomness_hex, script_address, settlement,
        chain_state, verified_at
       FROM market_history_markets
       WHERE market_id = $1`,
      [marketId],
    ),
    db.query<MarketHistoryOptionRow>(
      `SELECT market_id, option_id, label, pool_lovelace
       FROM market_history_options
       WHERE market_id = $1
       ORDER BY option_order ASC`,
      [marketId],
    ),
    db.query<MarketHistoryTransactionRow>(
      `SELECT market_id, tx_hash, label, participant, amount_lovelace
       FROM market_history_transactions
       WHERE market_id = $1
       ORDER BY tx_order ASC`,
      [marketId],
    ),
  ]);

  const market = marketResult.rows[0];

  if (!market) {
    return null;
  }

  return mapReceipt(market, optionsResult.rows, transactionsResult.rows);
}
