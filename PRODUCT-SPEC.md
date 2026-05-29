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

### Ticket Datum

- `marketId`: bytes
- `ownerPkh`: verification key hash
- `optionId`: selected option id
- `ticketIndex`: integer
- `depositLovelace`: integer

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
- Resolution seed must be included in the finalized market state.
- Unclaimed prize can be refunded to treasury after an expiry window.
