use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use cardano/script_context.{ScriptContext}
use cardano/transaction.{OutputReference, Transaction}

pub type Outcome {
  Yes
  No
}

pub type MarketStatus {
  Open
  Resolved
  Finalized
  Cancelled
}

pub type MarketDatum {
  market_id: ByteArray,
  creator: VerificationKeyHash,
  oracle: VerificationKeyHash,
  treasury: VerificationKeyHash,
  yes_pool_lovelace: Int,
  no_pool_lovelace: Int,
  prize_pool_lovelace: Int,
  ticket_count: Int,
  close_at_slot: Int,
  challenge_ends_at_slot: Int,
  status: MarketStatus,
  winning_outcome: Option<Outcome>,
  randomness: Option<ByteArray>,
}

pub type Action {
  Deposit
  Resolve
  Finalize
  ClaimOutcome
  ClaimPrize
  RefundTreasury
}

validator outcome_draw {
  spend(
    datum: Option<MarketDatum>,
    redeemer: Action,
    _own_ref: OutputReference,
    self: Transaction,
  ) {
    expect Some(market) = datum

    let signed_by_creator = list.has(self.extra_signatories, market.creator)
    let signed_by_oracle = list.has(self.extra_signatories, market.oracle)
    let signed_by_treasury = list.has(self.extra_signatories, market.treasury)

    when redeemer is {
      Deposit -> market.status == Open
      Resolve -> market.status == Open && signed_by_oracle
      Finalize -> market.status == Resolved && signed_by_oracle
      ClaimOutcome -> market.status == Finalized
      ClaimPrize -> market.status == Finalized
      RefundTreasury -> market.status == Cancelled && (signed_by_creator || signed_by_treasury)
    }
  }

  else(_ctx: ScriptContext) {
    False
  }
}
