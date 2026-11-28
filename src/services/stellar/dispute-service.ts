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
  randomId,
  recordTransaction,
  round,
} from "../mock/ledger";
import { applyBalanceChange } from "./balances";
import { TW_PROTOCOL_FEE } from "./escrow-service";
import { runOnChain } from "./on-chain";
import { getStellarRuntime, type StellarRuntime } from "./runtime";
import { contractExplorerUrl, txExplorerUrl } from "./stellar-utils";

/**
 * Fracción que el contrato descuenta de cada distribución: la comisión de la
 * plataforma (en proporción al monto) más el 0,3% de Trustless Work.
 */
export function netFeeRate(platformFee: number, amount: number): number {
  return (amount > 0 ? platformFee / amount : 0) + TW_PROTOCOL_FEE;
}

/** Link de la operación: la transacción si hay hash, si no el contrato del escrow. */
function explorerLink(rt: StellarRuntime, txHash: string, contractId: string): string {
  return txHash
    ? txExplorerUrl(rt.config.explorerBase, txHash)
    : contractExplorerUrl(rt.config.explorerBase, contractId);
}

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
    return { txHash, explorerUrl: explorerLink(rt, txHash, current.contractId), data: dispute };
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
    const live = rt.config.mode.trustlessWork === "testnet";
    // El contrato exige que las distribuciones sumen el balance del escrow
    // (DistributionsMustEqualEscrowBalance) y después descuenta de cada parte la
    // comisión de la plataforma y el 0,3% de Trustless Work.
    if (live && Math.abs(total - current.amount) > 1e-6) {
      throw new Error(
        `El reparto tiene que sumar el total del escrow (${current.amount} USDC); las comisiones las descuenta el contrato.`,
      );
    }
    const feeRate = live ? netFeeRate(current.platformFee, current.amount) : 0;
    const passengerNet = round(passengerAmount * (1 - feeRate));
    const driverNet = round(driverAmount * (1 - feeRate));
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

    const platformShare = live
      ? round(total * (current.platformFee / current.amount))
      : round(current.amount - total);
    if (passengerNet > 0) {
      await applyBalanceChange(rt, current.roles.approver, passengerNet);
      recordTransaction({
        address: current.roles.approver,
        type: "resolucion_disputa",
        amount: passengerNet,
        description: "Resolución de disputa",
        txHash,
        bookingId: current.bookingId,
        escrowId: current.id,
      });
    }
    if (driverNet > 0) {
      await applyBalanceChange(rt, current.roles.receiver, driverNet);
      recordTransaction({
        address: current.roles.receiver,
        type: "resolucion_disputa",
        amount: driverNet,
        description: "Resolución de disputa",
        txHash,
        bookingId: current.bookingId,
        escrowId: current.id,
      });
    }
    if (platformShare > 0) await applyBalanceChange(rt, current.roles.platformAddress, platformShare);
    appendEvent(current, "disputa_resuelta", current.roles.disputeResolver, txHash, "resuelto");
    const resolved = saveDispute({
      ...dispute,
      status: "resuelta",
      // Lo que efectivamente recibe cada parte (neto de comisiones en live).
      resolution: {
        passengerAmount: passengerNet,
        driverAmount: driverNet,
        note,
        txHash,
        resolvedAt: new Date().toISOString(),
      },
    });
    return { txHash, explorerUrl: explorerLink(rt, txHash, current.contractId), data: resolved };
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
