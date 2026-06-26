# Outcome Draw Escrow

Cardano 기반 결과 에스크로와 참여자 추첨 보상을 결합한 MVP입니다.

## Product Shape

Outcome Draw Escrow는 Polymarket 스타일의 결과 기반 예치 흐름을 작게 가져오되,
paid lottery가 아니라 sponsor-funded participation prize draw로 설계합니다.

- 사용자는 여러 outcome option 중 하나에 참여합니다.
- creator는 안건과 판정 기준을 열고, sponsor는 별도 prize pool을 예치할 수 있습니다.
- oracle이 결과와 randomness seed를 제출합니다.
- 승리 option 참여자는 pro-rata claim을 합니다.
- 참여 ticket 보유자 중 한 명은 sponsor prize를 claim합니다.

## Stack

- Next.js 16 + React 19
- TypeScript strict mode
- Lucid Evolution for off-chain Cardano transactions
- Koios by default for keyless Preview provider access; Blockfrost remains configurable
- Aiken + Plutus V3 for on-chain validators

## Commands

```bash
pnpm install
pnpm dev
pnpm type-check
pnpm build
pnpm history:verify
```

`pnpm dev` copies the Cardano WASM runtime files that Lucid Evolution needs
inside Next.js server chunks. Run `pnpm dev:wasm` if a dev server was already
started and a Cardano WASM file is missing from `.next/`. `pnpm history:verify`
expects the dev server to be running and checks the market history API list,
single-market, and not-found paths.

Run the local Postgres history store:

```bash
docker compose up -d postgres
pnpm db:migrate
pnpm db:backfill
pnpm db:status
```

The local DB defaults to:

```bash
DATABASE_URL=postgresql://outcome:outcome@localhost:54329/outcome_draw_escrow
MARKET_HISTORY_STORE=database
```

Start the app with `MARKET_HISTORY_STORE=database` to serve completed market
history from Postgres instead of the verified seed file. The DB backfill uses
the same actual Preview receipt data as the seed, so the API contract remains:

- `GET /api/markets/history`
- `GET /api/markets/history/:marketId`

Create local Preview test wallets for real on-chain dev transactions:

```bash
pnpm dev:wallets:create
pnpm dev:wallets:public
pnpm dev:wallets:create-market -- --provider koios --market-id preview-ticket-dustsafe-20260604-1
pnpm dev:wallets:multi-deposit -- --provider koios --market-id preview-ticket-dustsafe-20260604-1
pnpm dev:wallets:resolve-flow -- --provider koios --market-id preview-ticket-dustsafe-20260604-1
pnpm dev:wallets:market -- --provider koios --market-id preview-ticket-dustsafe-20260604-1
```

The private wallet file is written under `.dev-wallets/` and is git-ignored.
Treat it as testnet-only spending material.

Preview transaction provider defaults:

```bash
NEXT_PUBLIC_CARDANO_NETWORK=Preview
NEXT_PUBLIC_CARDANO_PROVIDER=koios
```

Set `NEXT_PUBLIC_CARDANO_PROVIDER=blockfrost` and provide
`NEXT_PUBLIC_BLOCKFROST_PROJECT_ID` only when testing through Blockfrost.

Contracts require the Aiken CLI:

```bash
cd contracts
aiken check
aiken build
```

## MVP Milestones

1. Static product shell and typed domain model
2. Aiken validator with datum shape, signer, continuation, and value checks
3. Lucid Evolution transaction builders for create/deposit/resolve/claim
4. Preview testnet E2E: create market -> deposit -> resolve -> claim
5. Prize draw claim using oracle-signed randomness

## Current MVP Limits

The Preview dApp now submits real create, deposit, resolve, finalize, outcome
claim, prize claim, cancel, ticket refund, and treasury prize refund
transactions. The Aiken validator enforces market datum shape, role signatures,
explicit state transitions, continuation outputs for state-changing actions,
ADA preservation/increase checks, datum-level ticket ownership, pro-rata
outcome claiming, last-claim dust capture, deterministic sponsor-prize winner
verification, POSIX-ms close/challenge windows, and commit-reveal randomness.

Latest Preview smoke test:

- market id: `preview-ticket-dustsafe-20260604-1`
- script address: `addr_test1wq7e2ypapankr5rm6839r7qx9cgkezzpm35tt3a7eggxwrsk8qxuv`
- create: `c2d35305941ecf691335409c6558ac4aaf49d60e8119793bd2c2a8fc7183e3d7`
- deposits: `06eb76ac35285751879ab6087b36798050dacf6701996c2cb7bf2657b8e589ce`, `92bbb88456e48b115aeca235711babb1e443074f0dd6424d8080938868a2d393`, `1716a31b12f13777d803daad9feff88dac119ee656de07595b1441a65cd8ccb5`, `f7c5a31026275a4ceae3169a0c33ab08e58aed0d62846063488d5054fb0e3489`
- resolve: `fe01519c2a6f777911d2eb79aad0e4ba839f0c6e8e741174a614bfd75fa9e8a8`
- finalize: `ed7550583b893324515b7acef69a1d46728928c8ed8f9c7634fc637374eda030`
- outcome claims: `eb385d6525cd54da5ee8d9b70a090d3784085b8715b97560329e16eb1004cc8b` (dev2, 4 ADA), `9f8a0664c8a8c765c4b4913346d66e10dca7db7ceaaefdec2ecf658b088c4924` (dev5, 10 ADA)
- prize claim: `9e13b761edbc210c728c691a7b9a317326eedf1cf76924b09fba86f593390bc7` (dev4 ticket 2, 25 ADA)
- final chain state: no script UTxO remains for the market after all claimable ADA is paid out

Latest hardened cancel/refund Preview test:

- market id: `preview-hardened-20260604-1`
- script address: `addr_test1wqjn4s72rke84rp22fmth2yhulslfvmz89dugdphdue3flsdn77nn`
- create: `3e1b3c92de8d92d69ee8a6189a9fdcfbad83b6edf170d6bcfe04e56109c1bd56`
- deposits: `d9622e8b4a1f9912f4be9c1186cbebec8b4d7cc754d9561e94420dcd6d2cdf00`, `13e997e09adc986496c2e51cd09e19557e20d28c5a1710fc5e63face30dc0ea0`, `e594221162c3c2f42817a0568aeb8570e6bb1e1e5f1b4f16dbf20040ebced2be`, `7ecced2031b869b6c919b4f85c013d5c5e6782a26707dcd26ffb4429a7678f65`
- cancel: `f5e461df29adb580ccd2d8d835fe48e0278e282dcbcd9a9561ca2b766d725ad4`
- ticket refunds: `67d57d6466dc238490cd836e022b1cc04beb758dac39ecf2aad74a937462415d`, `93b680471b55a9ff989aa8d4316ee8d0cb20563d369cdb2e976cc27e0b1d651a`, `0343ce3b3fb642416bc3f7fc62d69a39317dbc4b5d5ee6bb216b6f9e448d3b0a`, `6871cbac2338cf53d926e83d4c4c9adbc38f422842563e88e02fcd576d554c82`
- treasury prize refund: `336f7c3d003da8f9ea70861f6d54d78e2313fb7757e7ceec7f9888f7c67ceca6`
- final chain state: no script UTxO remains after all deposits and sponsor prize are refunded

Latest hardened resolve/finalize/claim Preview test:

- market id: `preview-resolve-hardened-20260604-3`
- create: `4e4500ad55e29cd5a81ddf4cc180dfe5f7b1c516f2b0270a3a58e5c69100be37`
- deposit: `77c586d1922b69931186ea693a1ead5291a3e5310b3a95c5b19198c0390ddf2f` (dev2, 2 ADA)
- resolve: `c6aafb862c72e5810a756c96b1a09b33deb960db46f65dee380dd558f8905f8d`
- finalize: `0349a77296a778d26a7051af6d6cdffbfe64d3f3b5ea0e875c0508048bf98e05`
- outcome claim: `22fb78d9e8e57b7f949b4c20c6bbde67c89caf065a01f4b7743db6ebe5a1a55e` (dev2, 2 ADA)
- prize claim: `3cdc9c651580fb12e40353ce0d5590d65dbc773f9fa27ef5a4ef0cfd75d9f487` (dev2, 5 ADA)
- final chain state: no script UTxO remains after outcome and prize claims

It is still not a production escrow. Ticket positions are still held in the
market datum ledger rather than minted as independent transferable position
tokens. Completed markets are discoverable through verified receipt history:
the default store is the checked-in Preview seed, and `MARKET_HISTORY_STORE=database`
switches the API to the local Postgres history store. A production release still
needs a chain-following indexer worker keyed by market id and metadata, plus
retention/observability around cursor progress. Lace browser UI has not yet
been fully exercised against these hardened flows.

The MVP history boundary is exposed through:

- `GET /api/markets/history` for all verified completed Preview receipts
- `GET /api/markets/history/:marketId` for one completed market receipt

Those routes read either the verified seed file or Postgres, never local browser
storage. They are intentionally shaped so a production chain indexer can replace
the backfill path without changing the market list and detail components.

Do not use this validator for mainnet value until expiry/challenge policy,
position-token design, and external review are completed.
