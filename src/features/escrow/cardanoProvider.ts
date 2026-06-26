import {
  Blockfrost,
  Koios,
  type Address,
  type Credential,
  type Datum,
  type DatumHash,
  type Delegation,
  type EvalRedeemer,
  type OutRef,
  type ProtocolParameters,
  type Provider,
  type RewardAddress,
  type Transaction,
  type TxHash,
  type Unit,
  type UTxO,
} from '@lucid-evolution/lucid';
import {
  getBlockfrostProjectId,
  getCardanoNetworkConfig,
  getCardanoProviderKind,
  getKoiosToken,
} from '@/shared/config/cardano';

export function createCardanoProvider(): Provider {
  const { blockfrostUrl, koiosUrl } = getCardanoNetworkConfig();
  const providerKind = getCardanoProviderKind();

  if (providerKind === 'koios') {
    return new KoiosCompatProvider(koiosUrl, getKoiosToken());
  }

  const projectId = getBlockfrostProjectId();

  if (!projectId) {
    throw new Error('NEXT_PUBLIC_BLOCKFROST_PROJECT_ID is required when NEXT_PUBLIC_CARDANO_PROVIDER=blockfrost.');
  }

  return new Blockfrost(blockfrostUrl, projectId);
}

interface KoiosEpochParams {
  collateral_percent: number | string;
  coins_per_utxo_size: number | string;
  cost_models: {
    PlutusV1: number[];
    PlutusV2: number[];
    PlutusV3: number[];
  };
  drep_deposit: number | string;
  gov_action_deposit: number | string;
  key_deposit: number | string;
  max_collateral_inputs: number | string;
  max_tx_ex_mem: number | string;
  max_tx_ex_steps: number | string;
  max_tx_size: number | string;
  max_val_size: number | string;
  min_fee_a: number | string;
  min_fee_b: number | string;
  min_fee_ref_script_cost_per_byte: number | string;
  pool_deposit: number | string;
  price_mem: number | string;
  price_step: number | string;
}

interface KoiosTip {
  epoch_no: number;
}

interface KoiosAccountInfo {
  delegated_pool: string | null;
  rewards_available: number | string;
}

class KoiosCompatProvider implements Provider {
  private readonly inner: Provider;

  constructor(
    private readonly baseUrl: string,
    private readonly token?: string,
  ) {
    this.inner = new Koios(baseUrl, token);
  }

  async getProtocolParameters(): Promise<ProtocolParameters> {
    const [params] = await this.fetchEpochParams();

    if (!params) {
      throw new Error('Koios did not return epoch parameters.');
    }

    return {
      minFeeA: toNumber(params.min_fee_a),
      minFeeB: toNumber(params.min_fee_b),
      maxTxSize: toNumber(params.max_tx_size),
      maxValSize: toNumber(params.max_val_size),
      keyDeposit: toBigInt(params.key_deposit),
      poolDeposit: toBigInt(params.pool_deposit),
      drepDeposit: toBigInt(params.drep_deposit),
      govActionDeposit: toBigInt(params.gov_action_deposit),
      priceMem: toNumber(params.price_mem),
      priceStep: toNumber(params.price_step),
      maxTxExMem: toBigInt(params.max_tx_ex_mem),
      maxTxExSteps: toBigInt(params.max_tx_ex_steps),
      coinsPerUtxoByte: toBigInt(params.coins_per_utxo_size),
      collateralPercentage: toNumber(params.collateral_percent),
      maxCollateralInputs: toNumber(params.max_collateral_inputs),
      minFeeRefScriptCostPerByte: toNumber(params.min_fee_ref_script_cost_per_byte),
      costModels: {
        PlutusV1: [...params.cost_models.PlutusV1],
        PlutusV2: [...params.cost_models.PlutusV2],
        PlutusV3: [...params.cost_models.PlutusV3],
      },
    };
  }

  getUtxos(addressOrCredential: Address | Credential): Promise<UTxO[]> {
    return this.inner.getUtxos(addressOrCredential);
  }

  getUtxosWithUnit(addressOrCredential: Address | Credential, unit: Unit): Promise<UTxO[]> {
    return this.inner.getUtxosWithUnit(addressOrCredential, unit);
  }

  getUtxoByUnit(unit: Unit): Promise<UTxO> {
    return this.inner.getUtxoByUnit(unit);
  }

  getUtxosByOutRef(outRefs: OutRef[]): Promise<UTxO[]> {
    return this.inner.getUtxosByOutRef(outRefs);
  }

  async getDelegation(rewardAddress: RewardAddress): Promise<Delegation> {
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

    const [account] = (await response.json()) as KoiosAccountInfo[];

    if (!account) {
      return { poolId: null, rewards: 0n };
    }

    return {
      poolId: account.delegated_pool,
      rewards: toBigInt(account.rewards_available),
    };
  }

  getDatum(datumHash: DatumHash): Promise<Datum> {
    return this.inner.getDatum(datumHash);
  }

  awaitTx(txHash: TxHash, checkInterval?: number): Promise<boolean> {
    return this.inner.awaitTx(txHash, checkInterval);
  }

  submitTx(tx: Transaction): Promise<TxHash> {
    return this.inner.submitTx(tx);
  }

  evaluateTx(tx: Transaction, additionalUTxOs?: UTxO[]): Promise<EvalRedeemer[]> {
    return this.inner.evaluateTx(tx, additionalUTxOs);
  }

  private async fetchEpochParams(): Promise<KoiosEpochParams[]> {
    const epochNo = await this.fetchCurrentEpochNo();
    const response = await fetch(`${this.baseUrl}/epoch_params?epoch_no=eq.${epochNo}&limit=1`, {
      headers: this.token ? { Authorization: `Bearer ${this.token}` } : undefined,
    });

    if (!response.ok) {
      throw new Error(`Koios epoch params request failed: ${response.status}`);
    }

    return (await response.json()) as KoiosEpochParams[];
  }

  private async fetchCurrentEpochNo(): Promise<number> {
    const response = await fetch(`${this.baseUrl}/tip`, {
      headers: this.token ? { Authorization: `Bearer ${this.token}` } : undefined,
    });

    if (!response.ok) {
      throw new Error(`Koios tip request failed: ${response.status}`);
    }

    const [tip] = (await response.json()) as KoiosTip[];

    if (!tip) {
      throw new Error('Koios did not return a chain tip.');
    }

    return tip.epoch_no;
  }
}

function toBigInt(value: number | string): bigint {
  return BigInt(value);
}

function toNumber(value: number | string): number {
  return Number(value);
}
