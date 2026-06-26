# Outcome Draw Escrow MVP Spec

## Positioning

Outcome Draw Escrow is not a lottery app. It is a community outcome escrow
where participation can be rewarded through a sponsor-funded draw.

The first target audience is DAO and community operators who need:

- conditional payout after a measurable outcome,
- lightweight multi-option sentiment or forecast participation,
- a transparent participant reward funded by a sponsor,
- Cardano Preview testnet demos that can later become production-grade flows.

## Core Flow

1. Creator opens a market with two or more outcome options.
2. Sponsor locks an optional prize pool. The creator may also sponsor the first pool.
3. Participants deposit ADA into one outcome option.
4. Each participant receives or is represented by a ticket.
5. Deposits close at `closeAtSlot`.
6. Oracle proposes the winning outcome and randomness seed.
7. A challenge window allows dispute handling in later versions.
8. Finalization enables claims.
9. Winning outcome participants claim pro-rata escrow proceeds.
10. Winning ticket holder claims the sponsor prize.

## Non-Goals For MVP

- No paid lottery tickets.
- No secondary trading of outcome positions.
- No order book or AMM.
- No sports, politics, or real-money public betting launch target.
- No automated web-data oracle.

## Contract Entities

### Market Datum

- `marketId`: bytes
- `creatorPkh`: verification key hash
- `oraclePkh`: verification key hash
- `treasuryPkh`: verification key hash
- `outcomeOptions`: list of option ids as bytes
- `optionPoolsLovelace`: list of integers aligned with `outcomeOptions`
- `prizePoolLovelace`: integer
- `ticketCount`: integer
- `closeAtSlot`: integer
- `challengeEndsAtSlot`: integer
- `status`: open, resolved, finalized, cancelled
- `winningOption`: option id or none
- `randomness`: bytes, set only after oracle resolution
- `outcomeClaimedLovelace`: integer
- `prizeClaimed`: 0 or 1
- `tickets`: datum-level ticket ledger

### Ticket Datum

- `ownerPkh`: verification key hash
- `optionId`: selected option id
- `depositLovelace`: integer
- `outcomeClaimed`: 0 or 1
- `prizeClaimed`: 0 or 1

## Randomness Policy

MVP uses oracle-signed randomness. The draw is deterministic once the seed is
accepted:

```text
winningTicketIndex = blake2b_256(marketId || randomness) % ticketCount
```

Longer term, this can be replaced by commit-reveal or a dedicated randomness
beacon.

## Safety Rules

- Sponsor-funded prizes only; participants do not buy prize-only tickets.
- Every prize winner must be a legitimate participant.
- Oracle key hash is fixed in the market datum.
- Resolution uses commit-reveal randomness: the market stores
  `blake2b_256(randomness)` at creation and the oracle reveals the seed during
  resolution.
- Cancelled markets refund participant deposits by ticket before treasury can
  recover the sponsor prize.

## Implementation Status

The current repo supports real Preview transactions for create, multi-option
deposit, resolve, finalize, outcome claim, prize claim, cancel, ticket refund,
and treasury prize refund. The current Aiken validator enforces datum shape,
role signatures, explicit state transitions, continuation outputs, ADA
preservation/increase checks, datum-level ticket ownership, pro-rata winning
outcome claims, last-claim dust capture, deterministic sponsor-prize winner
verification, POSIX-ms close/challenge windows, and commit-reveal randomness.

It is still an MVP rather than a production escrow:

- ticket ownership is stored in the market datum rather than minted as
  independent transferable position UTxOs,
- fully paid-out markets are shown from verified Preview receipt seeds in the
  MVP app, but production discovery still requires an indexer/history layer once
  the final script UTxO is consumed,
- Lace browser UI still needs a full hardened-flow pass.

History API boundary:

- `GET /api/markets/history`
- `GET /api/markets/history/:marketId`

The current implementation serves verified Preview receipts from a seed module.
It does not use local browser storage. Production should replace that seed with
an indexer-backed DB while preserving the API shape.

Latest Preview smoke test completed on `preview-ticket-dustsafe-20260604-1`.
The final chain state has no remaining script UTxO after dev2/dev5 claimed
the 14 ADA outcome pool pro-rata and dev4 claimed the 25 ADA sponsor prize.
