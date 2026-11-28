/**
 * Implementación Stellar de la EscrowService del scaffold (src/services/interfaces.ts).
 *
 * Mantiene la proyección de dominio (Escrow, eventos, saldos, transacciones) en el
 * store de zustand, igual que el mock, para que las pantallas rendericen idéntico.
 * Además, en modo testnet, corre el flujo real de Trustless Work
 * (preparar XDR -> firmar con la wallet -> enviar) antes de proyectar.
 *
 * - Modo mock   : solo proyección en el store (sin red, sin firma). Fallback por
 *                 defecto cuando falta TRUSTLESS_WORK_API_KEY. Anda con los datos
 *                 sembrados y con escrows creados en la sesión.
 * - Modo testnet: proyección + operación on-chain real (contractId y escrow
 *                 verificables en el explorer). Aplica a escrows creados por este
 *                 flujo; los datos sembrados no existen on-chain.
 */

import type { Escrow, EscrowEventType, TxResult } from "@/domain/types";
import { PLATFORM_ADDRESS } from "@/mocks/fixtures";
import { useDemoStore } from "@/store/demo-store";
import type { CreateEscrowInput, EscrowService } from "../interfaces";
import {
  appendEvent,
  assertStatus,
  getEscrowOrThrow,
  moveFunds,
  randomHash,
  recordTransaction,
  round,
  saveEscrow,
} from "../mock/ledger";
import { runOnChain } from "./on-chain";
import { buildEscrowRoles, toTrustlessWorkRoles } from "./roles";
import { getStellarRuntime, type StellarRuntime } from "./runtime";
import { contractExplorerUrl } from "./stellar-utils";

const TRIP_MILESTONE_DESCRIPTION = "Viaje de CityPooling realizado";
const MILESTONE_INDEX = "0";
const MILESTONE_DONE_STATUS = "Completed";

function round4(n: number): number {
  return Math.round(n * 1e4) / 1e4;
}

function counterpartName(address: string): string {
  const user = useDemoStore.getState().users.find((u) => u.stellarAddress === address);
  return user ? `${user.firstName} ${user.lastName.charAt(0)}.` : "otro usuario";
}

export class StellarEscrowService implements EscrowService {
  constructor(private readonly runtime: () => Promise<StellarRuntime> = getStellarRuntime) {}

  private txResult(txHash: string, escrow: Escrow, explorerBase: string): TxResult<Escrow> {
    return {
      txHash,
      explorerUrl: contractExplorerUrl(explorerBase, escrow.contractId),
      data: escrow,
    };
  }

  async create(input: CreateEscrowInput): Promise<TxResult<Escrow>> {
    const { booking, passengerAddress, driverAddress } = input;
    const rt = await this.runtime();
    const platformAddress = rt.config.platformAddress ?? PLATFORM_ADDRESS;
    const disputeResolver = rt.config.disputeResolverAddress ?? platformAddress;

    const feeAbs = round(booking.serviceFee * (1 - booking.serviceFeeDiscountPct / 100));
    const amount = round(booking.tripCost + feeAbs);
    const roles = buildEscrowRoles({
      passengerAddress,
      driverAddress,
      platformAddress,
      disputeResolverAddress: disputeResolver,
    });

    let contractId = `C${randomHash().toUpperCase().slice(0, 55)}`;
    let txHash = randomHash();

    if (rt.config.mode.trustlessWork === "testnet") {
      const twFeePct = amount > 0 ? round4((feeAbs / amount) * 100) : 0;
      const deployRes = await rt.tw.deploySingleRelease({
        signer: passengerAddress,
        engagementId: booking.id,
        title: `Viaje CityPooling ${booking.id}`,
        description: `Escrow del viaje de CityPooling ${booking.id}. El pasajero le paga al conductor en USDC al completarse el viaje.`,
        roles: toTrustlessWorkRoles(roles),
        amount,
        platformFee: twFeePct,
        trustline: { symbol: rt.config.usdc.code, address: rt.config.usdc.issuer },
        milestones: [{ description: TRIP_MILESTONE_DESCRIPTION }],
      });
      const xdr = deployRes.unsignedTransaction;
      if (!xdr) throw new Error("Trustless Work no devolvió el XDR del deploy.");
      const signed = await rt.wallet.signTransaction(xdr, { address: passengerAddress });
      const submit = await rt.tw.sendTransaction(signed);
      if (submit.status !== "SUCCESS") throw new Error(submit.message || "Falló el deploy del escrow.");
      contractId = submit.contractId ?? deployRes.contractId;
      txHash = randomHash();
    }

    const now = new Date().toISOString();
    const created: Escrow = {
      id: contractId,
      contractId,
      bookingId: booking.id,
      amount,
      platformFee: feeAbs,
      roles,
      status: "creado",
      createdAt: now,
      events: [{ type: "creado", at: now, txHash, actor: platformAddress }],
    };
    saveEscrow(created);
    useDemoStore.setState((s) => ({
      bookings: s.bookings.map((b) => (b.id === booking.id ? { ...b, escrowId: created.id } : b)),
    }));
    return this.txResult(txHash, created, rt.config.explorerBase);
  }

  async fund(escrowId: string): Promise<TxResult<Escrow>> {
    const current = getEscrowOrThrow(escrowId);
    assertStatus(current, ["creado"], "fondear");
    const rt = await this.runtime();
    const txHash = await runOnChain(
      rt,
      () =>
        rt.tw.fundEscrow({
          contractId: current.contractId,
          signer: current.roles.approver,
          amount: current.amount,
        }),
      current.roles.approver,
    );
    moveFunds(current.roles.approver, -current.amount);
    recordTransaction({
      address: current.roles.approver,
      type: "escrow_fondeo",
      amount: -current.amount,
      description: `Reserva con ${counterpartName(current.roles.receiver)}`,
      txHash,
      bookingId: current.bookingId,
      escrowId: current.id,
    });
    const updated = appendEvent(current, "fondeado", current.roles.approver, txHash, "fondeado");
    return this.txResult(txHash, updated, rt.config.explorerBase);
  }

  async markCompleted(escrowId: string): Promise<TxResult<Escrow>> {
    const current = getEscrowOrThrow(escrowId);
    assertStatus(current, ["fondeado"], "marcar como completado");
    const rt = await this.runtime();
    const txHash = await runOnChain(
      rt,
      () =>
        rt.tw.changeMilestoneStatus({
          contractId: current.contractId,
          milestoneIndex: MILESTONE_INDEX,
          newStatus: MILESTONE_DONE_STATUS,
          serviceProvider: current.roles.serviceProvider,
        }),
      current.roles.serviceProvider,
    );
    const updated = appendEvent(current, "completado", current.roles.serviceProvider, txHash, "completado");
    return this.txResult(txHash, updated, rt.config.explorerBase);
  }

  async approve(escrowId: string): Promise<TxResult<Escrow>> {
    const current = getEscrowOrThrow(escrowId);
    assertStatus(current, ["completado"], "aprobar");
    const rt = await this.runtime();
    const txHash = await runOnChain(
      rt,
      () =>
        rt.tw.approveMilestone({
          contractId: current.contractId,
          milestoneIndex: MILESTONE_INDEX,
          approver: current.roles.approver,
        }),
      current.roles.approver,
    );
    const updated = appendEvent(current, "aprobado", current.roles.approver, txHash, "aprobado");
    return this.txResult(txHash, updated, rt.config.explorerBase);
  }

  async release(escrowId: string): Promise<TxResult<Escrow>> {
    const current = getEscrowOrThrow(escrowId);
    assertStatus(current, ["aprobado"], "liberar");
    const rt = await this.runtime();
    const txHash = await runOnChain(
      rt,
      () =>
        rt.tw.releaseFunds({
          contractId: current.contractId,
          releaseSigner: current.roles.releaseSigner,
        }),
      current.roles.releaseSigner,
    );
    const driverAmount = round(current.amount - current.platformFee);
    moveFunds(current.roles.receiver, driverAmount);
    moveFunds(current.roles.platformAddress, current.platformFee);
    recordTransaction({
      address: current.roles.receiver,
      type: "escrow_liberacion",
      amount: driverAmount,
      description: `Viaje con ${counterpartName(current.roles.approver)}`,
      txHash,
      bookingId: current.bookingId,
      escrowId: current.id,
    });
    useDemoStore.setState((s) => ({
      bookings: s.bookings.map((b) => (b.id === current.bookingId ? { ...b, status: "completada" } : b)),
    }));
    const updated = appendEvent(current, "liberado", current.roles.releaseSigner, txHash, "liberado");
    return this.txResult(txHash, updated, rt.config.explorerBase);
  }

  async refund(escrowId: string): Promise<TxResult<Escrow>> {
    const current = getEscrowOrThrow(escrowId);
    assertStatus(current, ["creado", "fondeado"], "reembolsar");
    const rt = await this.runtime();

    // Trustless Work no tiene un refund directo: un escrow fondeado se reembolsa
    // por el camino de disputa (abrir + resolver 100% al pasajero). En testnet lo
    // dejamos explícito; sin fondear no hay nada que mover on-chain.
    if (rt.config.mode.trustlessWork === "testnet" && current.status === "fondeado") {
      throw new Error(
        "En testnet, Trustless Work no tiene reembolso directo de un escrow fondeado. " +
          "Usá el flujo de disputa: abrir la disputa y resolver 100% a favor del pasajero.",
      );
    }

    const txHash = randomHash();
    if (current.status === "fondeado") {
      moveFunds(current.roles.approver, current.amount);
      recordTransaction({
        address: current.roles.approver,
        type: "escrow_reembolso",
        amount: current.amount,
        description: `Devolución de reserva con ${counterpartName(current.roles.receiver)}`,
        txHash,
        bookingId: current.bookingId,
        escrowId: current.id,
      });
    }
    const updated = appendEvent(current, "reembolsado", current.roles.releaseSigner, txHash, "reembolsado");
    return this.txResult(txHash, updated, rt.config.explorerBase);
  }

  async get(escrowId: string): Promise<Escrow> {
    return getEscrowOrThrow(escrowId);
  }

  /** Reexpone appendEvent tipado para el servicio de disputas. */
  static appendEscrowEvent(
    escrow: Escrow,
    type: EscrowEventType,
    actor: string,
    txHash: string,
    status: Escrow["status"],
  ): Escrow {
    return appendEvent(escrow, type, actor, txHash, status);
  }
}
