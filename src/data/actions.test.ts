import { beforeEach, describe, expect, it, vi } from "vitest";
import type { TxStep } from "@/components/tx/tx-progress";
import { PLATFORM_ADDRESS, USER_IDS } from "@/mocks/fixtures";
import { services } from "@/services";
import { useDemoStore } from "@/store/demo-store";
import {
  acceptBooking,
  confirmTripSteps,
  finishTripSteps,
  openDisputeSteps,
  quoteBooking,
  refundBookingSteps,
  requestSeatSteps,
  resolveDisputeSteps,
  startTripSteps,
  topUpSteps,
} from "./actions";
import { heldAsPassenger, pendingAsDriver, seatsLeft } from "./hooks";

vi.mock("@/services/mock/ledger", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/services/mock/ledger")>();
  return { ...actual, networkDelay: () => Promise.resolve() };
});

const state = () => useDemoStore.getState();
const user = (id: string) => state().users.find((u) => u.id === id)!;
const trip = (id: string) => state().trips.find((t) => t.id === id)!;
const booking = (id: string) => state().bookings.find((b) => b.id === id)!;
const balance = (address: string) => state().balances[address] ?? 0;
const usersById = () => new Map(state().users.map((u) => [u.id, u]));

async function runSteps(steps: TxStep[]) {
  for (const step of steps) await step.run();
}

const TRIP = "t_manana_martin";

async function bookAsValentina() {
  state().setRole("pasajero");
  const { steps, bookingId } = requestSeatSteps(trip(TRIP), user(USER_IDS.pasajera), user(USER_IDS.conductor));
  await runSteps(steps);
  return bookingId;
}

beforeEach(() => {
  state().reset();
});

describe("cotización", () => {
  it("suma el 10% de comisión al costo del viaje", () => {
    expect(quoteBooking(trip(TRIP))).toMatchObject({ tripCost: 1.5, serviceFee: 0.15, total: 1.65 });
  });
});

describe("reserva", () => {
  it("si falla la creación del escrow no queda una petición fantasma; Reintentar la recupera", async () => {
    state().setRole("pasajero");
    const seatsBefore = seatsLeft(trip(TRIP), state().bookings);
    const { steps, bookingId } = requestSeatSteps(trip(TRIP), user(USER_IDS.pasajera), user(USER_IDS.conductor));
    const create = steps.find((s) => s.label === "Creando el escrow de la reserva")!;
    const spy = vi.spyOn(services.escrow, "create").mockRejectedValueOnce(new Error("El conductor todavía no conectó su wallet."));

    await steps[0].run(); // conectar wallet
    await expect(create.run()).rejects.toThrow("conductor");
    expect(state().bookings.some((b) => b.id === bookingId)).toBe(false);
    expect(seatsLeft(trip(TRIP), state().bookings)).toBe(seatsBefore);

    spy.mockRestore();
    await create.run(); // Reintentar
    await steps[2].run();
    expect(booking(bookingId).status).toBe("pendiente");
    expect(state().escrows[booking(bookingId).escrowId!].status).toBe("fondeado");
  });

  it("si falla el fondeo, la petición no cuenta hasta que se fondee", async () => {
    state().setRole("pasajero");
    const { steps, bookingId } = requestSeatSteps(trip(TRIP), user(USER_IDS.pasajera), user(USER_IDS.conductor));
    const spy = vi.spyOn(services.escrow, "fund").mockRejectedValueOnce(new Error("saldo insuficiente"));
    await steps[0].run();
    await steps[1].run();
    await expect(steps[2].run()).rejects.toThrow("saldo insuficiente");
    expect(booking(bookingId).status).toBe("cancelada");

    spy.mockRestore();
    await steps[2].run(); // Reintentar
    expect(booking(bookingId).status).toBe("pendiente");
  });

  it("conecta la wallet, crea y fondea el escrow", async () => {
    const valentina = user(USER_IDS.pasajera);
    const before = balance(valentina.stellarAddress);
    state().setRole("pasajero");
    const { steps, bookingId } = requestSeatSteps(trip(TRIP), valentina, user(USER_IDS.conductor));

    expect(steps.map((s) => s.label)).toEqual([
      "Conectando tu wallet Stellar",
      "Creando el escrow de la reserva",
      "Depositando 1,65 USDC en el escrow",
    ]);
    await runSteps(steps);

    const created = booking(bookingId);
    expect(created.status).toBe("pendiente");
    expect(state().escrows[created.escrowId!].status).toBe("fondeado");
    expect(balance(valentina.stellarAddress)).toBeCloseTo(before - 1.65, 7);
    expect(heldAsPassenger(state().escrows, valentina.stellarAddress)).toBeCloseTo(1.65, 7);
    expect(seatsLeft(trip(TRIP), state().bookings)).toBe(2);
  });

  it("no pide conectar la wallet si ya está conectada", async () => {
    await bookAsValentina();
    const { steps } = requestSeatSteps(trip("t_manana_lucia"), user(USER_IDS.pasajera), user(USER_IDS.conductora2));
    expect(steps).toHaveLength(2);
  });

  it("reintentar el paso de creación no duplica la reserva", async () => {
    state().setRole("pasajero");
    const { steps, bookingId } = requestSeatSteps(trip(TRIP), user(USER_IDS.pasajera), user(USER_IDS.conductor));
    await steps[0].run();
    await steps[1].run();
    await steps[1].run();
    expect(state().bookings.filter((b) => b.id === bookingId)).toHaveLength(1);
  });

  it("rechazar devuelve los fondos al pasajero", async () => {
    const valentina = user(USER_IDS.pasajera);
    const before = balance(valentina.stellarAddress);
    const bookingId = await bookAsValentina();

    await runSteps(refundBookingSteps(booking(bookingId), "rechazada"));

    expect(booking(bookingId).status).toBe("rechazada");
    expect(state().escrows[booking(bookingId).escrowId!].status).toBe("reembolsado");
    expect(balance(valentina.stellarAddress)).toBeCloseTo(before, 7);
  });
});

describe("viaje completo", () => {
  it("aceptar → empezar → finalizar → confirmar le paga al conductor", async () => {
    const martin = user(USER_IDS.conductor);
    const driverBefore = balance(martin.stellarAddress);
    const platformBefore = balance(PLATFORM_ADDRESS);
    const bookingId = await bookAsValentina();

    acceptBooking(bookingId);
    await runSteps(startTripSteps(trip(TRIP)));
    expect(trip(TRIP).status).toBe("en_curso");
    expect(booking(bookingId).status).toBe("en_curso");

    await runSteps(finishTripSteps(trip(TRIP), usersById()));
    expect(trip(TRIP).status).toBe("finalizado");
    expect(state().escrows[booking(bookingId).escrowId!].status).toBe("completado");
    expect(pendingAsDriver(state().escrows, martin.stellarAddress)).toBeCloseTo(1.5, 7);

    await runSteps(confirmTripSteps(booking(bookingId)));
    expect(state().escrows[booking(bookingId).escrowId!].status).toBe("liberado");
    expect(booking(bookingId).status).toBe("completada");
    expect(balance(martin.stellarAddress)).toBeCloseTo(driverBefore + 1.5, 7);
    expect(balance(PLATFORM_ADDRESS)).toBeCloseTo(platformBefore + 0.15, 7);
  });

  it("empezar el viaje reembolsa las peticiones sin responder", async () => {
    const joaquin = user(USER_IDS.pasajero2);
    const before = balance(joaquin.stellarAddress);
    const bookingId = await bookAsValentina();
    acceptBooking(bookingId);

    await runSteps(startTripSteps(trip(TRIP)));

    expect(booking("b_joaquin_pendiente").status).toBe("rechazada");
    expect(state().escrows.e_joaquin_pendiente.status).toBe("reembolsado");
    expect(balance(joaquin.stellarAddress)).toBeCloseTo(before + 1.65, 7);
  });

  it("finalizar solo marca a los pasajeros que viajaron", async () => {
    acceptBooking("b_joaquin_pendiente");
    await runSteps(startTripSteps(trip(TRIP)));

    const steps = finishTripSteps(trip(TRIP), usersById());

    expect(steps.map((s) => s.label)).toEqual(["Marcando el viaje de Joaquín como realizado", "Cerrando el viaje"]);
  });
});

describe("disputa desde el conductor", () => {
  it("congela el escrow y el admin reparte los fondos", async () => {
    const martin = user(USER_IDS.conductor);
    const joaquin = user(USER_IDS.pasajero2);
    acceptBooking("b_joaquin_pendiente");
    await runSteps(startTripSteps(trip(TRIP)));
    await runSteps(finishTripSteps(trip(TRIP), usersById()));
    const driverBefore = balance(martin.stellarAddress);
    const passengerBefore = balance(joaquin.stellarAddress);

    let disputeId = "";
    await runSteps(
      openDisputeSteps(booking("b_joaquin_pendiente"), martin, "pasajero_no_se_presento", "No apareció", [], (id) => (disputeId = id)),
    );
    expect(state().disputes[disputeId].openedBy).toBe(martin.stellarAddress);
    expect(state().escrows.e_joaquin_pendiente.status).toBe("en_disputa");

    await runSteps(resolveDisputeSteps(disputeId, 0, 1.5, "El pasajero no se presentó"));

    expect(state().disputes[disputeId].status).toBe("resuelta");
    expect(balance(martin.stellarAddress)).toBeCloseTo(driverBefore + 1.5, 7);
    expect(balance(joaquin.stellarAddress)).toBeCloseTo(passengerBefore, 7);
  });
});

describe("saldo", () => {
  it("la recarga conecta la wallet si hace falta y acredita", async () => {
    const valentina = user(USER_IDS.pasajera);
    const before = balance(valentina.stellarAddress);
    state().setRole("pasajero");

    const steps = topUpSteps(valentina, 5);
    expect(steps).toHaveLength(2);
    await runSteps(steps);

    expect(balance(valentina.stellarAddress)).toBeCloseTo(before + 5, 7);
  });
});
