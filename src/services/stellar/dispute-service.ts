/**
 * Implementación Stellar de la DisputeService del scaffold.
 *
 * Igual que el escrow: proyecta la disputa en el store (para que la pantalla de
 * admin y el seguimiento rendericen idéntico) y, en testnet, corre las
 * operaciones reales de Trustless Work (dispute-escrow / resolve-dispute).
 */

import type { Dispute, TxResult } from "@/domain/types";
import { useDemoStore } from "@/store/demo-store";
import type {
  DisputeService,
  OpenDisputeInput,
  ResolveDisputeInput,
} from "../interfaces";
import {
  appendEvent,
  assertStatus,
  getEscrowOrThrow,
  moveFunds,
  randomId,
  recordTransaction,
  round,
} from "../mock/ledger";
import { runOnChain } from "./on-chain";
import { getStellarRuntime, type StellarRuntime } from "./runtime";
import { txExplorerUrl } from "./stellar-utils";

function getDisputeOrThrow(disputeId: string): Dispute {
  const dispute = useDemoStore.getState().disputes[disputeId];
  if (!dispute) throw new Error(`Disputa ${disputeId} inexistente`);
  return dispute;
}

function saveDispute(dispute: Dispute): Dispute {
  useDemoStore.setState((s) => ({ disputes: { ...s.disputes, [dispute.id]: dispute } }));
  return dispute;
}

export class StellarDisputeService implements DisputeService {
  constructor(private readonly runtime: () => Promise<StellarRuntime> = getStellarRuntime) {}

  async open(input: OpenDisputeInput): Promise<TxResult<Dispute>> {
    const { escrowId, openedBy, reason, description, evidenceUrls } = input;
    const current = getEscrowOrThrow(escrowId);
    assertStatus(current, ["fondeado", "completado", "aprobado"], "abrir una disputa");
    const rt = await this.runtime();
    const txHash = await runOnChain(
      rt,
      () => rt.tw.startDispute({ contractId: current.contractId, signer: openedBy }),
      openedBy,
    );
    appendEvent(current, "disputa_abierta", openedBy, txHash, "en_disputa");
    const dispute = saveDispute({
      id: randomId("d"),
      escrowId,
      bookingId: current.bookingId,
      openedBy,
      reason,
      description,
      evidenceUrls,
      status: "abierta",
      createdAt: new Date().toISOString(),
    });
    return { txHash, explorerUrl: txExplorerUrl(rt.config.explorerBase, txHash), data: dispute };
  }

  async resolve(input: ResolveDisputeInput): Promise<TxResult<Dispute>> {
    const { disputeId, passengerAmount, driverAmount, note } = input;
    const dispute = getDisputeOrThrow(disputeId);
    if (dispute.status === "resuelta") throw new Error("La disputa ya está resuelta");
    const current = getEscrowOrThrow(dispute.escrowId);
    assertStatus(current, ["en_disputa"], "resolver");
    const total = round(passengerAmount + driverAmount);
    if (total > current.amount + 1e-9) {
      throw new Error("El reparto supera el monto del escrow");
    }
    const rt = await this.runtime();
    const distributions = [
      { address: current.roles.approver, amount: passengerAmount },
      { address: current.roles.receiver, amount: driverAmount },
    ].filter((d) => d.amount > 0);
    const txHash = await runOnChain(
      rt,
      () =>
        rt.tw.resolveDispute({
          contractId: current.contractId,
          disputeResolver: current.roles.disputeResolver,
          distributions,
        }),
      current.roles.disputeResolver,
    );

    const platformShare = round(current.amount - total);
    if (passengerAmount > 0) {
      moveFunds(current.roles.approver, passengerAmount);
      recordTransaction({
        address: current.roles.approver,
        type: "resolucion_disputa",
        amount: passengerAmount,
        description: "Resolución de disputa",
        txHash,
        bookingId: current.bookingId,
        escrowId: current.id,
      });
    }
    if (driverAmount > 0) {
      moveFunds(current.roles.receiver, driverAmount);
      recordTransaction({
        address: current.roles.receiver,
        type: "resolucion_disputa",
        amount: driverAmount,
        description: "Resolución de disputa",
        txHash,
        bookingId: current.bookingId,
        escrowId: current.id,
      });
    }
    if (platformShare > 0) moveFunds(current.roles.platformAddress, platformShare);
    appendEvent(current, "disputa_resuelta", current.roles.disputeResolver, txHash, "resuelto");
    const resolved = saveDispute({
      ...dispute,
      status: "resuelta",
      resolution: { passengerAmount, driverAmount, note, txHash, resolvedAt: new Date().toISOString() },
    });
    return { txHash, explorerUrl: txExplorerUrl(rt.config.explorerBase, txHash), data: resolved };
  }

  async get(disputeId: string): Promise<Dispute> {
    return getDisputeOrThrow(disputeId);
  }

  async list(): Promise<Dispute[]> {
    return Object.values(useDemoStore.getState().disputes).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt),
    );
  }
}
