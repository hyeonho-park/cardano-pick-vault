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
- Aiken + Plutus V3 for on-chain validators

## Commands

```bash
pnpm install
pnpm dev
pnpm type-check
pnpm build
```

Contracts require the Aiken CLI:

```bash
cd contracts
aiken check
aiken build
```

## MVP Milestones

1. Static product shell and typed domain model
2. Aiken validator scaffold and contract test plan
3. Lucid Evolution transaction builders for create/deposit/resolve/claim
4. Preview testnet E2E: create market -> deposit -> resolve -> claim
5. Prize draw claim using oracle-signed randomness
