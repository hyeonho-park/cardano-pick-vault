use aiken/collection/list
use aiken/crypto.{VerificationKeyHash}
use aiken/crypto
use aiken/interval
use aiken/primitive/bytearray
use cardano/address.{VerificationKey}
use cardano/assets
use cardano/script_context.{ScriptContext}
use cardano/transaction.{InlineDatum, OutputReference, Transaction, resolve_input}

pub type MarketStatus {
  Open
  Resolved
  Finalized
  Cancelled
}

pub type Ticket {
  owner: VerificationKeyHash,
  option_id: ByteArray,
  deposit_lovelace: Int,
  outcome_claimed: Int,
  prize_claimed: Int,
}

pub type MarketDatum {
  market_id: ByteArray,
  creator: VerificationKeyHash,
  oracle: VerificationKeyHash,
  treasury: VerificationKeyHash,
  outcome_options: List<ByteArray>,
  option_pools_lovelace: List<Int>,
  prize_pool_lovelace: Int,
  ticket_count: Int,
  close_at_slot: Int,
  challenge_ends_at_slot: Int,
  status: MarketStatus,
  winning_option: Option<ByteArray>,
  randomness: Option<ByteArray>,
  randomness_commitment: ByteArray,
  outcome_claimed_lovelace: Int,
  prize_claimed: Int,
  tickets: List<Ticket>,
}

pub type Action {
  Deposit
  Resolve
  Finalize
  ClaimOutcome(Int)
  ClaimPrize(Int)
  Cancel
  RefundTicket(Int)
  RefundTreasury
}

type Continuation {
  datum: MarketDatum,
  lovelace: Int,
}

fn has_valid_shape(market: MarketDatum) -> Bool {
  let option_count = list.length(market.outcome_options)
  let outcome_pool = pool_total(market.option_pools_lovelace)

  and {
    (option_count >= 2)?,
    (list.length(market.option_pools_lovelace) == option_count)?,
    (list.all(market.option_pools_lovelace, fn(pool) { pool >= 0 }))?,
    (market.prize_pool_lovelace >= 0)?,
    (market.ticket_count == list.length(market.tickets))?,
    (market.ticket_count >= 0)?,
    (market.close_at_slot > 0)?,
    (market.challenge_ends_at_slot >= market.close_at_slot)?,
    (bytearray.length(market.randomness_commitment) == 32)?,
    (market.outcome_claimed_lovelace >= 0)?,
    (market.outcome_claimed_lovelace <= outcome_pool)?,
    is_flag(market.prize_claimed)?,
    tickets_are_valid(market)?,
    (tickets_total(market.tickets) == outcome_pool)?,
    status_fields_are_consistent(market)?,
  }
}

fn status_fields_are_consistent(market: MarketDatum) -> Bool {
  when market.status is {
    Open | Cancelled -> market.winning_option == None && market.randomness == None
    Resolved | Finalized ->
      market.ticket_count > 0 && has_winning_option(market) && market.randomness != None
  }
}

fn is_flag(value: Int) -> Bool {
  value == 0 || value == 1
}

fn ticket_is_valid(market: MarketDatum, ticket: Ticket) -> Bool {
  and {
    list.has(market.outcome_options, ticket.option_id)?,
    (ticket.deposit_lovelace > 0)?,
    is_flag(ticket.outcome_claimed)?,
    is_flag(ticket.prize_claimed)?,
  }
}

fn tickets_are_valid(market: MarketDatum) -> Bool {
  list.all(market.tickets, fn(ticket) { ticket_is_valid(market, ticket) })
}

fn has_winning_option(market: MarketDatum) -> Bool {
  when market.winning_option is {
    Some(option_id) -> list.has(market.outcome_options, option_id)
    None -> False
  }
}

fn pool_total(pools: List<Int>) -> Int {
  list.foldl(pools, 0, fn(pool, total) { total + pool })
}

fn tickets_total(tickets: List<Ticket>) -> Int {
  list.foldl(tickets, 0, fn(ticket, total) { total + ticket.deposit_lovelace })
}

fn winning_ticket_total(market: MarketDatum) -> Int {
  expect Some(winning_option) = market.winning_option
  list.foldl(
    market.tickets,
    0,
    fn(ticket, total) {
      if ticket.option_id == winning_option {
        total + ticket.deposit_lovelace
      } else {
        total
      }
    },
  )
}

fn same_market_identity(left: MarketDatum, right: MarketDatum) -> Bool {
  and {
    (left.market_id == right.market_id)?,
    (left.creator == right.creator)?,
    (left.oracle == right.oracle)?,
    (left.treasury == right.treasury)?,
    (left.outcome_options == right.outcome_options)?,
    (left.close_at_slot == right.close_at_slot)?,
    (left.challenge_ends_at_slot == right.challenge_ends_at_slot)?,
    (left.randomness_commitment == right.randomness_commitment)?,
  }
}

fn same_market_funds(left: MarketDatum, right: MarketDatum) -> Bool {
  and {
    (left.option_pools_lovelace == right.option_pools_lovelace)?,
    (left.prize_pool_lovelace == right.prize_pool_lovelace)?,
    (left.ticket_count == right.ticket_count)?,
    (left.tickets == right.tickets)?,
    (left.outcome_claimed_lovelace == right.outcome_claimed_lovelace)?,
    (left.prize_claimed == right.prize_claimed)?,
  }
}

fn same_resolution(left: MarketDatum, right: MarketDatum) -> Bool {
  and {
    (left.winning_option == right.winning_option)?,
    (left.randomness == right.randomness)?,
  }
}

fn randomness_matches_commitment(randomness: ByteArray, commitment: ByteArray) -> Bool {
  crypto.blake2b_256(randomness) == commitment
}

fn tx_is_before_close(self: Transaction, market: MarketDatum) -> Bool {
  self.validity_range |> interval.is_entirely_before(market.close_at_slot)
}

fn tx_starts_at_or_after_close(self: Transaction, market: MarketDatum) -> Bool {
  self.validity_range |> interval.is_entirely_after(market.close_at_slot - 1)
}

fn tx_resolves_inside_challenge(self: Transaction, market: MarketDatum) -> Bool {
  and {
    tx_starts_at_or_after_close(self, market)?,
    (self.validity_range |> interval.is_entirely_before(market.challenge_ends_at_slot))?,
  }
}

fn tx_starts_after_challenge(self: Transaction, market: MarketDatum) -> Bool {
  self.validity_range |> interval.is_entirely_after(market.challenge_ends_at_slot - 1)
}

fn unchanged_ticket_prefix(current: List<Ticket>, next: List<Ticket>) -> Bool {
  when current is {
    [] -> True
    [current_ticket, ..current_rest] ->
      when next is {
        [next_ticket, ..next_rest] ->
          current_ticket == next_ticket && unchanged_ticket_prefix(current_rest, next_rest)
        [] -> False
      }
  }
}

fn outcome_claim_update(
  current: List<Ticket>,
  next: List<Ticket>,
  ticket_index: Int,
) -> Bool {
  when current is {
    [] -> False
    [current_ticket, ..current_rest] ->
      when next is {
        [next_ticket, ..next_rest] ->
          if ticket_index == 0 {
            next_ticket
              == Ticket {
                owner: current_ticket.owner,
                option_id: current_ticket.option_id,
                deposit_lovelace: current_ticket.deposit_lovelace,
                outcome_claimed: 1,
                prize_claimed: current_ticket.prize_claimed,
              }
          } else {
            next_ticket == current_ticket
              && outcome_claim_update(current_rest, next_rest, ticket_index - 1)
          }
        [] -> False
      }
  }
}

fn prize_claim_update(
  current: List<Ticket>,
  next: List<Ticket>,
  ticket_index: Int,
) -> Bool {
  when current is {
    [] -> False
    [current_ticket, ..current_rest] ->
      when next is {
        [next_ticket, ..next_rest] ->
          if ticket_index == 0 {
            next_ticket
              == Ticket {
                owner: current_ticket.owner,
                option_id: current_ticket.option_id,
                deposit_lovelace: current_ticket.deposit_lovelace,
                outcome_claimed: current_ticket.outcome_claimed,
                prize_claimed: 1,
              }
          } else {
            next_ticket == current_ticket
              && prize_claim_update(current_rest, next_rest, ticket_index - 1)
          }
        [] -> False
      }
  }
}

fn set_outcome_claimed(tickets: List<Ticket>, ticket_index: Int) -> List<Ticket> {
  when tickets is {
    [] -> []
    [ticket, ..rest] ->
      if ticket_index == 0 {
        [
          Ticket {
            owner: ticket.owner,
            option_id: ticket.option_id,
            deposit_lovelace: ticket.deposit_lovelace,
            outcome_claimed: 1,
            prize_claimed: ticket.prize_claimed,
          },
          ..rest
        ]
      } else {
        [ticket, ..set_outcome_claimed(rest, ticket_index - 1)]
      }
  }
}

fn set_prize_claimed(tickets: List<Ticket>, ticket_index: Int) -> List<Ticket> {
  when tickets is {
    [] -> []
    [ticket, ..rest] ->
      if ticket_index == 0 {
        [
          Ticket {
            owner: ticket.owner,
            option_id: ticket.option_id,
            deposit_lovelace: ticket.deposit_lovelace,
            outcome_claimed: ticket.outcome_claimed,
            prize_claimed: 1,
          },
          ..rest
        ]
      } else {
        [ticket, ..set_prize_claimed(rest, ticket_index - 1)]
      }
  }
}

fn find_continuation(self: Transaction, own_ref: OutputReference) -> Option<Continuation> {
  let own_output = resolve_input(self.inputs, own_ref)

  self.outputs
    |> list.find_map(
        fn(output) {
          if output.address == own_output.address {
            when output.datum is {
              InlineDatum(data) -> {
                expect next_datum: MarketDatum = data
                Some(Continuation {
                  datum: next_datum,
                  lovelace: assets.lovelace_of(output.value),
                })
              }
              _ -> None
            }
          } else {
            None
          }
        },
      )
}

fn state_transition_is_valid(
  action: Action,
  current: MarketDatum,
  next: MarketDatum,
) -> Bool {
  and {
    same_market_identity(current, next)?,
    has_valid_shape(next)?,
    when action is {
      Deposit -> {
        expect Some(new_ticket) = list.at(next.tickets, current.ticket_count)
        and {
          (current.status == Open)?,
          (next.status == Open)?,
          (next.prize_pool_lovelace == current.prize_pool_lovelace)?,
          (next.ticket_count == current.ticket_count + 1)?,
          (next.outcome_claimed_lovelace == current.outcome_claimed_lovelace)?,
          (next.prize_claimed == current.prize_claimed)?,
          (next.winning_option == None)?,
          (next.randomness == None)?,
          unchanged_ticket_prefix(current.tickets, next.tickets)?,
          (new_ticket.outcome_claimed == 0)?,
          (new_ticket.prize_claimed == 0)?,
          list.has(current.outcome_options, new_ticket.option_id)?,
          (new_ticket.deposit_lovelace == pool_total(next.option_pools_lovelace) - pool_total(current.option_pools_lovelace))?,
          (new_ticket.deposit_lovelace > 0)?,
        }
      }

      Resolve -> {
        expect Some(randomness) = next.randomness
        and {
          (current.status == Open)?,
          (next.status == Resolved)?,
          same_market_funds(current, next)?,
          has_winning_option(next)?,
          randomness_matches_commitment(randomness, current.randomness_commitment)?,
        }
      }

      Finalize ->
        and {
          (current.status == Resolved)?,
          (next.status == Finalized)?,
          same_market_funds(current, next)?,
          same_resolution(current, next)?,
        }

      Cancel ->
        and {
          (current.status == Open || current.status == Resolved)?,
          (next.status == Cancelled)?,
          same_market_funds(current, next)?,
          (next.winning_option == None)?,
          (next.randomness == None)?,
        }

      ClaimOutcome(_) | ClaimPrize(_) | RefundTicket(_) | RefundTreasury -> False
    }?,
  }
}

fn outcome_payout(market: MarketDatum, ticket: Ticket) -> Int {
  let winning_total = winning_ticket_total(market)
  expect True = winning_total > 0

  if unclaimed_winning_ticket_count(market) == 1 {
    pool_total(market.option_pools_lovelace) - market.outcome_claimed_lovelace
  } else {
    pool_total(market.option_pools_lovelace) * ticket.deposit_lovelace / winning_total
  }
}

fn unclaimed_winning_ticket_count(market: MarketDatum) -> Int {
  expect Some(winning_option) = market.winning_option
  list.foldl(
    market.tickets,
    0,
    fn(ticket, count) {
      if ticket.option_id == winning_option && ticket.outcome_claimed == 0 {
        count + 1
      } else {
        count
      }
    },
  )
}

fn prize_winner_index(market: MarketDatum) -> Int {
  expect Some(randomness) = market.randomness
  crypto.blake2b_256(bytearray.concat(market.market_id, randomness))
    |> bytearray.to_int_big_endian
    |> fn(seed) { seed % market.ticket_count }
}

fn remaining_claimable_lovelace(market: MarketDatum) -> Int {
  let outcome_remaining =
    pool_total(market.option_pools_lovelace) - market.outcome_claimed_lovelace
  let prize_remaining =
    if market.prize_claimed == 0 {
      market.prize_pool_lovelace
    } else {
      0
    }

  outcome_remaining + prize_remaining
}

fn all_ticket_refunds_claimed(market: MarketDatum) -> Bool {
  list.all(market.tickets, fn(ticket) { ticket.outcome_claimed == 1 })
}

fn paid_to(self: Transaction, owner: VerificationKeyHash, amount: Int) -> Bool {
  self.outputs
    |> list.any(
        fn(output) {
          when output.address.payment_credential is {
            VerificationKey(pkh) ->
              pkh == owner && assets.lovelace_of(output.value) >= amount
            _ -> False
          }
        },
      )
}

fn claim_continuation_is_valid(
  continuation: Option<Continuation>,
  input_lovelace: Int,
  payout: Int,
  expected_next: MarketDatum,
) -> Bool {
  let remaining = remaining_claimable_lovelace(expected_next)

  if remaining > 0 {
    expect Some(next) = continuation
    next.datum == expected_next && next.lovelace == input_lovelace - payout
  } else {
    continuation == None
  }
}

validator outcome_draw {
  spend(
    datum: Option<MarketDatum>,
    redeemer: Action,
    own_ref: OutputReference,
    self: Transaction,
  ) {
    expect Some(market) = datum
    let own_output = resolve_input(self.inputs, own_ref)
    let own_lovelace = assets.lovelace_of(own_output.value)
    let continuation = find_continuation(self, own_ref)

    let signed_by_creator = list.has(self.extra_signatories, market.creator)
    let signed_by_oracle = list.has(self.extra_signatories, market.oracle)
    let signed_by_treasury = list.has(self.extra_signatories, market.treasury)

    has_valid_shape(market) && when redeemer is {
      Deposit -> {
        expect Some(next) = continuation
        expect Some(new_ticket) = list.at(next.datum.tickets, market.ticket_count)
        state_transition_is_valid(Deposit, market, next.datum)
          && list.has(self.extra_signatories, new_ticket.owner)
          && tx_is_before_close(self, market)
          && next.lovelace == own_lovelace + new_ticket.deposit_lovelace
      }

      Resolve -> {
        expect Some(next) = continuation
        signed_by_oracle
          && state_transition_is_valid(Resolve, market, next.datum)
          && tx_resolves_inside_challenge(self, market)
          && next.lovelace == own_lovelace
      }

      Finalize -> {
        expect Some(next) = continuation
        signed_by_oracle
          && state_transition_is_valid(Finalize, market, next.datum)
          && tx_starts_after_challenge(self, market)
          && next.lovelace == own_lovelace
      }

      Cancel -> {
        expect Some(next) = continuation
        (signed_by_creator || signed_by_treasury)
          && state_transition_is_valid(Cancel, market, next.datum)
          && tx_starts_at_or_after_close(self, market)
          && next.lovelace == own_lovelace
      }

      ClaimOutcome(ticket_index) -> {
        expect Some(ticket) = list.at(market.tickets, ticket_index)
        let payout = outcome_payout(market, ticket)
        let expected_next =
          MarketDatum {
            market_id: market.market_id,
            creator: market.creator,
            oracle: market.oracle,
            treasury: market.treasury,
            outcome_options: market.outcome_options,
            option_pools_lovelace: market.option_pools_lovelace,
            prize_pool_lovelace: market.prize_pool_lovelace,
            ticket_count: market.ticket_count,
            close_at_slot: market.close_at_slot,
            challenge_ends_at_slot: market.challenge_ends_at_slot,
            status: market.status,
            winning_option: market.winning_option,
            randomness: market.randomness,
            randomness_commitment: market.randomness_commitment,
            outcome_claimed_lovelace: market.outcome_claimed_lovelace + payout,
            prize_claimed: market.prize_claimed,
            tickets: set_outcome_claimed(market.tickets, ticket_index),
          }

        and {
          (market.status == Finalized)?,
          (ticket.outcome_claimed == 0)?,
          has_winning_option(market)?,
          (Some(ticket.option_id) == market.winning_option)?,
          list.has(self.extra_signatories, ticket.owner)?,
          paid_to(self, ticket.owner, payout)?,
          outcome_claim_update(market.tickets, expected_next.tickets, ticket_index)?,
          claim_continuation_is_valid(continuation, own_lovelace, payout, expected_next)?,
        }
      }

      ClaimPrize(ticket_index) -> {
        expect Some(ticket) = list.at(market.tickets, ticket_index)
        let payout = market.prize_pool_lovelace
        let expected_next =
          MarketDatum {
            market_id: market.market_id,
            creator: market.creator,
            oracle: market.oracle,
            treasury: market.treasury,
            outcome_options: market.outcome_options,
            option_pools_lovelace: market.option_pools_lovelace,
            prize_pool_lovelace: market.prize_pool_lovelace,
            ticket_count: market.ticket_count,
            close_at_slot: market.close_at_slot,
            challenge_ends_at_slot: market.challenge_ends_at_slot,
            status: market.status,
            winning_option: market.winning_option,
            randomness: market.randomness,
            randomness_commitment: market.randomness_commitment,
            outcome_claimed_lovelace: market.outcome_claimed_lovelace,
            prize_claimed: 1,
            tickets: set_prize_claimed(market.tickets, ticket_index),
          }

        and {
          (market.status == Finalized)?,
          (market.prize_claimed == 0)?,
          (ticket.prize_claimed == 0)?,
          (ticket_index == prize_winner_index(market))?,
          (payout > 0)?,
          list.has(self.extra_signatories, ticket.owner)?,
          paid_to(self, ticket.owner, payout)?,
          prize_claim_update(market.tickets, expected_next.tickets, ticket_index)?,
          claim_continuation_is_valid(continuation, own_lovelace, payout, expected_next)?,
        }
      }

      RefundTicket(ticket_index) -> {
        expect Some(ticket) = list.at(market.tickets, ticket_index)
        let payout = ticket.deposit_lovelace
        let expected_next =
          MarketDatum {
            market_id: market.market_id,
            creator: market.creator,
            oracle: market.oracle,
            treasury: market.treasury,
            outcome_options: market.outcome_options,
            option_pools_lovelace: market.option_pools_lovelace,
            prize_pool_lovelace: market.prize_pool_lovelace,
            ticket_count: market.ticket_count,
            close_at_slot: market.close_at_slot,
            challenge_ends_at_slot: market.challenge_ends_at_slot,
            status: market.status,
            winning_option: market.winning_option,
            randomness: market.randomness,
            randomness_commitment: market.randomness_commitment,
            outcome_claimed_lovelace: market.outcome_claimed_lovelace + payout,
            prize_claimed: market.prize_claimed,
            tickets: set_outcome_claimed(market.tickets, ticket_index),
          }

        and {
          (market.status == Cancelled)?,
          (ticket.outcome_claimed == 0)?,
          list.has(self.extra_signatories, ticket.owner)?,
          paid_to(self, ticket.owner, payout)?,
          outcome_claim_update(market.tickets, expected_next.tickets, ticket_index)?,
          claim_continuation_is_valid(continuation, own_lovelace, payout, expected_next)?,
        }
      }

      RefundTreasury ->
        {
          let payout = market.prize_pool_lovelace
          let expected_next =
            MarketDatum {
              market_id: market.market_id,
              creator: market.creator,
              oracle: market.oracle,
              treasury: market.treasury,
              outcome_options: market.outcome_options,
              option_pools_lovelace: market.option_pools_lovelace,
              prize_pool_lovelace: market.prize_pool_lovelace,
              ticket_count: market.ticket_count,
              close_at_slot: market.close_at_slot,
              challenge_ends_at_slot: market.challenge_ends_at_slot,
              status: market.status,
              winning_option: market.winning_option,
              randomness: market.randomness,
              randomness_commitment: market.randomness_commitment,
              outcome_claimed_lovelace: market.outcome_claimed_lovelace,
              prize_claimed: 1,
              tickets: market.tickets,
            }

          and {
            (market.status == Cancelled)?,
            (signed_by_creator || signed_by_treasury)?,
            (market.prize_claimed == 0)?,
            (payout > 0)?,
            all_ticket_refunds_claimed(market)?,
            paid_to(self, market.treasury, payout)?,
            claim_continuation_is_valid(continuation, own_lovelace, payout, expected_next)?,
          }
        }
    }
  }

  else(_ctx: ScriptContext) {
    False
  }
}
