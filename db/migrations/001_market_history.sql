CREATE TABLE IF NOT EXISTS market_history_markets (
  market_id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  category TEXT NOT NULL,
  status TEXT NOT NULL CHECK (status = 'completed'),
  close_at TEXT NOT NULL,
  prize_pool_lovelace BIGINT NOT NULL CHECK (prize_pool_lovelace >= 0),
  ticket_count INTEGER NOT NULL CHECK (ticket_count >= 0),
  winning_option_id TEXT,
  randomness_hex TEXT,
  script_address TEXT NOT NULL,
  settlement TEXT NOT NULL CHECK (settlement IN ('paid-out', 'refunded')),
  chain_state TEXT NOT NULL,
  verified_at DATE NOT NULL,
  source TEXT NOT NULL DEFAULT 'verified-preview-seed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS market_history_options (
  market_id TEXT NOT NULL REFERENCES market_history_markets(market_id) ON DELETE CASCADE,
  option_id TEXT NOT NULL,
  label TEXT NOT NULL,
  pool_lovelace BIGINT NOT NULL CHECK (pool_lovelace >= 0),
  option_order INTEGER NOT NULL,
  PRIMARY KEY (market_id, option_id)
);

CREATE TABLE IF NOT EXISTS market_history_transactions (
  market_id TEXT NOT NULL REFERENCES market_history_markets(market_id) ON DELETE CASCADE,
  tx_hash TEXT NOT NULL CHECK (tx_hash ~ '^[0-9a-f]{64}$'),
  label TEXT NOT NULL,
  participant TEXT,
  amount_lovelace BIGINT CHECK (amount_lovelace IS NULL OR amount_lovelace >= 0),
  tx_order INTEGER NOT NULL,
  PRIMARY KEY (market_id, tx_hash)
);

CREATE TABLE IF NOT EXISTS indexer_cursors (
  source TEXT PRIMARY KEY,
  last_indexed_slot BIGINT,
  last_indexed_block_time TIMESTAMPTZ,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS market_history_transactions_market_id_idx
  ON market_history_transactions(market_id, tx_order);

CREATE INDEX IF NOT EXISTS market_history_transactions_tx_hash_idx
  ON market_history_transactions(tx_hash);
