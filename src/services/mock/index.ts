import type { Dispute, Escrow } from "@/domain/types";
import { PLATFORM_ADDRESS } from "@/mocks/fixtures";
import { getCurrentUser, useDemoStore } from "@/store/demo-store";
import type {
  DisputeService,
  EscrowService,
  PaymentsService,
  Services,
  WalletService,
} from "../interfaces";
import {
  appendEvent,
  assertStatus,
  balanceOf,
  getEscrowOrThrow,
  moveFunds,
  networkDelay,
  randomHash,
  randomId,
  recordTransaction,
  round,
  saveEscrow,
  tx,
} from "./ledger";

const wallet: WalletService = {
  async connect() {
    await networkDelay();
    const user = getCurrentUser();
    const connection = { address: user.stellarAddress, walletName: "Freighter (simulada)" };
    useDemoStore.setState((s) => ({ walletByUser: { ...s.walletByUser, [user.id]: connection } }));
    return connection;
  },
  async disconnect() {
    const user = getCurrentUser();
    useDemoStore.setState((s) => ({ walletByUser: { ...s.walletByUser, [user.id]: null } }));
  },
  getConnection() {
    const user = getCurrentUser();
    return useDemoStore.getState().walletByUser[user.id] ?? null;
  },
  async getBalance(address) {
    return balanceOf(address);
  },
};

function bookingLabel(escrow: Escrow, counterpartAddress: string): string {
  const user = useDemoStore.getState().users.find((u) => u.stellarAddress === counterpartAddress);
  return user ? `${user.firstName} ${user.lastName.charAt(0)}.` : "otro usuario";
}

const escrow: EscrowService = {
  async create({ booking, passengerAddress, driverAddress }) {
    await networkDelay();
    const txHash = randomHash();
    const created: Escrow = {
      id: randomId("e"),
      contractId: `C${randomHash().toUpperCase().slice(0, 55)}`,
      bookingId: booking.id,
      amount: round(booking.tripCost + booking.serviceFee * (1 - booking.serviceFeeDiscountPct / 100)),
      platformFee: round(booking.serviceFee * (1 - booking.serviceFeeDiscountPct / 100)),
      roles: {
        approver: passengerAddress,
        serviceProvider: driverAddress,
        receiver: driverAddress,
        releaseSigner: PLATFORM_ADDRESS,
        disputeResolver: PLATFORM_ADDRESS,
        platformAddress: PLATFORM_ADDRESS,
      },
      status: "creado",
      createdAt: new Date().toISOString(),
      events: [{ type: "creado", at: new Date().toISOString(), txHash, actor: PLATFORM_ADDRESS }],
    };
    saveEscrow(created);
    useDemoStore.setState((s) => ({
      bookings: s.bookings.map((b) => (b.id === booking.id ? { ...b, escrowId: created.id } : b)),
    }));
    return tx(txHash, created);
  },

  async fund(escrowId) {
    await networkDelay();
    const current = getEscrowOrThrow(escrowId);
    assertStatus(current, ["creado"], "fondear");
    const txHash = randomHash();
    moveFunds(current.roles.approver, -current.amount);
    recordTransaction({
      address: current.roles.approver,
      type: "escrow_fondeo",
      amount: -current.amount,
      description: `Reserva con ${bookingLabel(current, current.roles.receiver)}`,
      txHash,
      bookingId: current.bookingId,
      escrowId,
    });
    return tx(txHash, appendEvent(current, "fondeado", current.roles.approver, txHash, "fondeado"));
  },

  async markCompleted(escrowId) {
    await networkDelay();
    const current = getEscrowOrThrow(escrowId);
    assertStatus(current, ["fondeado"], "marcar como completado");
    const txHash = randomHash();
    return tx(txHash, appendEvent(current, "completado", current.roles.serviceProvider, txHash, "completado"));
  },

  async approve(escrowId) {
    await networkDelay();
    const current = getEscrowOrThrow(escrowId);
    assertStatus(current, ["completado"], "aprobar");
    const txHash = randomHash();
    return tx(txHash, appendEvent(current, "aprobado", current.roles.approver, txHash, "aprobado"));
  },

  async release(escrowId) {
    await networkDelay();
    const current = getEscrowOrThrow(escrowId);
    assertStatus(current, ["aprobado"], "liberar");
    const txHash = randomHash();
    const driverAmount = round(current.amount - current.platformFee);
    moveFunds(current.roles.receiver, driverAmount);
    moveFunds(current.roles.platformAddress, current.platformFee);
    recordTransaction({
      address: current.roles.receiver,
      type: "escrow_liberacion",
      amount: driverAmount,
      description: `Viaje con ${bookingLabel(current, current.roles.approver)}`,
      txHash,
      bookingId: current.bookingId,
      escrowId,
    });
    useDemoStore.setState((s) => ({
      bookings: s.bookings.map((b) => (b.id === current.bookingId ? { ...b, status: "completada" } : b)),
    }));
    return tx(txHash, appendEvent(current, "liberado", current.roles.releaseSigner, txHash, "liberado"));
  },

  async refund(escrowId) {
    await networkDelay();
    const current = getEscrowOrThrow(escrowId);
    assertStatus(current, ["creado", "fondeado"], "reembolsar");
    const txHash = randomHash();
    if (current.status === "fondeado") {
      moveFunds(current.roles.approver, current.amount);
      recordTransaction({
        address: current.roles.approver,
        type: "escrow_reembolso",
        amount: current.amount,
        description: `Devolución de reserva con ${bookingLabel(current, current.roles.receiver)}`,
        txHash,
        bookingId: current.bookingId,
        escrowId,
      });
    }
    return tx(txHash, appendEvent(current, "reembolsado", current.roles.releaseSigner, txHash, "reembolsado"));
  },

  async get(escrowId) {
    return getEscrowOrThrow(escrowId);
  },
};

const payments: PaymentsService = {
  async topUp(address, amount) {
    await networkDelay();
    if (amount <= 0) throw new Error("El monto tiene que ser mayor a 0");
    const txHash = randomHash();
    moveFunds(address, amount);
    return tx(txHash, recordTransaction({ address, type: "recarga", amount, description: "Recarga de saldo", txHash }));
  },
  async withdraw(address, amount) {
    await networkDelay();
    if (amount <= 0) throw new Error("El monto tiene que ser mayor a 0");
    const txHash = randomHash();
    moveFunds(address, -amount);
    return tx(txHash, recordTransaction({ address, type: "retiro", amount: -amount, description: "Retiro de saldo", txHash }));
  },
  async listTransactions(address) {
    return useDemoStore.getState().transactions.filter((t) => t.address === address);
  },
};

function getDisputeOrThrow(disputeId: string): Dispute {
  const dispute = useDemoStore.getState().disputes[disputeId];
  if (!dispute) throw new Error(`Disputa ${disputeId} inexistente`);
  return dispute;
}

function saveDispute(dispute: Dispute): Dispute {
  useDemoStore.setState((s) => ({ disputes: { ...s.disputes, [dispute.id]: dispute } }));
  return dispute;
}

const disputes: DisputeService = {
  async open({ escrowId, openedBy, reason, description, evidenceUrls }) {
    await networkDelay();
    const current = getEscrowOrThrow(escrowId);
    assertStatus(current, ["fondeado", "completado", "aprobado"], "abrir una disputa");
    const txHash = randomHash();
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
    return tx(txHash, dispute);
  },

  async resolve({ disputeId, passengerAmount, driverAmount, note }) {
    await networkDelay();
    const dispute = getDisputeOrThrow(disputeId);
    if (dispute.status === "resuelta") throw new Error("La disputa ya está resuelta");
    const current = getEscrowOrThrow(dispute.escrowId);
    assertStatus(current, ["en_disputa"], "resolver");
    const total = round(passengerAmount + driverAmount);
    if (total > current.amount + 1e-9) {
      throw new Error("El reparto supera el monto del escrow");
    }
    const txHash = randomHash();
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
    return tx(txHash, resolved);
  },

  async get(disputeId) {
    return getDisputeOrThrow(disputeId);
  },

  async list() {
    return Object.values(useDemoStore.getState().disputes).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  },
};

export const mockServices: Services = { wallet, escrow, payments, disputes };
