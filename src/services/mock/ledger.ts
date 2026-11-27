import type { Escrow, EscrowEventType, StellarAddress, Transaction, TxResult } from "@/domain/types";
import { useDemoStore } from "@/store/demo-store";

const EXPLORER = "https://stellar.expert/explorer/testnet/tx";

export function explorerUrl(txHash: string): string {
  return `${EXPLORER}/${txHash}`;
}

export function randomHash(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

export function randomId(prefix: string): string {
  return `${prefix}_${randomHash().slice(0, 10)}`;
}

export function networkDelay(): Promise<void> {
  const ms = 700 + Math.random() * 900;
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function round(amount: number): number {
  return Math.round(amount * 1e7) / 1e7;
}

export function tx<T>(txHash: string, data: T): TxResult<T> {
  return { txHash, explorerUrl: explorerUrl(txHash), data };
}

export function balanceOf(address: StellarAddress): number {
  return useDemoStore.getState().balances[address] ?? 0;
}

export function moveFunds(address: StellarAddress, delta: number): void {
  if (delta < 0 && balanceOf(address) + delta < -1e-9) {
    throw new Error("Saldo insuficiente");
  }
  useDemoStore.setState((s) => ({
    balances: { ...s.balances, [address]: round((s.balances[address] ?? 0) + delta) },
  }));
}

export function recordTransaction(input: Omit<Transaction, "id" | "createdAt">): Transaction {
  const transaction: Transaction = {
    ...input,
    amount: round(input.amount),
    id: randomId("tx"),
    createdAt: new Date().toISOString(),
  };
  useDemoStore.setState((s) => ({ transactions: [transaction, ...s.transactions] }));
  return transaction;
}

export function getEscrowOrThrow(escrowId: string): Escrow {
  const escrow = useDemoStore.getState().escrows[escrowId];
  if (!escrow) throw new Error(`Escrow ${escrowId} inexistente`);
  return escrow;
}

export function saveEscrow(escrow: Escrow): Escrow {
  useDemoStore.setState((s) => ({ escrows: { ...s.escrows, [escrow.id]: escrow } }));
  return escrow;
}

export function appendEvent(
  escrow: Escrow,
  type: EscrowEventType,
  actor: StellarAddress,
  txHash: string,
  status: Escrow["status"],
): Escrow {
  return saveEscrow({
    ...escrow,
    status,
    events: [...escrow.events, { type, actor, txHash, at: new Date().toISOString() }],
  });
}

export function assertStatus(escrow: Escrow, allowed: Escrow["status"][], action: string): void {
  if (!allowed.includes(escrow.status)) {
    throw new Error(`No se puede ${action}: el escrow está "${escrow.status}"`);
  }
}
