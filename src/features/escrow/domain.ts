import type { DepositDraft, OutcomeOptionId, ResolutionDraft } from '@/features/markets/types';
import { blake2b } from '@noble/hashes/blake2b';

export const LOVELACE_PER_ADA = 1_000_000n;

export interface MarketDatumDraft {
  marketIdHex: string;
  creatorPkh: string;
  oraclePkh: string;
  treasuryPkh: string;
  closeAtSlot: bigint;
  challengeEndsAtSlot: bigint;
}

export interface TicketDatumDraft {
  marketIdHex: string;
  ownerPkh: string;
  optionId: OutcomeOptionId;
  ticketIndex: bigint;
  depositLovelace: bigint;
}

export interface PreparedDeposit {
  marketId: string;
  optionId: DepositDraft['optionId'];
  ownerAddress: string;
  amountAda: number;
  amountLovelace: bigint;
}

export interface PrizeDrawPreview {
  winningTicketIndex: number;
}

export function adaToLovelace(ada: number): bigint {
  if (!Number.isFinite(ada) || ada <= 0) {
    throw new Error('ADA amount must be a positive finite number.');
  }

  return BigInt(Math.floor(ada * Number(LOVELACE_PER_ADA)));
}

export function buildTicketDraft(input: {
  deposit: DepositDraft;
  ownerPkh: string;
  ticketIndex: bigint;
}): TicketDatumDraft {
  return {
    marketIdHex: utf8ToHex(input.deposit.marketId),
    ownerPkh: input.ownerPkh,
    optionId: input.deposit.optionId,
    ticketIndex: input.ticketIndex,
    depositLovelace: adaToLovelace(input.deposit.amountAda),
  };
}

export function calculateWinningTicketIndex(
  resolution: ResolutionDraft,
  ticketCount: number,
): number {
  if (ticketCount <= 0) {
    throw new Error('Ticket count must be greater than zero.');
  }

  const seed = concatBytes(hexToBytes(utf8ToHex(resolution.marketId)), hexToBytes(resolution.randomnessHex));
  const digest = blake2b(seed, { dkLen: 32 });
  const winner = bytesToBigInt(digest) % BigInt(ticketCount);

  return Number(winner);
}

export function utf8ToHex(value: string): string {
  return Array.from(new TextEncoder().encode(value))
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

export function hexToUtf8(value: string): string {
  const bytes = value.match(/.{1,2}/g)?.map((byte) => Number.parseInt(byte, 16)) ?? [];
  return new TextDecoder().decode(new Uint8Array(bytes));
}

export function hashRandomnessHex(randomnessHex: string): string {
  return bytesToHex(blake2b(hexToBytes(randomnessHex), { dkLen: 32 }));
}

export function normalizeHex(value: string): string {
  const normalized = value.trim().toLowerCase();

  if (!/^[0-9a-f]+$/.test(normalized) || normalized.length % 2 !== 0) {
    throw new Error('Randomness seed must be an even-length hex string.');
  }

  return normalized;
}

export function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');
}

function concatBytes(left: Uint8Array, right: Uint8Array): Uint8Array {
  const result = new Uint8Array(left.length + right.length);
  result.set(left);
  result.set(right, left.length);
  return result;
}

function hexToBytes(hex: string): Uint8Array {
  const normalized = normalizeHex(hex);
  const bytes = normalized.match(/.{1,2}/g)?.map((byte) => Number.parseInt(byte, 16)) ?? [];
  return new Uint8Array(bytes);
}

function bytesToBigInt(bytes: Uint8Array): bigint {
  return bytes.reduce((value, byte) => (value << 8n) + BigInt(byte), 0n);
}
