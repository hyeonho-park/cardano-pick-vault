import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  Constr,
  Data,
  getAddressDetails,
  Koios,
  Lucid,
  validatorToAddress,
} from '@lucid-evolution/lucid';
import { blake2b } from '@noble/hashes/blake2b';

const NETWORK = 'Preview';
const LOVELACE_PER_ADA = 1_000_000n;
const DEFAULT_ENDPOINT = 'http://localhost:3012/api/cardano/provider';
const DEFAULT_WALLETS_PATH = '.dev-wallets/preview-wallets.json';
const MARKET_VALIDATOR_TITLE = 'outcome_draw.outcome_draw.spend';
const KOIOS_PREVIEW_URL = 'https://preview.koios.rest/api/v1';

const args = process.argv.slice(2);
const command = args[0] ?? 'summary';

function getOption(name, fallback) {
  const index = args.indexOf(name);
  return index >= 0 ? (args[index + 1] ?? fallback) : fallback;
}

function adaToLovelace(ada) {
  return BigInt(Math.floor(Number(ada) * Number(LOVELACE_PER_ADA)));
}

function utf8ToHex(value) {
  return Array.from(new TextEncoder().encode(value))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function hexToUtf8(value) {
  const bytes = value.match(/.{1,2}/g)?.map((byte) => Number.parseInt(byte, 16)) ?? [];
  return new TextDecoder().decode(new Uint8Array(bytes));
}

function bytesToHex(bytes) {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function stringifyWithBigInt(value) {
  return JSON.stringify(value, (_key, nextValue) => {
    if (typeof nextValue === 'bigint') {
      return { __bigint: nextValue.toString() };
    }

    return nextValue;
  });
}

function parseWithBigInt(value) {
  return JSON.parse(value, (_key, nextValue) => {
    if (
      nextValue
      && typeof nextValue === 'object'
      && Object.keys(nextValue).length === 1
      && typeof nextValue.__bigint === 'string'
    ) {
      return BigInt(nextValue.__bigint);
    }

    return nextValue;
  });
}

class ProviderProxy {
  constructor(endpoint) {
    this.endpoint = endpoint;
  }

  getProtocolParameters() {
    return this.request('getProtocolParameters');
  }

  getUtxos(addressOrCredential) {
    return this.request('getUtxos', [addressOrCredential]);
  }

  getUtxosWithUnit(addressOrCredential, unit) {
    return this.request('getUtxosWithUnit', [addressOrCredential, unit]);
  }

  getUtxoByUnit(unit) {
    return this.request('getUtxoByUnit', [unit]);
  }

  getUtxosByOutRef(outRefs) {
    return this.request('getUtxosByOutRef', [outRefs]);
  }

  getDelegation(rewardAddress) {
    return this.request('getDelegation', [rewardAddress]);
  }

  getDatum(datumHash) {
    return this.request('getDatum', [datumHash]);
  }

  awaitTx(txHash, checkInterval) {
    return this.request('awaitTx', [txHash, checkInterval]);
  }

  submitTx(tx) {
    return this.request('submitTx', [tx]);
  }

  evaluateTx(tx, additionalUTxOs) {
    return this.request('evaluateTx', [tx, additionalUTxOs]);
  }

  async request(method, params = []) {
    const response = await fetch(this.endpoint, {
      body: stringifyWithBigInt({ method, args: params }),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    });
    const payload = parseWithBigInt(await response.text());

    if (!response.ok || payload.error) {
      throw new Error(`${method}: ${payload.error ?? 'Cardano provider request failed'}`);
    }

    return payload.result;
  }
}

class KoiosCompatProvider {
  constructor(baseUrl = KOIOS_PREVIEW_URL, token) {
    this.baseUrl = baseUrl;
    this.token = token;
    this.inner = new Koios(baseUrl, token);
  }

  async getProtocolParameters() {
    const epochNo = await this.getCurrentEpochNo();
    const response = await fetch(`${this.baseUrl}/epoch_params?epoch_no=eq.${epochNo}&limit=1`, {
      headers: this.token ? { Authorization: `Bearer ${this.token}` } : undefined,
    });

    if (!response.ok) {
      throw new Error(`Koios epoch params request failed: ${response.status}`);
    }

    const [params] = await response.json();

    if (!params) {
      throw new Error('Koios did not return epoch parameters.');
    }

    return {
      minFeeA: Number(params.min_fee_a),
      minFeeB: Number(params.min_fee_b),
      maxTxSize: Number(params.max_tx_size),
      maxValSize: Number(params.max_val_size),
      keyDeposit: BigInt(params.key_deposit),
      poolDeposit: BigInt(params.pool_deposit),
      drepDeposit: BigInt(params.drep_deposit),
      govActionDeposit: BigInt(params.gov_action_deposit),
      priceMem: Number(params.price_mem),
      priceStep: Number(params.price_step),
      maxTxExMem: BigInt(params.max_tx_ex_mem),
      maxTxExSteps: BigInt(params.max_tx_ex_steps),
      coinsPerUtxoByte: BigInt(params.coins_per_utxo_size),
      collateralPercentage: Number(params.collateral_percent),
      maxCollateralInputs: Number(params.max_collateral_inputs),
      minFeeRefScriptCostPerByte: Number(params.min_fee_ref_script_cost_per_byte),
      costModels: {
        PlutusV1: [...params.cost_models.PlutusV1],
        PlutusV2: [...params.cost_models.PlutusV2],
        PlutusV3: [...params.cost_models.PlutusV3],
      },
    };
  }

  async getCurrentEpochNo() {
    const response = await fetch(`${this.baseUrl}/tip`, {
      headers: this.token ? { Authorization: `Bearer ${this.token}` } : undefined,
    });

    if (!response.ok) {
      throw new Error(`Koios tip request failed: ${response.status}`);
    }

    const [tip] = await response.json();

    if (!tip) {
      throw new Error('Koios did not return a chain tip.');
    }

    return tip.epoch_no;
  }

  getUtxos(addressOrCredential) {
    return this.inner.getUtxos(addressOrCredential);
  }

  getUtxosWithUnit(addressOrCredential, unit) {
    return this.inner.getUtxosWithUnit(addressOrCredential, unit);
  }

  getUtxoByUnit(unit) {
    return this.inner.getUtxoByUnit(unit);
  }

  getUtxosByOutRef(outRefs) {
    return this.inner.getUtxosByOutRef(outRefs);
  }

  async getDelegation(rewardAddress) {
    const response = await fetch(`${this.baseUrl}/account_info`, {
      body: JSON.stringify({ _stake_addresses: [rewardAddress] }),
      headers: {
        'Content-Type': 'application/json',
        ...(this.token ? { Authorization: `Bearer ${this.token}` } : {}),
      },
      method: 'POST',
    });

    if (!response.ok) {
      return { poolId: null, rewards: 0n };
    }

    const [account] = await response.json();

    if (!account) {
      return { poolId: null, rewards: 0n };
    }

    return {
      poolId: account.delegated_pool,
      rewards: BigInt(account.rewards_available),
    };
  }

  getDatum(datumHash) {
    return this.inner.getDatum(datumHash);
  }

  awaitTx(txHash, checkInterval) {
    return this.inner.awaitTx(txHash, checkInterval);
  }

  submitTx(tx) {
    return this.inner.submitTx(tx);
  }

  evaluateTx(tx, additionalUTxOs) {
    return this.inner.evaluateTx(tx, additionalUTxOs);
  }
}

async function loadWalletFile() {
  const path = resolve(getOption('--wallets', DEFAULT_WALLETS_PATH));
  return JSON.parse(await readFile(path, 'utf8'));
}

async function loadBlueprint() {
  return JSON.parse(await readFile(resolve('contracts/plutus.json'), 'utf8'));
}

function getMarketValidator(blueprint) {
  const validator = blueprint.validators.find((candidate) => candidate.title === MARKET_VALIDATOR_TITLE);

  if (!validator) {
    throw new Error(`Missing Aiken validator: ${MARKET_VALIDATOR_TITLE}`);
  }

  return {
    script: validator.compiledCode,
    type: 'PlutusV3',
  };
}

function encodeMarketDatum(datum) {
  return Data.to(
    new Constr(0, [
      datum.marketIdHex,
      datum.creatorPkh,
      datum.oraclePkh,
      datum.treasuryPkh,
      datum.outcomeOptionIdsHex,
      datum.optionPoolsLovelace,
      datum.prizePoolLovelace,
      datum.ticketCount,
      datum.closeAtSlot,
      datum.challengeEndsAtSlot,
      new Constr({ Open: 0, Resolved: 1, Finalized: 2, Cancelled: 3 }[datum.status], []),
      datum.winningOptionIdHex === null ? new Constr(1, []) : new Constr(0, [datum.winningOptionIdHex]),
      datum.randomnessHex === null ? new Constr(1, []) : new Constr(0, [datum.randomnessHex]),
      datum.randomnessCommitmentHex,
      datum.outcomeClaimedLovelace,
      datum.prizeClaimed,
      datum.tickets.map(encodeTicketDatum),
    ]),
  );
}

function decodeMarketDatum(datumCbor) {
  const decoded = Data.from(datumCbor);

  if (!(decoded instanceof Constr) || decoded.index !== 0 || decoded.fields.length !== 17) {
    throw new Error('Invalid market datum shape.');
  }

  return {
    marketIdHex: decoded.fields[0],
    creatorPkh: decoded.fields[1],
    oraclePkh: decoded.fields[2],
    treasuryPkh: decoded.fields[3],
    outcomeOptionIdsHex: decoded.fields[4],
    optionPoolsLovelace: decoded.fields[5],
    prizePoolLovelace: decoded.fields[6],
    ticketCount: decoded.fields[7],
    closeAtSlot: decoded.fields[8],
    challengeEndsAtSlot: decoded.fields[9],
    status: { 0: 'Open', 1: 'Resolved', 2: 'Finalized', 3: 'Cancelled' }[decoded.fields[10].index],
    winningOptionIdHex: decoded.fields[11].index === 1 ? null : decoded.fields[11].fields[0],
    randomnessHex: decoded.fields[12].index === 1 ? null : decoded.fields[12].fields[0],
    randomnessCommitmentHex: decoded.fields[13],
    outcomeClaimedLovelace: decoded.fields[14],
    prizeClaimed: decoded.fields[15],
    tickets: decoded.fields[16].map(decodeTicketDatum),
  };
}

function encodeTicketDatum(ticket) {
  return new Constr(0, [
    ticket.ownerPkh,
    ticket.optionIdHex,
    ticket.depositLovelace,
    ticket.outcomeClaimed,
    ticket.prizeClaimed,
  ]);
}

function decodeTicketDatum(ticket) {
  if (!(ticket instanceof Constr) || ticket.index !== 0 || ticket.fields.length !== 5) {
    throw new Error('Invalid ticket datum shape.');
  }

  return {
    ownerPkh: ticket.fields[0],
    optionIdHex: ticket.fields[1],
    depositLovelace: ticket.fields[2],
    outcomeClaimed: ticket.fields[3],
    prizeClaimed: ticket.fields[4],
  };
}

function encodeAction(action) {
  if (typeof action === 'object') {
    const actionIndex = {
      ClaimOutcome: 3,
      ClaimPrize: 4,
      RefundTicket: 6,
    }[action.type];

    return Data.to(
      new Constr(actionIndex, [BigInt(action.ticketIndex)]),
    );
  }

  return Data.to(
    new Constr(
      {
        Deposit: 0,
        Resolve: 1,
        Finalize: 2,
        Cancel: 5,
        RefundTreasury: 7,
      }[action],
      [],
    ),
  );
}

async function resolveUtxoDatum(utxo, provider) {
  if (utxo.datum) {
    return utxo.datum;
  }

  if (!utxo.datumHash) {
    return null;
  }

  return provider.getDatum(utxo.datumHash);
}

async function sumLovelace(provider, address) {
  const utxos = await provider.getUtxos(address);
  return utxos.reduce((sum, utxo) => sum + (utxo.assets.lovelace ?? 0n), 0n);
}

async function waitForUtxo(provider, address, predicate, label) {
  for (let attempt = 0; attempt < 90; attempt += 1) {
    const utxos = await provider.getUtxos(address);

    if (utxos.some(predicate)) {
      return;
    }

    await new Promise((resolveWait) => setTimeout(resolveWait, 2_000));
  }

  throw new Error(`Timed out waiting for ${label}.`);
}

async function createLucidForWallet(provider, wallet) {
  const lucid = await Lucid(provider, NETWORK);
  lucid.selectWallet.fromSeed(wallet.seedPhrase, { addressType: 'Base' });
  return lucid;
}

async function fundDevWallets(context) {
  const amountLovelace = adaToLovelace(getOption('--amount-ada', '100'));
  const source = context.wallets.find((wallet) => wallet.label === 'dev1');
  const targets = context.wallets.filter((wallet) => wallet.label !== 'dev1');

  if (!source) {
    throw new Error('dev1 wallet is required for funding.');
  }

  const underfundedTargets = [];

  for (const target of targets) {
    const balance = await sumLovelace(context.provider, target.address);

    if (balance < amountLovelace / 2n) {
      underfundedTargets.push(target);
    }
  }

  if (underfundedTargets.length === 0) {
    console.log('dev2-dev5 already have enough Preview tADA for this test.');
    return null;
  }

  const lucid = await createLucidForWallet(context.provider, source);
  let txBuilder = lucid.newTx();

  for (const target of underfundedTargets) {
    txBuilder = txBuilder.pay.ToAddress(target.address, { lovelace: amountLovelace });
  }

  const tx = await txBuilder
    .attachMetadata(674, {
      action: 'fund-dev-wallets',
      app: 'outcome-draw-escrow',
      targets: underfundedTargets.map((target) => target.label),
    })
    .complete();
  const signedTx = await tx.sign.withWallet().complete();
  const txHash = await signedTx.submit();

  console.log(`fund tx: ${txHash}`);

  for (const target of underfundedTargets) {
    await waitForUtxo(
      context.provider,
      target.address,
      (utxo) => utxo.txHash === txHash,
      `${target.label} funding tx ${txHash}`,
    );
  }

  return txHash;
}

async function createMarket(context, input) {
  const wallet = requireWallet(context, input.walletLabel);
  const paymentCredential = getAddressDetails(wallet.address).paymentCredential;

  if (!paymentCredential || paymentCredential.type !== 'Key') {
    throw new Error(`Missing payment key hash for ${wallet.label}.`);
  }

  const prizeLovelace = adaToLovelace(input.prizeAda);
  const outputLovelace = prizeLovelace > 2_000_000n ? prizeLovelace : 2_000_000n;
  const options = input.options.map(utf8ToHex);
  const randomnessHex = normalizeHex(input.randomnessHex);
  const datum = encodeMarketDatum({
    challengeEndsAtSlot: input.challengeEndsAtSlot,
    closeAtSlot: input.closeAtSlot,
    creatorPkh: paymentCredential.hash,
    marketIdHex: utf8ToHex(input.marketId),
    oraclePkh: paymentCredential.hash,
    optionPoolsLovelace: options.map(() => 0n),
    outcomeOptionIdsHex: options,
    prizePoolLovelace: prizeLovelace,
    randomnessHex: null,
    randomnessCommitmentHex: hashRandomnessHex(randomnessHex),
    status: 'Open',
    ticketCount: 0n,
    outcomeClaimedLovelace: 0n,
    prizeClaimed: 0n,
    treasuryPkh: paymentCredential.hash,
    tickets: [],
    winningOptionIdHex: null,
  });
  const lucid = await createLucidForWallet(context.provider, wallet);
  const tx = await lucid
    .newTx()
    .pay.ToContract(context.scriptAddress, { kind: 'inline', value: datum }, { lovelace: outputLovelace })
    .attachMetadata(674, {
      action: 'create-market',
      app: 'outcome-draw-escrow',
      marketId: input.marketId,
      options: input.options,
      prizeLovelace: prizeLovelace.toString(),
      randomnessCommitmentHex: hashRandomnessHex(randomnessHex),
      wallet: input.walletLabel,
    })
    .complete();
  const signedTx = await tx.sign.withWallet().complete();
  const txHash = await signedTx.submit();

  console.log(`${wallet.label} create-market tx: ${txHash}`);
  await waitForUtxo(context.provider, context.scriptAddress, (candidate) => candidate.txHash === txHash, txHash);

  return txHash;
}

async function findMarketUtxo(context, marketId) {
  const marketIdHex = utf8ToHex(marketId);
  const utxos = await context.provider.getUtxos(context.scriptAddress);

  for (const utxo of utxos) {
    const datumCbor = await resolveUtxoDatum(utxo, context.provider);

    if (!datumCbor) {
      continue;
    }

    const datum = decodeMarketDatum(datumCbor);

    if (datum.marketIdHex === marketIdHex) {
      return { datum, utxo };
    }
  }

  throw new Error(`Market UTxO not found: ${marketId}`);
}

async function deposit(context, input) {
  const wallet = context.wallets.find((candidate) => candidate.label === input.walletLabel);

  if (!wallet) {
    throw new Error(`Missing wallet: ${input.walletLabel}`);
  }

  const { datum, utxo } = await findMarketUtxo(context, input.marketId);
  const optionIdHex = utf8ToHex(input.optionId);
  const optionIndex = datum.outcomeOptionIdsHex.findIndex((candidate) => candidate === optionIdHex);

  if (optionIndex < 0) {
    throw new Error(`Unknown outcome option: ${input.optionId}`);
  }

  assertBefore(datum.closeAtSlot, 'Deposit window is closed.');

  const amountLovelace = adaToLovelace(input.amountAda);
  const ownerPkh = getWalletPaymentKeyHash(wallet);
  const nextPools = [...datum.optionPoolsLovelace];
  nextPools[optionIndex] = (nextPools[optionIndex] ?? 0n) + amountLovelace;

  const nextDatum = encodeMarketDatum({
    ...datum,
    optionPoolsLovelace: nextPools,
    ticketCount: datum.ticketCount + 1n,
    tickets: [
      ...datum.tickets,
      {
        depositLovelace: amountLovelace,
        optionIdHex,
        outcomeClaimed: 0n,
        ownerPkh,
        prizeClaimed: 0n,
      },
    ],
  });
  const nextAssets = {
    ...utxo.assets,
    lovelace: (utxo.assets.lovelace ?? 0n) + amountLovelace,
  };

  const lucid = await createLucidForWallet(context.provider, wallet);
  const tx = await lucid
    .newTx()
    .collectFrom([utxo], encodeAction('Deposit'))
    .attach.SpendingValidator(context.validator)
    .pay.ToContract(context.scriptAddress, { kind: 'inline', value: nextDatum }, nextAssets)
    .addSigner(wallet.address)
    .validTo(toUnixTime(beforeBoundary(datum.closeAtSlot)))
    .attachMetadata(674, {
      action: 'deposit',
      amountLovelace: amountLovelace.toString(),
      app: 'outcome-draw-escrow',
      marketId: input.marketId,
      optionId: input.optionId,
      wallet: input.walletLabel,
    })
    .complete();
  const signedTx = await tx.sign.withWallet().complete();
  const txHash = await signedTx.submit();

  console.log(`${input.walletLabel} deposit tx: ${txHash}`);
  await waitForUtxo(context.provider, context.scriptAddress, (candidate) => candidate.txHash === txHash, txHash);

  return txHash;
}

async function resolveMarket(context, input) {
  const wallet = requireWallet(context, input.walletLabel);
  const { datum, utxo } = await findMarketUtxo(context, input.marketId);

  if (datum.status !== 'Open') {
    throw new Error(`Market must be Open to resolve. Current status: ${datum.status}`);
  }

  const winningOptionIdHex = utf8ToHex(input.winningOptionId);

  if (!datum.outcomeOptionIdsHex.includes(winningOptionIdHex)) {
    throw new Error(`Unknown winning outcome option: ${input.winningOptionId}`);
  }

  const randomnessHex = normalizeHex(input.randomnessHex);

  if (hashRandomnessHex(randomnessHex) !== datum.randomnessCommitmentHex) {
    throw new Error('Randomness seed does not match the market commitment.');
  }

  assertAtOrAfter(datum.closeAtSlot, 'Market is not closed yet.');
  assertBefore(datum.challengeEndsAtSlot, 'Resolution challenge window has ended.');

  const nextDatum = encodeMarketDatum({
    ...datum,
    randomnessHex,
    status: 'Resolved',
    winningOptionIdHex,
  });
  const lucid = await createLucidForWallet(context.provider, wallet);
  const tx = await lucid
    .newTx()
    .collectFrom([utxo], encodeAction('Resolve'))
    .attach.SpendingValidator(context.validator)
    .pay.ToContract(context.scriptAddress, { kind: 'inline', value: nextDatum }, utxo.assets)
    .addSigner(wallet.address)
    .validFrom(toUnixTime(afterBoundary(datum.closeAtSlot)))
    .validTo(toUnixTime(beforeBoundary(datum.challengeEndsAtSlot)))
    .attachMetadata(674, {
      action: 'resolve-market',
      app: 'outcome-draw-escrow',
      marketId: input.marketId,
      randomnessHex,
      winningOptionId: input.winningOptionId,
      wallet: input.walletLabel,
    })
    .complete();
  const signedTx = await tx.sign.withWallet().complete();
  const txHash = await signedTx.submit();

  console.log(`${input.walletLabel} resolve tx: ${txHash}`);
  await waitForUtxo(context.provider, context.scriptAddress, (candidate) => candidate.txHash === txHash, txHash);

  return txHash;
}

async function finalizeMarket(context, input) {
  const wallet = requireWallet(context, input.walletLabel);
  const { datum, utxo } = await findMarketUtxo(context, input.marketId);

  if (datum.status !== 'Resolved') {
    throw new Error(`Market must be Resolved to finalize. Current status: ${datum.status}`);
  }

  assertAtOrAfter(datum.challengeEndsAtSlot, 'Challenge window has not ended yet.');

  const nextDatum = encodeMarketDatum({
    ...datum,
    status: 'Finalized',
  });
  const lucid = await createLucidForWallet(context.provider, wallet);
  const tx = await lucid
    .newTx()
    .collectFrom([utxo], encodeAction('Finalize'))
    .attach.SpendingValidator(context.validator)
    .pay.ToContract(context.scriptAddress, { kind: 'inline', value: nextDatum }, utxo.assets)
    .addSigner(wallet.address)
    .validFrom(toUnixTime(afterBoundary(datum.challengeEndsAtSlot)))
    .attachMetadata(674, {
      action: 'finalize-market',
      app: 'outcome-draw-escrow',
      marketId: input.marketId,
      wallet: input.walletLabel,
    })
    .complete();
  const signedTx = await tx.sign.withWallet().complete();
  const txHash = await signedTx.submit();

  console.log(`${input.walletLabel} finalize tx: ${txHash}`);
  await waitForUtxo(context.provider, context.scriptAddress, (candidate) => candidate.txHash === txHash, txHash);

  return txHash;
}

async function cancelMarket(context, input) {
  const wallet = requireWallet(context, input.walletLabel);
  const { datum, utxo } = await findMarketUtxo(context, input.marketId);

  if (datum.status !== 'Open' && datum.status !== 'Resolved') {
    throw new Error(`Market must be Open or Resolved to cancel. Current status: ${datum.status}`);
  }

  assertAtOrAfter(datum.closeAtSlot, 'Market can be cancelled only after close.');

  const nextDatum = encodeMarketDatum({
    ...datum,
    randomnessHex: null,
    status: 'Cancelled',
    winningOptionIdHex: null,
  });
  const lucid = await createLucidForWallet(context.provider, wallet);
  const tx = await lucid
    .newTx()
    .collectFrom([utxo], encodeAction('Cancel'))
    .attach.SpendingValidator(context.validator)
    .pay.ToContract(context.scriptAddress, { kind: 'inline', value: nextDatum }, utxo.assets)
    .addSigner(wallet.address)
    .validFrom(toUnixTime(afterBoundary(datum.closeAtSlot)))
    .attachMetadata(674, {
      action: 'cancel-market',
      app: 'outcome-draw-escrow',
      marketId: input.marketId,
      wallet: input.walletLabel,
    })
    .complete();
  const signedTx = await tx.sign.withWallet().complete();
  const txHash = await signedTx.submit();

  console.log(`${input.walletLabel} cancel tx: ${txHash}`);
  await waitForUtxo(context.provider, context.scriptAddress, (candidate) => candidate.txHash === txHash, txHash);

  return txHash;
}

async function claimOutcome(context, input) {
    const wallet = requireWallet(context, input.walletLabel);
    const { datum, utxo } = await findMarketUtxo(context, input.marketId);

  if (datum.status !== 'Finalized') {
    throw new Error(`Market must be Finalized to claim. Current status: ${datum.status}`);
  }

  if (!datum.winningOptionIdHex) {
    throw new Error('Market has no winning outcome.');
  }

    const claimantPkh = getWalletPaymentKeyHash(wallet);
    const ticketIndex = datum.tickets.findIndex(
      (ticket) =>
        ticket.ownerPkh === claimantPkh
        && ticket.optionIdHex === datum.winningOptionIdHex
        && ticket.outcomeClaimed === 0n,
    );

    if (ticketIndex < 0) {
      throw new Error(`No unclaimed winning ticket found for ${input.walletLabel}.`);
    }

    const ticket = datum.tickets[ticketIndex];
    const payoutLovelace = calculateOutcomePayout(datum, ticketIndex);

    if (payoutLovelace <= 0n) {
      throw new Error('Winning outcome payout is zero.');
    }

    console.log(
      `${input.walletLabel} outcome claim ticket ${ticketIndex}, payout ${Number(payoutLovelace) / Number(LOVELACE_PER_ADA)} ADA`,
    );

    const nextTickets = [...datum.tickets];
    nextTickets[ticketIndex] = {
      ...ticket,
      outcomeClaimed: 1n,
    };

    return claimPayout(context, {
      action: { type: 'ClaimOutcome', ticketIndex },
      marketId: input.marketId,
      nextDatum: {
        ...datum,
        outcomeClaimedLovelace: datum.outcomeClaimedLovelace + payoutLovelace,
        tickets: nextTickets,
      },
      payoutLovelace,
    utxo,
    walletLabel: input.walletLabel,
  });
}

async function refundTicket(context, input) {
  const wallet = requireWallet(context, input.walletLabel);
  const { datum, utxo } = await findMarketUtxo(context, input.marketId);

  if (datum.status !== 'Cancelled') {
    throw new Error(`Market must be Cancelled to refund tickets. Current status: ${datum.status}`);
  }

  const claimantPkh = getWalletPaymentKeyHash(wallet);
  const ticketIndex = datum.tickets.findIndex(
    (ticket) => ticket.ownerPkh === claimantPkh && ticket.outcomeClaimed === 0n,
  );

  if (ticketIndex < 0) {
    throw new Error(`No refundable ticket found for ${input.walletLabel}.`);
  }

  const ticket = datum.tickets[ticketIndex];
  const nextTickets = [...datum.tickets];
  nextTickets[ticketIndex] = {
    ...ticket,
    outcomeClaimed: 1n,
  };

  console.log(
    `${input.walletLabel} refund ticket ${ticketIndex}, payout ${Number(ticket.depositLovelace) / Number(LOVELACE_PER_ADA)} ADA`,
  );

  return claimPayout(context, {
    action: { type: 'RefundTicket', ticketIndex },
    marketId: input.marketId,
    nextDatum: {
      ...datum,
      outcomeClaimedLovelace: datum.outcomeClaimedLovelace + ticket.depositLovelace,
      tickets: nextTickets,
    },
    payoutLovelace: ticket.depositLovelace,
    utxo,
    walletLabel: input.walletLabel,
  });
}

async function refundTreasury(context, input) {
  const wallet = requireWallet(context, input.walletLabel);
  const { datum, utxo } = await findMarketUtxo(context, input.marketId);

  if (datum.status !== 'Cancelled') {
    throw new Error(`Market must be Cancelled to refund treasury. Current status: ${datum.status}`);
  }

  if (!datum.tickets.every((ticket) => ticket.outcomeClaimed === 1n)) {
    throw new Error('Refund all ticket deposits before refunding the sponsor prize.');
  }

  if (datum.prizeClaimed === 1n || datum.prizePoolLovelace <= 0n) {
    throw new Error('Sponsor prize has already been refunded or is empty.');
  }

  console.log(`${wallet.label} treasury refund, payout ${Number(datum.prizePoolLovelace) / Number(LOVELACE_PER_ADA)} ADA`);

  return claimPayout(context, {
    action: 'RefundTreasury',
    marketId: input.marketId,
    nextDatum: {
      ...datum,
      prizeClaimed: 1n,
    },
    payoutLovelace: datum.prizePoolLovelace,
    utxo,
    walletLabel: input.walletLabel,
  });
}

async function claimPrize(context, input) {
    const wallet = requireWallet(context, input.walletLabel);
    const { datum, utxo } = await findMarketUtxo(context, input.marketId);

  if (datum.status !== 'Finalized') {
    throw new Error(`Market must be Finalized to claim. Current status: ${datum.status}`);
  }

    if (datum.prizeClaimed === 1n || datum.prizePoolLovelace <= 0n) {
      throw new Error('Sponsor prize has already been claimed.');
    }

    const ticketIndex = getPrizeWinnerTicketIndex(datum);
    const ticket = datum.tickets[ticketIndex];
    const claimantPkh = getWalletPaymentKeyHash(wallet);

    if (!ticket || ticket.ownerPkh !== claimantPkh) {
      throw new Error(`${input.walletLabel} does not own the winning prize ticket.`);
    }

    const nextTickets = [...datum.tickets];
    nextTickets[ticketIndex] = {
      ...ticket,
      prizeClaimed: 1n,
    };

    console.log(
      `${input.walletLabel} prize claim ticket ${ticketIndex}, payout ${Number(datum.prizePoolLovelace) / Number(LOVELACE_PER_ADA)} ADA`,
    );

    return claimPayout(context, {
      action: { type: 'ClaimPrize', ticketIndex },
      marketId: input.marketId,
      nextDatum: {
        ...datum,
        prizeClaimed: 1n,
        tickets: nextTickets,
      },
      payoutLovelace: datum.prizePoolLovelace,
    utxo,
    walletLabel: input.walletLabel,
  });
}

async function claimPayout(context, input) {
  const wallet = requireWallet(context, input.walletLabel);
  const lucid = await createLucidForWallet(context.provider, wallet);
  const remainingAssets = {
    ...input.utxo.assets,
    lovelace: (input.utxo.assets.lovelace ?? 0n) - input.payoutLovelace,
  };

  if (remainingAssets.lovelace < 0n) {
    throw new Error('Payout exceeds locked ADA.');
  }

  let txBuilder = lucid
    .newTx()
    .collectFrom([input.utxo], encodeAction(input.action))
    .attach.SpendingValidator(context.validator)
    .pay.ToAddress(wallet.address, { lovelace: input.payoutLovelace })
    .addSigner(wallet.address);

  const shouldRelock = shouldRelockMarket(input.nextDatum, remainingAssets);

  if (shouldRelock) {
    txBuilder = txBuilder.pay.ToContract(
      context.scriptAddress,
      { kind: 'inline', value: encodeMarketDatum(input.nextDatum) },
      remainingAssets,
    );
  }

  const tx = await txBuilder
    .attachMetadata(674, {
      action: input.metadataAction ?? defaultMetadataAction(input.action),
      app: 'outcome-draw-escrow',
      marketId: input.marketId,
      payoutLovelace: input.payoutLovelace.toString(),
      ...(typeof input.action === 'object' ? { ticketIndex: String(input.action.ticketIndex) } : {}),
      wallet: input.walletLabel,
    })
    .complete();
  const signedTx = await tx.sign.withWallet().complete();
  const txHash = await signedTx.submit();

  console.log(`${input.walletLabel} ${defaultMetadataAction(input.action)} tx: ${txHash}`);

  if (shouldRelock) {
    await waitForUtxo(context.provider, context.scriptAddress, (candidate) => candidate.txHash === txHash, txHash);
  }

  return txHash;
}

function defaultMetadataAction(action) {
  if (typeof action === 'string') {
    return action === 'RefundTreasury' ? 'refund-treasury' : action;
  }

  return {
    ClaimOutcome: 'claim-outcome',
    ClaimPrize: 'claim-prize',
    RefundTicket: 'refund-ticket',
  }[action.type];
}

function printMarketSummary(label, datum, utxo) {
  const options = datum.outcomeOptionIdsHex.map((optionIdHex, index) => ({
    id: hexToUtf8(optionIdHex),
    ada: Number(datum.optionPoolsLovelace[index] ?? 0n) / Number(LOVELACE_PER_ADA),
  }));

  console.log(label);
  console.log(`  tx: ${utxo.txHash}`);
  console.log(`  locked: ${Number(utxo.assets.lovelace ?? 0n) / Number(LOVELACE_PER_ADA)} ADA`);
  console.log(`  tickets: ${datum.ticketCount.toString()}`);
  console.log(`  close ms: ${datum.closeAtSlot.toString()}`);
  console.log(`  challenge ends ms: ${datum.challengeEndsAtSlot.toString()}`);
  console.log(`  status: ${datum.status}`);
  console.log(`  winning: ${datum.winningOptionIdHex ? hexToUtf8(datum.winningOptionIdHex) : '-'}`);
  console.log(`  commitment: ${datum.randomnessCommitmentHex}`);
  console.log(`  prize: ${Number(datum.prizePoolLovelace) / Number(LOVELACE_PER_ADA)} ADA`);
  console.log(`  outcome claimed: ${Number(datum.outcomeClaimedLovelace) / Number(LOVELACE_PER_ADA)} ADA`);
  console.log(`  prize claimed: ${datum.prizeClaimed.toString()}`);
  console.log(`  options: ${options.map((option) => `${option.id}=${option.ada}`).join(', ')}`);
}

function requireWallet(context, label) {
  const wallet = context.wallets.find((candidate) => candidate.label === label);

  if (!wallet) {
    throw new Error(`Missing wallet: ${label}`);
  }

  return wallet;
}

function normalizeHex(value) {
  const normalized = value.trim().toLowerCase();

  if (!/^[0-9a-f]+$/.test(normalized) || normalized.length % 2 !== 0) {
    throw new Error('Randomness seed must be an even-length hex string.');
  }

  return normalized;
}

function hashRandomnessHex(randomnessHex) {
  return bytesToHex(blake2b(hexToBytes(randomnessHex), { dkLen: 32 }));
}

function toUnixTime(value) {
  const unixTime = Number(value);

  if (!Number.isSafeInteger(unixTime) || unixTime < 0) {
    throw new Error(`Invalid transaction validity time: ${value.toString()}`);
  }

  return unixTime;
}

function beforeBoundary(deadlineMs) {
  return deadlineMs - 1_000n;
}

function afterBoundary(deadlineMs) {
  return deadlineMs + 1_000n;
}

function assertBefore(deadlineMs, message) {
  if (BigInt(Date.now()) >= deadlineMs) {
    throw new Error(message);
  }
}

function assertAtOrAfter(deadlineMs, message) {
  if (BigInt(Date.now()) < deadlineMs) {
    throw new Error(message);
  }
}

function shouldRelockMarket(datum, assets) {
    const hasClaimableValue = getRemainingClaimableLovelace(datum) > 0n;

  if (!hasClaimableValue) {
    return false;
  }

  if ((assets.lovelace ?? 0n) < 2_000_000n) {
    throw new Error('Remaining script value is below the minimum output lovelace.');
  }

    return true;
  }

function getWalletPaymentKeyHash(wallet) {
  const paymentCredential = getAddressDetails(wallet.address).paymentCredential;

  if (!paymentCredential || paymentCredential.type !== 'Key') {
    throw new Error(`Missing payment key hash for ${wallet.label}.`);
  }

  return paymentCredential.hash;
}

function calculateOutcomePayout(datum, ticketIndex) {
  const ticket = datum.tickets[ticketIndex];

  if (!ticket || !datum.winningOptionIdHex || ticket.optionIdHex !== datum.winningOptionIdHex) {
    throw new Error('Ticket is not eligible for the winning outcome.');
  }

  const totalOutcomePool = getTotalOutcomePool(datum);
  const winningDepositTotal = datum.tickets.reduce(
    (sum, nextTicket) =>
      nextTicket.optionIdHex === datum.winningOptionIdHex
        ? sum + nextTicket.depositLovelace
        : sum,
    0n,
  );

  if (winningDepositTotal <= 0n) {
    throw new Error('Winning outcome has no ticket deposits.');
  }

  const remainingWinningTicketCount = datum.tickets.filter(
    (nextTicket) =>
      nextTicket.optionIdHex === datum.winningOptionIdHex
      && nextTicket.outcomeClaimed === 0n,
  ).length;

  if (remainingWinningTicketCount === 1) {
    return totalOutcomePool - datum.outcomeClaimedLovelace;
  }

  return (totalOutcomePool * ticket.depositLovelace) / winningDepositTotal;
}

function getPrizeWinnerTicketIndex(datum) {
  if (!datum.randomnessHex) {
    throw new Error('Market has no randomness seed.');
  }

  if (datum.tickets.length === 0) {
    throw new Error('Market has no prize tickets.');
  }

  const seed = concatBytes(hexToBytes(datum.marketIdHex), hexToBytes(datum.randomnessHex));
  const digest = blake2b(seed, { dkLen: 32 });
  const winner = bytesToBigInt(digest) % BigInt(datum.tickets.length);

  return Number(winner);
}

function getRemainingClaimableLovelace(datum) {
  const outcomeRemaining = getTotalOutcomePool(datum) - datum.outcomeClaimedLovelace;
  const prizeRemaining = datum.prizeClaimed === 0n ? datum.prizePoolLovelace : 0n;

  return outcomeRemaining + prizeRemaining;
}

function getTotalOutcomePool(datum) {
  return datum.optionPoolsLovelace.reduce((sum, pool) => sum + pool, 0n);
}

function concatBytes(left, right) {
  const result = new Uint8Array(left.length + right.length);
  result.set(left);
  result.set(right, left.length);
  return result;
}

function hexToBytes(hex) {
  const normalized = normalizeHex(hex);
  const bytes = normalized.match(/.{1,2}/g)?.map((byte) => Number.parseInt(byte, 16)) ?? [];
  return new Uint8Array(bytes);
}

function bytesToBigInt(bytes) {
  return bytes.reduce((value, byte) => (value << 8n) + BigInt(byte), 0n);
}

async function claimAllWinningOutcomes(context, marketId) {
  for (;;) {
    const { datum } = await findMarketUtxo(context, marketId);

    if (!datum.winningOptionIdHex) {
      throw new Error('Market has no winning outcome.');
    }

    const ticket = datum.tickets.find(
      (candidate) =>
        candidate.optionIdHex === datum.winningOptionIdHex
        && candidate.outcomeClaimed === 0n,
    );

    if (!ticket) {
      return;
    }

    const wallet = context.wallets.find((candidate) => getWalletPaymentKeyHash(candidate) === ticket.ownerPkh);

    if (!wallet) {
      throw new Error(`No dev wallet owns winning ticket for pkh ${ticket.ownerPkh}.`);
    }

    await claimOutcome(context, { marketId, walletLabel: wallet.label });
  }
}

async function claimPrizeWithWinner(context, marketId) {
  const { datum } = await findMarketUtxo(context, marketId);
  const ticketIndex = getPrizeWinnerTicketIndex(datum);
  const ticket = datum.tickets[ticketIndex];

  if (!ticket) {
    throw new Error('Prize winner ticket is missing.');
  }

  const wallet = context.wallets.find((candidate) => getWalletPaymentKeyHash(candidate) === ticket.ownerPkh);

  if (!wallet) {
    throw new Error(`No dev wallet owns prize ticket ${ticketIndex}.`);
  }

  console.log(`prize winner: ${wallet.label} ticket ${ticketIndex}`);
  await claimPrize(context, { marketId, walletLabel: wallet.label });
}

async function refundAllCancelledTickets(context, marketId) {
  for (;;) {
    const { datum } = await findMarketUtxo(context, marketId);

    if (datum.status !== 'Cancelled') {
      throw new Error(`Market must be Cancelled to refund tickets. Current status: ${datum.status}`);
    }

    const ticket = datum.tickets.find((candidate) => candidate.outcomeClaimed === 0n);

    if (!ticket) {
      return;
    }

    const wallet = context.wallets.find((candidate) => getWalletPaymentKeyHash(candidate) === ticket.ownerPkh);

    if (!wallet) {
      throw new Error(`No dev wallet owns refundable ticket for pkh ${ticket.ownerPkh}.`);
    }

    await refundTicket(context, { marketId, walletLabel: wallet.label });
  }
}

async function createContext() {
  const walletFile = await loadWalletFile();
  const blueprint = await loadBlueprint();
  const validator = getMarketValidator(blueprint);
  const provider = getOption('--provider', 'proxy') === 'koios'
    ? new KoiosCompatProvider(getOption('--koios-url', KOIOS_PREVIEW_URL), getOption('--koios-token', undefined))
    : new ProviderProxy(getOption('--endpoint', DEFAULT_ENDPOINT));

  return {
    provider,
    scriptAddress: validatorToAddress(NETWORK, validator),
    validator,
    wallets: walletFile.wallets ?? [],
  };
}

async function main() {
  const context = await createContext();
  const marketId = getOption('--market-id', '');

  if (command === 'summary') {
    console.log(`script: ${context.scriptAddress}`);
    for (const wallet of context.wallets) {
      console.log(`${wallet.label}: ${wallet.address}`);
    }
    return;
  }

  if (command === 'fund') {
    await fundDevWallets(context);
    return;
  }

  if (!marketId) {
    throw new Error('--market-id is required.');
  }

  if (command === 'create-market') {
    const explicitCloseAt = getOption('--close-at-ms', null);
    const closeAtSlot = explicitCloseAt === null
      ? BigInt(Date.now() + Number(getOption('--close-delay-ms', '60000')))
      : BigInt(explicitCloseAt);
    const explicitChallengeEndsAt = getOption('--challenge-ends-at-ms', null);
    const challengeEndsAtSlot = explicitChallengeEndsAt === null
      ? closeAtSlot + BigInt(Number(getOption('--challenge-window-ms', '60000')))
      : BigInt(explicitChallengeEndsAt);

    await createMarket(context, {
      challengeEndsAtSlot,
      closeAtSlot,
      marketId,
      options: getOption('--options', 'approved,rejected,needs-revision').split(','),
      prizeAda: getOption('--prize-ada', '25'),
      randomnessHex: getOption('--randomness', 'c0ffee'),
      walletLabel: getOption('--wallet', 'dev1'),
    });
    return;
  }

    if (command === 'multi-deposit') {
      await fundDevWallets(context);

    const plan = [
      { amountAda: 2, optionId: 'approved', walletLabel: 'dev2' },
      { amountAda: 3, optionId: 'rejected', walletLabel: 'dev3' },
      { amountAda: 4, optionId: 'needs-revision', walletLabel: 'dev4' },
      { amountAda: 5, optionId: 'approved', walletLabel: 'dev5' },
    ];

    for (const item of plan) {
      await deposit(context, { ...item, marketId });
    }

    const nextMarket = await findMarketUtxo(context, marketId);
    printMarketSummary('final market', nextMarket.datum, nextMarket.utxo);
    return;
  }

  if (command === 'market') {
    const currentMarket = await findMarketUtxo(context, marketId);
    printMarketSummary('current market', currentMarket.datum, currentMarket.utxo);
    return;
  }

  if (command === 'resolve') {
    await resolveMarket(context, {
      marketId,
      randomnessHex: getOption('--randomness', 'c0ffee'),
      walletLabel: getOption('--wallet', 'dev1'),
      winningOptionId: getOption('--winning-option', 'approved'),
    });
    return;
  }

  if (command === 'finalize') {
    await finalizeMarket(context, {
      marketId,
      walletLabel: getOption('--wallet', 'dev1'),
    });
    return;
  }

  if (command === 'cancel') {
    await cancelMarket(context, {
      marketId,
      walletLabel: getOption('--wallet', 'dev1'),
    });
    return;
  }

  if (command === 'claim-outcome') {
    await claimOutcome(context, {
      marketId,
      walletLabel: getOption('--wallet', 'dev2'),
    });
    return;
  }

  if (command === 'refund-ticket') {
    await refundTicket(context, {
      marketId,
      walletLabel: getOption('--wallet', 'dev2'),
    });
    return;
  }

  if (command === 'refund-treasury') {
    await refundTreasury(context, {
      marketId,
      walletLabel: getOption('--wallet', 'dev1'),
    });
    return;
  }

    if (command === 'claim-prize') {
      if (args.includes('--wallet')) {
        await claimPrize(context, {
          marketId,
          walletLabel: getOption('--wallet', 'dev5'),
        });
      } else {
        await claimPrizeWithWinner(context, marketId);
      }
      return;
    }

    if (command === 'deposit') {
      await deposit(context, {
        amountAda: getOption('--amount-ada', '1'),
        marketId,
        optionId: getOption('--option', 'approved'),
        walletLabel: getOption('--wallet', 'dev2'),
      });
      return;
    }

    if (command === 'claim-all-outcomes') {
      await claimAllWinningOutcomes(context, marketId);
      return;
    }

    if (command === 'refund-all-cancelled') {
      await refundAllCancelledTickets(context, marketId);
      await refundTreasury(context, {
        marketId,
        walletLabel: getOption('--treasury-wallet', 'dev1'),
      });
      return;
    }

  if (command === 'resolve-finalize-claims') {
    await resolveMarket(context, {
      marketId,
      randomnessHex: getOption('--randomness', 'c0ffee'),
      walletLabel: getOption('--oracle-wallet', 'dev1'),
      winningOptionId: getOption('--winning-option', 'approved'),
    });
    await finalizeMarket(context, {
      marketId,
      walletLabel: getOption('--oracle-wallet', 'dev1'),
    });
      await claimAllWinningOutcomes(context, marketId);
      await claimPrizeWithWinner(context, marketId);

      try {
        const nextMarket = await findMarketUtxo(context, marketId);
        printMarketSummary('final claimed market', nextMarket.datum, nextMarket.utxo);
      } catch (error) {
        console.log(`final claimed market: no script UTxO remains for ${marketId}`);
      }
      return;
    }

  throw new Error(`Unknown command: ${command}`);
}

try {
  await main();
} catch (error) {
  if (error instanceof Error) {
    console.error(error.message);

    if (error.cause) {
      console.error(error.cause);
    }

    if (error.stack) {
      console.error(error.stack.split('\n').slice(1, 4).join('\n'));
    }
  } else {
    console.error(error);
  }

  process.exitCode = 1;
}
