# Contracts

This folder is the Aiken project for Outcome Draw Escrow.

The validator fixes the market datum/redeemer shape and enforces the core
single-UTxO state machine used by the Preview MVP.

Current off-chain MVP transactions exercise the complete lifecycle on Preview.
For state-changing actions, the validator checks:

- datum shape and non-negative pools,
- signer roles for oracle, creator, and treasury actions,
- explicit transitions for deposit, resolve, finalize, and cancel,
- continuation output to the same script address,
- unchanged market identity fields across transitions,
- locked ADA increase on deposit,
- locked ADA preservation on resolve, finalize, and cancel,
- datum-level participant ticket ownership,
- pro-rata outcome claims with last-claim dust capture,
- deterministic sponsor-prize winner checks from `blake2b_256(market_id || randomness)`,
- POSIX-ms close/challenge validity windows,
- commit-reveal randomness using `blake2b_256(randomness)`,
- cancelled ticket refunds before treasury can recover the sponsor prize.

Known remaining contract gaps:

- ticket positions are datum-ledger entries rather than independent transferable
  position tokens,
- fully paid-out markets need an external indexer/history layer for production
  discovery, even though the app can display verified Preview receipt seeds,
- external audit and adversarial load testing are still required before mainnet.

Latest Preview smoke test:

- market id: `preview-ticket-dustsafe-20260604-1`
- script address: `addr_test1wq7e2ypapankr5rm6839r7qx9cgkezzpm35tt3a7eggxwrsk8qxuv`
- create: `c2d35305941ecf691335409c6558ac4aaf49d60e8119793bd2c2a8fc7183e3d7`
- deposits: `06eb76ac35285751879ab6087b36798050dacf6701996c2cb7bf2657b8e589ce`, `92bbb88456e48b115aeca235711babb1e443074f0dd6424d8080938868a2d393`, `1716a31b12f13777d803daad9feff88dac119ee656de07595b1441a65cd8ccb5`, `f7c5a31026275a4ceae3169a0c33ab08e58aed0d62846063488d5054fb0e3489`
- resolve: `fe01519c2a6f777911d2eb79aad0e4ba839f0c6e8e741174a614bfd75fa9e8a8`
- finalize: `ed7550583b893324515b7acef69a1d46728928c8ed8f9c7634fc637374eda030`
- outcome claims: `eb385d6525cd54da5ee8d9b70a090d3784085b8715b97560329e16eb1004cc8b`, `9f8a0664c8a8c765c4b4913346d66e10dca7db7ceaaefdec2ecf658b088c4924`
- prize claim: `9e13b761edbc210c728c691a7b9a317326eedf1cf76924b09fba86f593390bc7`
- final state: no script UTxO remains for the market
