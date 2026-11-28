/**
 * Los cuatro servicios Stellar en modo MOCK (fallback por defecto). La proyección
 * en el store debe comportarse igual que el mock del scaffold, para que las
 * pantallas no noten la diferencia. También cubre el camino testnet de Cosmos Pay
 * en topUp con un proveedor falso.
 */

import { beforeEach, describe, expect, it } from "vitest";
import type { Booking } from "@/domain/types";
import { PLATFORM_ADDRESS, USER_IDS } from "@/mocks/fixtures";
import { useDemoStore } from "@/store/demo-store";
import { StellarDisputeService } from "./dispute-service";
import { StellarEscrowService } from "./escrow-service";
import { StellarPaymentsService } from "./payments-service";
import type { PaymentProvider } from "./payments/provider";
import type { StellarRuntime } from "./runtime";
import { makeRuntime } from "./test-support";
import { StellarWalletService } from "./wallet-service";

const state = () => useDemoStore.getState();
const userById = (id: string) => state().users.find((u) => u.id === id)!;
const balance = (address: string) => state().balances[address] ?? 0;
const passenger = () => userById(USER_IDS.pasajera);
const driver = () => userById(USER_IDS.conductor);

function mockRuntime(): StellarRuntime {
  return makeRuntime({ twMode: "mock", platformAddress: PLATFORM_ADDRESS });
}

function services(rt: StellarRuntime = mockRuntime()) {
  const resolver = async () => rt;
  return {
    rt,
    wallet: new StellarWalletService(resolver),
    escrow: new StellarEscrowService(resolver),
    payments: new StellarPaymentsService(resolver),
    disputes: new StellarDisputeService(resolver),
  };
}

function newBooking(overrides: Partial<Booking> = {}): Booking {
  const trip = state().trips.find((t) => t.id === "t_manana_martin")!;
  const booking: Booking = {
    id: `b_test_${Math.random().toString(36).slice(2)}`,
    tripId: trip.id,
    passengerId: passenger().id,
    pickup: trip.origin,
    dropoff: trip.destination,
    pickupTime: trip.departureTime,
    dropoffTime: trip.arrivalTime,
    tripCost: 1.5,
    serviceFee: 0.15,
    serviceFeeDiscountPct: 0,
    status: "pendiente",
    createdAt: new Date().toISOString(),
    ...overrides,
  };
  state().addBooking(booking);
  return booking;
}

async function createEscrow(escrow: StellarEscrowService, overrides: Partial<Booking> = {}) {
  const booking = newBooking(overrides);
  const { data } = await escrow.create({
    booking,
    passengerAddress: passenger().stellarAddress,
    driverAddress: driver().stellarAddress,
  });
  return data;
}

beforeEach(() => state().reset());

describe("escrow (modo mock)", () => {
  it("crea el escrow con el total de la reserva y los roles del scaffold", async () => {
    const { escrow } = services();
    const created = await createEscrow(escrow);

    expect(created.status).toBe("creado");
    expect(created.amount).toBe(1.65);
    expect(created.platformFee).toBe(0.15);
    expect(created.roles).toEqual({
      approver: passenger().stellarAddress,
      serviceProvider: driver().stellarAddress,
      receiver: driver().stellarAddress,
      releaseSigner: passenger().stellarAddress,
      disputeResolver: PLATFORM_ADDRESS,
      platformAddress: PLATFORM_ADDRESS,
    });
    expect(state().bookings.find((b) => b.id === created.bookingId)?.escrowId).toBe(created.id);
  });

  it("aplica el descuento de comisión de la comunidad", async () => {
    const { escrow } = services();
    const created = await createEscrow(escrow, { serviceFeeDiscountPct: 100 });
    expect(created.amount).toBe(1.5);
    expect(created.platformFee).toBe(0);
  });

  it("recorre el ciclo completo y reparte los fondos", async () => {
    const { escrow } = services();
    const passengerBefore = balance(passenger().stellarAddress);
    const driverBefore = balance(driver().stellarAddress);
    const platformBefore = balance(PLATFORM_ADDRESS);

    const created = await createEscrow(escrow);
    await escrow.fund(created.id);
    expect(balance(passenger().stellarAddress)).toBeCloseTo(passengerBefore - 1.65, 7);
    await escrow.markCompleted(created.id);
    await escrow.approve(created.id);
    const { data: released, txHash, explorerUrl } = await escrow.release(created.id);

    expect(released.status).toBe("liberado");
    expect(txHash).toMatch(/^[0-9a-f]{64}$/);
    expect(explorerUrl).toContain(released.contractId);
    expect(balance(driver().stellarAddress)).toBeCloseTo(driverBefore + 1.5, 7);
    expect(balance(PLATFORM_ADDRESS)).toBeCloseTo(platformBefore + 0.15, 7);
    expect(state().bookings.find((b) => b.id === created.bookingId)?.status).toBe("completada");
  });

  it("no permite saltear pasos del ciclo", async () => {
    const { escrow } = services();
    const created = await createEscrow(escrow);
    await expect(escrow.markCompleted(created.id)).rejects.toThrow(/creado/);
    await escrow.fund(created.id);
    await expect(escrow.approve(created.id)).rejects.toThrow(/fondeado/);
    await expect(escrow.fund(created.id)).rejects.toThrow();
  });

  it("rechaza el fondeo sin saldo suficiente", async () => {
    const { escrow } = services();
    useDemoStore.setState((s) => ({ balances: { ...s.balances, [passenger().stellarAddress]: 1 } }));
    const created = await createEscrow(escrow);
    await expect(escrow.fund(created.id)).rejects.toThrow("Saldo insuficiente");
    expect(state().escrows[created.id].status).toBe("creado");
  });

  it("reembolsa al pasajero un escrow fondeado", async () => {
    const { escrow } = services();
    const before = balance(passenger().stellarAddress);
    const created = await createEscrow(escrow);
    await escrow.fund(created.id);
    const { data } = await escrow.refund(created.id);
    expect(data.status).toBe("reembolsado");
    expect(balance(passenger().stellarAddress)).toBeCloseTo(before, 7);
  });

  it("reembolsa un escrow sin fondear sin mover saldo", async () => {
    const { escrow } = services();
    const before = balance(passenger().stellarAddress);
    const created = await createEscrow(escrow);
    await escrow.refund(created.id);
    expect(balance(passenger().stellarAddress)).toBe(before);
  });
});

describe("disputas (modo mock)", () => {
  it("abrir una disputa congela el escrow y resolver reparte", async () => {
    const { escrow, disputes } = services();
    const created = await createEscrow(escrow);
    await escrow.fund(created.id);
    const passengerAfterFund = balance(passenger().stellarAddress);
    const driverBefore = balance(driver().stellarAddress);
    const platformBefore = balance(PLATFORM_ADDRESS);

    const { data: dispute } = await disputes.open({
      escrowId: created.id,
      openedBy: passenger().stellarAddress,
      reason: "conductor_no_se_presento",
      description: "No vino",
      evidenceUrls: [],
    });
    expect(dispute.status).toBe("abierta");
    expect(state().escrows[created.id].status).toBe("en_disputa");

    const { data: resolved } = await disputes.resolve({
      disputeId: dispute.id,
      passengerAmount: 1,
      driverAmount: 0.5,
      note: "Se devuelve la mayor parte",
    });
    expect(resolved.status).toBe("resuelta");
    expect(state().escrows[created.id].status).toBe("resuelto");
    expect(balance(passenger().stellarAddress)).toBeCloseTo(passengerAfterFund + 1, 7);
    expect(balance(driver().stellarAddress)).toBeCloseTo(driverBefore + 0.5, 7);
    expect(balance(PLATFORM_ADDRESS)).toBeCloseTo(platformBefore + 0.15, 7);
  });

  it("rechaza un reparto que supera el monto del escrow", async () => {
    const { escrow, disputes } = services();
    const created = await createEscrow(escrow);
    await escrow.fund(created.id);
    const { data: dispute } = await disputes.open({
      escrowId: created.id,
      openedBy: driver().stellarAddress,
      reason: "pasajero_no_se_presento",
      description: "",
      evidenceUrls: [],
    });
    await expect(
      disputes.resolve({ disputeId: dispute.id, passengerAmount: 1, driverAmount: 1, note: "" }),
    ).rejects.toThrow("supera");
  });

  it("lista disputas de la más nueva a la más vieja (incluye las sembradas)", async () => {
    const { escrow, disputes } = services();
    const created = await createEscrow(escrow);
    await escrow.fund(created.id);
    await disputes.open({
      escrowId: created.id,
      openedBy: passenger().stellarAddress,
      reason: "otro",
      description: "",
      evidenceUrls: [],
    });
    const list = await disputes.list();
    expect(list.length).toBe(2);
    expect(list[list.length - 1].id).toBe("d_seed");
  });
});

describe("pagos (modo mock y Cosmos Pay testnet)", () => {
  it("recarga y retira saldo (mock acredita al toque)", async () => {
    const { payments } = services();
    const address = passenger().stellarAddress;
    const before = balance(address);
    await payments.topUp(address, 10);
    await payments.withdraw(address, 4);
    expect(balance(address)).toBeCloseTo(before + 6, 7);
  });

  it("rechaza montos inválidos y retiros sin saldo", async () => {
    const { payments } = services();
    const address = passenger().stellarAddress;
    await expect(payments.topUp(address, 0)).rejects.toThrow();
    await expect(payments.withdraw(address, 10_000)).rejects.toThrow("Saldo insuficiente");
  });

  it("en testnet topUp crea un link de Cosmos Pay y NO acredita (pago pendiente)", async () => {
    const fakeCosmos: PaymentProvider = {
      mode: "testnet",
      name: "cosmos-pay",
      async createPaymentIntent(input) {
        return {
          mode: "testnet",
          provider: "cosmos-pay",
          id: "cpi_1",
          status: "PENDING",
          checkoutUrl: "https://payments.cosmospay.lat/cpi_1",
          amount: input.amount,
          destination: input.destination ?? "G",
          isMock: false,
        };
      },
      async getPaymentIntent() {
        throw new Error("no usado");
      },
      async createOnRampSession() {
        throw new Error("no usado");
      },
    };
    const rt = makeRuntime({
      twMode: "mock",
      cosmosMode: "testnet",
      cosmos: fakeCosmos,
      platformAddress: PLATFORM_ADDRESS,
    });
    const payments = new StellarPaymentsService(async () => rt);
    const address = passenger().stellarAddress;
    const before = balance(address);

    const { data, txHash, explorerUrl } = await payments.topUp(address, 10);

    expect(balance(address)).toBe(before); // no se acredita: es un link de pago
    expect(txHash).toBe("cpi_1");
    expect(explorerUrl).toBe("https://payments.cosmospay.lat/cpi_1");
    expect(data.description).toMatch(/Cosmos Pay/);
  });
});

describe("wallet (modo mock)", () => {
  it("conecta la wallet del usuario activo según el rol y lee saldo del store", async () => {
    const { wallet } = services();
    expect(wallet.getConnection()).toBeNull();
    const connection = await wallet.connect();
    expect(connection.address).toBe(passenger().stellarAddress);
    expect(wallet.getConnection()).toEqual(connection);
    expect(await wallet.getBalance(passenger().stellarAddress)).toBe(18.35);
    await wallet.disconnect();
    expect(wallet.getConnection()).toBeNull();
  });
});
