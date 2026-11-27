import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Booking } from "@/domain/types";
import { PLATFORM_ADDRESS, USER_IDS } from "@/mocks/fixtures";
import { useDemoStore } from "@/store/demo-store";
import { mockServices as services } from ".";

vi.mock("./ledger", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./ledger")>();
  return { ...actual, networkDelay: () => Promise.resolve() };
});

const state = () => useDemoStore.getState();
const user = (id: string) => state().users.find((u) => u.id === id)!;
const balance = (address: string) => state().balances[address] ?? 0;

const passenger = () => user(USER_IDS.pasajera);
const driver = () => user(USER_IDS.conductor);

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

async function createEscrow(overrides: Partial<Booking> = {}) {
  const booking = newBooking(overrides);
  const { data } = await services.escrow.create({
    booking,
    passengerAddress: passenger().stellarAddress,
    driverAddress: driver().stellarAddress,
  });
  return data;
}

async function fundedEscrow() {
  const escrow = await createEscrow();
  await services.escrow.fund(escrow.id);
  return escrow;
}

beforeEach(() => {
  state().reset();
});

describe("escrow", () => {
  it("crea el escrow con el total de la reserva y los roles de Trustless Work", async () => {
    const escrow = await createEscrow();

    expect(escrow.status).toBe("creado");
    expect(escrow.amount).toBe(1.65);
    expect(escrow.platformFee).toBe(0.15);
    expect(escrow.roles).toEqual({
      approver: passenger().stellarAddress,
      serviceProvider: driver().stellarAddress,
      receiver: driver().stellarAddress,
      releaseSigner: PLATFORM_ADDRESS,
      disputeResolver: PLATFORM_ADDRESS,
      platformAddress: PLATFORM_ADDRESS,
    });
    expect(state().bookings.find((b) => b.id === escrow.bookingId)?.escrowId).toBe(escrow.id);
  });

  it("aplica el descuento de comisión de la comunidad", async () => {
    const escrow = await createEscrow({ serviceFeeDiscountPct: 100 });

    expect(escrow.amount).toBe(1.5);
    expect(escrow.platformFee).toBe(0);
  });

  it("recorre el ciclo completo y reparte los fondos", async () => {
    const passengerBefore = balance(passenger().stellarAddress);
    const driverBefore = balance(driver().stellarAddress);
    const platformBefore = balance(PLATFORM_ADDRESS);

    const escrow = await createEscrow();
    await services.escrow.fund(escrow.id);
    expect(balance(passenger().stellarAddress)).toBeCloseTo(passengerBefore - 1.65, 7);

    await services.escrow.markCompleted(escrow.id);
    await services.escrow.approve(escrow.id);
    const { data: released, txHash, explorerUrl } = await services.escrow.release(escrow.id);

    expect(released.status).toBe("liberado");
    expect(released.events.map((e) => e.type)).toEqual(["creado", "fondeado", "completado", "aprobado", "liberado"]);
    expect(txHash).toMatch(/^[0-9a-f]{64}$/);
    expect(explorerUrl).toContain(txHash);
    expect(balance(driver().stellarAddress)).toBeCloseTo(driverBefore + 1.5, 7);
    expect(balance(PLATFORM_ADDRESS)).toBeCloseTo(platformBefore + 0.15, 7);
    expect(state().bookings.find((b) => b.id === escrow.bookingId)?.status).toBe("completada");
  });

  it("registra la transacción de fondeo y la de liberación", async () => {
    const escrow = await fundedEscrow();
    await services.escrow.markCompleted(escrow.id);
    await services.escrow.approve(escrow.id);
    await services.escrow.release(escrow.id);

    const passengerTxs = await services.payments.listTransactions(passenger().stellarAddress);
    const driverTxs = await services.payments.listTransactions(driver().stellarAddress);
    expect(passengerTxs[0]).toMatchObject({ type: "escrow_fondeo", amount: -1.65, escrowId: escrow.id });
    expect(driverTxs[0]).toMatchObject({ type: "escrow_liberacion", amount: 1.5, escrowId: escrow.id });
  });

  it("no permite saltear pasos del ciclo", async () => {
    const escrow = await createEscrow();

    await expect(services.escrow.markCompleted(escrow.id)).rejects.toThrow(/creado/);
    await expect(services.escrow.release(escrow.id)).rejects.toThrow();

    await services.escrow.fund(escrow.id);
    await expect(services.escrow.approve(escrow.id)).rejects.toThrow(/fondeado/);
    await expect(services.escrow.fund(escrow.id)).rejects.toThrow();
  });

  it("rechaza el fondeo si el pasajero no tiene saldo suficiente", async () => {
    useDemoStore.setState((s) => ({ balances: { ...s.balances, [passenger().stellarAddress]: 1 } }));
    const escrow = await createEscrow();

    await expect(services.escrow.fund(escrow.id)).rejects.toThrow("Saldo insuficiente");
    expect(balance(passenger().stellarAddress)).toBe(1);
    expect(state().escrows[escrow.id].status).toBe("creado");
  });

  it("reembolsa al pasajero un escrow fondeado", async () => {
    const before = balance(passenger().stellarAddress);
    const escrow = await fundedEscrow();

    const { data } = await services.escrow.refund(escrow.id);

    expect(data.status).toBe("reembolsado");
    expect(balance(passenger().stellarAddress)).toBeCloseTo(before, 7);
    const [last] = await services.payments.listTransactions(passenger().stellarAddress);
    expect(last).toMatchObject({ type: "escrow_reembolso", amount: 1.65 });
  });

  it("reembolsa un escrow sin fondear sin mover saldo", async () => {
    const before = balance(passenger().stellarAddress);
    const txsBefore = state().transactions.length;
    const escrow = await createEscrow();

    await services.escrow.refund(escrow.id);

    expect(balance(passenger().stellarAddress)).toBe(before);
    expect(state().transactions).toHaveLength(txsBefore);
  });

  it("no reembolsa un escrow ya liberado", async () => {
    await expect(services.escrow.refund("e_pasado_liberado")).rejects.toThrow(/liberado/);
  });

  it("falla con un escrow inexistente", async () => {
    await expect(services.escrow.get("e_no_existe")).rejects.toThrow("inexistente");
  });
});

describe("disputas", () => {
  it("abrir una disputa congela el escrow", async () => {
    const escrow = await fundedEscrow();

    const { data: dispute } = await services.disputes.open({
      escrowId: escrow.id,
      openedBy: passenger().stellarAddress,
      reason: "conductor_no_se_presento",
      description: "No vino",
      evidenceUrls: [],
    });

    expect(dispute.status).toBe("abierta");
    expect(state().escrows[escrow.id].status).toBe("en_disputa");
    await expect(services.escrow.markCompleted(escrow.id)).rejects.toThrow(/en_disputa/);
    await expect(services.escrow.refund(escrow.id)).rejects.toThrow();
  });

  it("no permite abrir una disputa sobre un escrow sin fondos", async () => {
    const escrow = await createEscrow();

    await expect(
      services.disputes.open({
        escrowId: escrow.id,
        openedBy: passenger().stellarAddress,
        reason: "otro",
        description: "",
        evidenceUrls: [],
      }),
    ).rejects.toThrow();
  });

  it("resolver reparte los fondos y la plataforma conserva la comisión", async () => {
    const escrow = await fundedEscrow();
    const passengerBefore = balance(passenger().stellarAddress);
    const driverBefore = balance(driver().stellarAddress);
    const platformBefore = balance(PLATFORM_ADDRESS);
    const { data: dispute } = await services.disputes.open({
      escrowId: escrow.id,
      openedBy: passenger().stellarAddress,
      reason: "ruta_distinta",
      description: "",
      evidenceUrls: [],
    });

    const { data: resolved } = await services.disputes.resolve({
      disputeId: dispute.id,
      passengerAmount: 1,
      driverAmount: 0.5,
      note: "Se devuelve la mayor parte",
    });

    expect(resolved.status).toBe("resuelta");
    expect(resolved.resolution).toMatchObject({ passengerAmount: 1, driverAmount: 0.5 });
    expect(state().escrows[escrow.id].status).toBe("resuelto");
    expect(balance(passenger().stellarAddress)).toBeCloseTo(passengerBefore + 1, 7);
    expect(balance(driver().stellarAddress)).toBeCloseTo(driverBefore + 0.5, 7);
    expect(balance(PLATFORM_ADDRESS)).toBeCloseTo(platformBefore + 0.15, 7);
  });

  it("rechaza un reparto que supera el monto del escrow", async () => {
    const escrow = await fundedEscrow();
    const { data: dispute } = await services.disputes.open({
      escrowId: escrow.id,
      openedBy: driver().stellarAddress,
      reason: "pasajero_no_se_presento",
      description: "",
      evidenceUrls: [],
    });

    await expect(
      services.disputes.resolve({ disputeId: dispute.id, passengerAmount: 1, driverAmount: 1, note: "" }),
    ).rejects.toThrow("supera");
  });

  it("no resuelve dos veces la misma disputa", async () => {
    const { data } = await services.disputes.resolve({
      disputeId: "d_seed",
      passengerAmount: 1,
      driverAmount: 1,
      note: "",
    });
    expect(data.status).toBe("resuelta");

    await expect(
      services.disputes.resolve({ disputeId: "d_seed", passengerAmount: 0, driverAmount: 0, note: "" }),
    ).rejects.toThrow("ya está resuelta");
  });

  it("lista las disputas de la más nueva a la más vieja", async () => {
    const escrow = await fundedEscrow();
    await services.disputes.open({
      escrowId: escrow.id,
      openedBy: passenger().stellarAddress,
      reason: "otro",
      description: "",
      evidenceUrls: [],
    });

    const list = await services.disputes.list();

    expect(list).toHaveLength(2);
    expect(list[1].id).toBe("d_seed");
  });
});

describe("pagos", () => {
  it("recarga y retira saldo", async () => {
    const address = passenger().stellarAddress;
    const before = balance(address);

    await services.payments.topUp(address, 10);
    await services.payments.withdraw(address, 4);

    expect(balance(address)).toBeCloseTo(before + 6, 7);
    const [withdrawal, topUp] = await services.payments.listTransactions(address);
    expect(withdrawal).toMatchObject({ type: "retiro", amount: -4 });
    expect(topUp).toMatchObject({ type: "recarga", amount: 10 });
  });

  it("rechaza montos inválidos y retiros sin saldo", async () => {
    const address = passenger().stellarAddress;

    await expect(services.payments.topUp(address, 0)).rejects.toThrow();
    await expect(services.payments.withdraw(address, -1)).rejects.toThrow();
    await expect(services.payments.withdraw(address, 10_000)).rejects.toThrow("Saldo insuficiente");
  });
});

describe("wallet", () => {
  it("conecta la wallet del usuario activo según el rol", async () => {
    expect(services.wallet.getConnection()).toBeNull();

    const connection = await services.wallet.connect();
    expect(connection.address).toBe(passenger().stellarAddress);
    expect(services.wallet.getConnection()).toEqual(connection);

    state().setRole("conductor");
    expect(services.wallet.getConnection()).toBeNull();
    expect((await services.wallet.connect()).address).toBe(driver().stellarAddress);

    await services.wallet.disconnect();
    expect(services.wallet.getConnection()).toBeNull();
  });

  it("devuelve el saldo de una dirección", async () => {
    expect(await services.wallet.getBalance(passenger().stellarAddress)).toBe(18.35);
  });
});
