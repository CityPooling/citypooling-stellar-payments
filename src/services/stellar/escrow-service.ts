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
import { findUserByAddress, useDemoStore } from "@/store/demo-store";
import type { CreateEscrowInput, EscrowService } from "../interfaces";
import {
  appendEvent,
  assertStatus,
  getEscrowOrThrow,
  randomHash,
  recordTransaction,
  round,
  saveEscrow,
} from "../mock/ledger";
import { applyBalanceChange } from "./balances";
import { runOnChain, signAndSend } from "./on-chain";
import { buildEscrowRoles, toTrustlessWorkRoles } from "./roles";
import { getStellarRuntime, type StellarRuntime } from "./runtime";
import { contractExplorerUrl, fetchUsdcAccountState } from "./stellar-utils";

const TRIP_MILESTONE_DESCRIPTION = "Viaje de CityPooling realizado";
const MILESTONE_INDEX = "0";
const MILESTONE_DONE_STATUS = "Completed";
/** Comisión de protocolo de Trustless Work (0,3%), descontada por el contrato al liberar o resolver. */
export const TW_PROTOCOL_FEE = 0.003;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Antes de desplegar: todas las partes tienen que existir en la red y tener la
 * trustline de USDC (lo exige Trustless Work), y el pasajero tiene que tener saldo
 * para fondear. Sin esto el deploy o el fondeo fallan con errores crípticos.
 */
async function assertUsdcReady(
  rt: StellarRuntime,
  parties: { address: string; who: string; minBalance?: number }[],
): Promise<void> {
  const usdc = rt.config.usdc.code;
  for (const p of parties) {
    const state = await fetchUsdcAccountState(p.address, rt.config.network, rt.config.usdc);
    if (state.kind === "no-account") {
      throw new Error(`${p.who} no existe en Stellar ${rt.config.network}: hay que fondearla con XLM (Friendbot en testnet).`);
    }
    if (state.kind === "no-trustline") {
      throw new Error(`${p.who} no tiene la trustline de ${usdc}: agregala en la wallet para poder operar.`);
    }
    if (p.minBalance !== undefined && state.balance + 1e-9 < p.minBalance) {
      throw new Error(
        `${p.who} tiene ${state.balance} ${usdc} y la reserva necesita ${p.minBalance} ${usdc}. Cargá saldo primero.`,
      );
    }
  }
}

function counterpartName(address: string): string {
  const user = findUserByAddress(useDemoStore.getState(), address);
  return user ? `${user.firstName} ${user.lastName.charAt(0)}.` : "otro usuario";
}

/**
 * En testnet cada parte del escrow tiene que ser una cuenta real: la de una wallet
 * conectada. Las direcciones de los fixtures son inventadas (Trustless Work las
 * rechaza y nadie puede firmar por ellas), así que cortamos antes con un mensaje
 * que dice qué hacer.
 */
export function assertRealParties(passengerAddress: string, driverAddress: string): void {
  const connected = new Set(
    Object.values(useDemoStore.getState().walletByUser)
      .filter((c): c is NonNullable<typeof c> => !!c)
      .map((c) => c.address),
  );
  if (!connected.has(passengerAddress)) {
    throw new Error("Conectá tu wallet antes de reservar: el escrow se firma con tu cuenta Stellar.");
  }
  if (!connected.has(driverAddress)) {
    throw new Error(
      "El conductor todavía no conectó su wallet. En los controles de demo elegí «Conductor», " +
        "conectá su wallet en Saldo y volvé a intentar.",
    );
  }
  if (passengerAddress === driverAddress) {
    throw new Error(
      "El pasajero y el conductor tienen conectada la misma cuenta. Usá dos cuentas distintas " +
        "en tu wallet: si no, el que cobra es el mismo que aprueba el viaje.",
    );
  }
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
    // Comisión que proyectamos: en live, la que cobra de verdad el contrato (con el
    // porcentaje redondeado que se le manda), para que saldos y repartos coincidan.
    let platformFee = feeAbs;

    if (rt.config.mode.trustlessWork === "testnet") {
      if (!rt.config.platformAddress) {
        throw new Error(
          "Falta PLATFORM_ADDRESS en el servidor: sin la cuenta de CityPooling no se puede crear el escrow.",
        );
      }
      assertRealParties(passengerAddress, driverAddress);
      await assertUsdcReady(rt, [
        { address: passengerAddress, who: "Tu cuenta", minBalance: amount },
        { address: driverAddress, who: "La cuenta del conductor" },
        { address: platformAddress, who: "La cuenta de CityPooling (PLATFORM_ADDRESS)" },
      ]);
      // Trustless Work guarda la comisión en puntos básicos: va con 2 decimales.
      const twFeePct = amount > 0 ? round2((feeAbs / amount) * 100) : 0;
      platformFee = round((amount * twFeePct) / 100);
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
      const sent = await signAndSend(rt, deployRes.unsignedTransaction, passengerAddress);
      const deployedId = sent.contractId ?? deployRes.contractId;
      if (!deployedId) {
        throw new Error(
          `El escrow se desplegó (tx ${sent.txHash}) pero Trustless Work no devolvió el contractId.`,
        );
      }
      contractId = deployedId;
      txHash = sent.txHash;
    }

    const now = new Date().toISOString();
    const created: Escrow = {
      id: contractId,
      contractId,
      bookingId: booking.id,
      amount,
      platformFee,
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
    await applyBalanceChange(rt, current.roles.approver, -current.amount);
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
          // Obligatorio según el Swagger de Trustless Work (el SDK lo tipa opcional).
          newEvidence: `Viaje ${current.bookingId} realizado (marcado por el conductor).`,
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
    // El contrato le paga al receptor amount − comisión de plataforma − 0,3% de
    // Trustless Work (este último solo existe on-chain).
    const protocolFee = rt.config.mode.trustlessWork === "testnet" ? round(current.amount * TW_PROTOCOL_FEE) : 0;
    const driverAmount = round(current.amount - current.platformFee - protocolFee);
    await applyBalanceChange(rt, current.roles.receiver, driverAmount);
    await applyBalanceChange(rt, current.roles.platformAddress, current.platformFee);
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
      await applyBalanceChange(rt, current.roles.approver, current.amount);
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
