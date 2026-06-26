import type {
  Address,
  Credential,
  Datum,
  DatumHash,
  Delegation,
  EvalRedeemer,
  OutRef,
  ProtocolParameters,
  Provider,
  RewardAddress,
  Transaction,
  TxHash,
  Unit,
  UTxO,
} from '@lucid-evolution/lucid';
import { parseWithBigInt, stringifyWithBigInt } from '@/shared/utils/json';

interface ProviderResponse<T> {
  error?: string;
  result?: T;
}

export class RemoteCardanoProvider implements Provider {
  constructor(private readonly endpoint = '/api/cardano/provider') {}

  getProtocolParameters(): Promise<ProtocolParameters> {
    return this.request('getProtocolParameters');
  }

  getUtxos(addressOrCredential: Address | Credential): Promise<UTxO[]> {
    return this.request('getUtxos', [addressOrCredential]);
  }

  getUtxosWithUnit(addressOrCredential: Address | Credential, unit: Unit): Promise<UTxO[]> {
    return this.request('getUtxosWithUnit', [addressOrCredential, unit]);
  }

  getUtxoByUnit(unit: Unit): Promise<UTxO> {
    return this.request('getUtxoByUnit', [unit]);
  }

  getUtxosByOutRef(outRefs: OutRef[]): Promise<UTxO[]> {
    return this.request('getUtxosByOutRef', [outRefs]);
  }

  getDelegation(rewardAddress: RewardAddress): Promise<Delegation> {
    return this.request('getDelegation', [rewardAddress]);
  }

  getDatum(datumHash: DatumHash): Promise<Datum> {
    return this.request('getDatum', [datumHash]);
  }

  awaitTx(txHash: TxHash, checkInterval?: number): Promise<boolean> {
    return this.request('awaitTx', [txHash, checkInterval]);
  }

  submitTx(tx: Transaction): Promise<TxHash> {
    return this.request('submitTx', [tx]);
  }

  evaluateTx(tx: Transaction, additionalUTxOs?: UTxO[]): Promise<EvalRedeemer[]> {
    return this.request('evaluateTx', [tx, additionalUTxOs]);
  }

  private async request<T>(method: string, args: unknown[] = []): Promise<T> {
    const response = await fetch(this.endpoint, {
      body: stringifyWithBigInt({ method, args }),
      headers: { 'Content-Type': 'application/json' },
      method: 'POST',
    });
    const payload = parseWithBigInt(await response.text()) as ProviderResponse<T>;

    if (!response.ok || payload.error) {
      throw new Error(payload.error ?? `Cardano provider request failed: ${method}`);
    }

    return payload.result as T;
  }
}
