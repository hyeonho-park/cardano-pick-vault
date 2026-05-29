import {
  type Network,
  type Script,
  validatorToAddress,
  validatorToScriptHash,
} from '@lucid-evolution/lucid';
import blueprint from '../../../contracts/plutus.json';

const MARKET_VALIDATOR_TITLE = 'outcome_draw.outcome_draw.spend';

interface BlueprintValidator {
  title: string;
  compiledCode: string;
  hash: string;
}

interface ContractBlueprint {
  validators: BlueprintValidator[];
}

export function getMarketValidator(): Script {
  const validator = (blueprint as ContractBlueprint).validators.find(
    (candidate) => candidate.title === MARKET_VALIDATOR_TITLE,
  );

  if (!validator) {
    throw new Error(`Missing Aiken validator: ${MARKET_VALIDATOR_TITLE}`);
  }

  return {
    type: 'PlutusV3',
    script: validator.compiledCode,
  };
}

export function getMarketScriptHash(): string {
  return validatorToScriptHash(getMarketValidator());
}

export function getMarketScriptAddress(network: Network): string {
  return validatorToAddress(network, getMarketValidator());
}
