"use client";

import type { TxStep } from "@/components/tx/tx-progress";
import type { Booking, DisputeReason, Trip, User } from "@/domain/types";
import { formatUsdc } from "@/lib/format";
import { services, servicesMode } from "@/services";
import { getWalletAddress, useDemoStore } from "@/store/demo-store";
import { activeBookingsForTrip } from "./hooks";

export const SERVICE_FEE_RATE = 0.1;

const state = () => useDemoStore.getState();

export function quoteBooking(trip: Trip) {
  const tripCost = trip.pricePerSeat;
  const serviceFee = Math.round(tripCost * SERVICE_FEE_RATE * 100) / 100;
  const serviceFeeDiscountPct = 0;
  const total = tripCost + serviceFee * (1 - serviceFeeDiscountPct / 100);
  return { tripCost, serviceFee, serviceFeeDiscountPct, total };
}

function ensureWalletStep(): TxStep[] {
  if (services.wallet.getConnection()) return [];
  return [
    {
      label: "Conectando tu wallet Stellar",
      // Se vuelve a mirar al correr: un paso anterior (o un Reintentar) pudo haberla conectado.
      run: async () => {
        if (!services.wallet.getConnection()) await services.wallet.connect();
      },
    },
  ];
}

export function requestSeatSteps(trip: Trip, passenger: User, driver: User): { steps: TxStep[]; bookingId: string } {
  const quote = quoteBooking(trip);
  const booking: Booking = {
    id: `b_${Date.now().toString(36)}`,
    tripId: trip.id,
    passengerId: passenger.id,
    pickup: trip.origin,
    dropoff: trip.destination,
    pickupTime: trip.departureTime,
    dropoffTime: trip.arrivalTime,
    tripCost: quote.tripCost,
    serviceFee: quote.serviceFee,
    serviceFeeDiscountPct: quote.serviceFeeDiscountPct,
    status: "pendiente",
    createdAt: new Date().toISOString(),
  };
  let escrowId: string | undefined;

  const steps: TxStep[] = [
    ...ensureWalletStep(),
    {
      label: "Creando el escrow de la reserva",
      run: async () => {
        if (!state().bookings.some((b) => b.id === booking.id)) state().addBooking(booking);
        try {
          // Se resuelven acá (no al armar los pasos) porque el paso anterior puede
          // haber recién conectado la wallet del pasajero.
          const result = await services.escrow.create({
            booking,
            passengerAddress: getWalletAddress(passenger),
            driverAddress: getWalletAddress(driver),
          });
          escrowId = result.data.id;
          return result;
        } catch (err) {
          // Sin escrow no hay reserva: no dejamos una petición fantasma ocupando un
          // asiento. "Reintentar" la vuelve a agregar.
          removeBooking(booking.id);
          throw err;
        }
      },
    },
    {
      label: `Depositando ${formatUsdc(quote.total)} en el escrow`,
      run: async () => {
        state().updateBooking(booking.id, { status: "pendiente" });
        try {
          return await services.escrow.fund(escrowId!);
        } catch (err) {
          // Escrow creado pero sin fondos: la petición no cuenta hasta que se fondee.
          state().updateBooking(booking.id, { status: "cancelada" });
          throw err;
        }
      },
    },
  ];
  return { steps, bookingId: booking.id };
}

function removeBooking(bookingId: string): void {
  useDemoStore.setState((s) => ({ bookings: s.bookings.filter((b) => b.id !== bookingId) }));
}

/**
 * En live, Trustless Work no tiene reembolso directo de un escrow fondeado: se
 * pide abriendo una disputa de cancelación, que CityPooling resuelve a favor del
 * pasajero (el contrato descuenta su comisión y el 0,3% de protocolo).
 */
export function refundNeedsDispute(booking: Booking): boolean {
  const escrow = booking.escrowId ? state().escrows[booking.escrowId] : undefined;
  return servicesMode === "stellar" && escrow?.status === "fondeado";
}

export function acceptBooking(bookingId: string): void {
  state().updateBooking(bookingId, { status: "aceptada" });
}

export function refundBookingSteps(
  booking: Booking,
  finalStatus: "rechazada" | "cancelada",
  opts: { connectWallet?: boolean; passengerName?: string } = {},
): TxStep[] {
  const whose = opts.passengerName ? ` de ${opts.passengerName}` : "";
  if (refundNeedsDispute(booking)) {
    const escrow = state().escrows[booking.escrowId!];
    // Firma quien corta la reserva: el pasajero si cancela, el conductor si rechaza.
    const signer = finalStatus === "cancelada" ? escrow.roles.approver : escrow.roles.serviceProvider;
    return [
      ...(opts.connectWallet === false ? [] : ensureWalletStep()),
      {
        label: `Pidiendo el reembolso${whose} a CityPooling`,
        run: async () => {
          const result = await services.disputes.open({
            escrowId: escrow.id,
            openedBy: signer,
            reason: "cancelacion",
            description:
              finalStatus === "cancelada"
                ? "El pasajero canceló la reserva antes del viaje."
                : "El conductor rechazó la petición de viaje.",
            evidenceUrls: [],
          });
          state().updateBooking(booking.id, { status: finalStatus });
          return result;
        },
      },
    ];
  }
  return [
    {
      label: opts.passengerName
        ? `Devolviendo los fondos del escrow a ${opts.passengerName}`
        : "Devolviendo los fondos del escrow al pasajero",
      run: async () => {
        const result = booking.escrowId ? await services.escrow.refund(booking.escrowId) : undefined;
        state().updateBooking(booking.id, { status: finalStatus });
        return result;
      },
    },
  ];
}

export function startTripSteps(trip: Trip): TxStep[] {
  const pending = activeBookingsForTrip(state().bookings, trip.id).filter((b) => b.status === "pendiente");
  const nameOf = (b: Booking) => state().users.find((u) => u.id === b.passengerId)?.firstName;
  return [
    // Una sola conexión de wallet para todos los reembolsos (y no una por petición).
    ...(pending.some(refundNeedsDispute) ? ensureWalletStep() : []),
    ...pending.flatMap((b) =>
      refundBookingSteps(b, "rechazada", { connectWallet: false, passengerName: pending.length > 1 ? nameOf(b) : undefined }),
    ),
    {
      label: "Iniciando el viaje",
      run: async () => {
        useDemoStore.setState((s) => ({
          trips: s.trips.map((t) => (t.id === trip.id ? { ...t, status: "en_curso" } : t)),
          bookings: s.bookings.map((b) =>
            b.tripId === trip.id && b.status === "aceptada" ? { ...b, status: "en_curso" } : b,
          ),
        }));
      },
    },
  ];
}

export function finishTripSteps(trip: Trip, users: Map<string, User>): TxStep[] {
  const riding = state().bookings.filter((b) => b.tripId === trip.id && b.status === "en_curso" && !!b.escrowId);
  return [
    ...riding.map<TxStep>((b) => ({
      label: `Marcando el viaje de ${users.get(b.passengerId)?.firstName ?? "pasajero"} como realizado`,
      run: () => services.escrow.markCompleted(b.escrowId!),
    })),
    {
      label: "Cerrando el viaje",
      run: async () => {
        useDemoStore.setState((s) => ({
          trips: s.trips.map((t) => (t.id === trip.id ? { ...t, status: "finalizado" } : t)),
        }));
      },
    },
  ];
}

export function confirmTripSteps(booking: Booking): TxStep[] {
  return [
    { label: "Aprobando el viaje", run: () => services.escrow.approve(booking.escrowId!) },
    { label: "Liberando el pago al conductor", run: () => services.escrow.release(booking.escrowId!) },
  ];
}

export function openDisputeSteps(
  booking: Booking,
  openedBy: User,
  reason: DisputeReason,
  description: string,
  evidenceUrls: string[],
  onOpened: (disputeId: string) => void,
): TxStep[] {
  return [
    ...ensureWalletStep(),
    {
      label: "Abriendo la disputa y congelando el escrow",
      run: async () => {
        // El firmante es la cuenta que tiene el rol en el escrow (la que firmó la
        // reserva), no la wallet que esté conectada ahora ni la del fixture.
        const escrow = state().escrows[booking.escrowId!];
        if (!escrow) throw new Error("No encontramos el escrow de esta reserva.");
        const signer = openedBy.id === booking.passengerId ? escrow.roles.approver : escrow.roles.serviceProvider;
        const result = await services.disputes.open({
          escrowId: booking.escrowId!,
          openedBy: signer,
          reason,
          description,
          evidenceUrls,
        });
        onOpened(result.data.id);
        return result;
      },
    },
  ];
}

export function resolveDisputeSteps(disputeId: string, passengerAmount: number, driverAmount: number, note: string): TxStep[] {
  return [
    // El admin firma con la wallet de CityPooling (dispute resolver).
    ...ensureWalletStep(),
    {
      label: "Repartiendo los fondos del escrow",
      run: () => services.disputes.resolve({ disputeId, passengerAmount, driverAmount, note }),
    },
  ];
}

export function topUpSteps(user: User, amount: number, onCreated?: (transactionId: string) => void): TxStep[] {
  return [
    ...ensureWalletStep(),
    {
      label:
        servicesMode === "stellar"
          ? `Creando el link de pago de ${formatUsdc(amount)} en Cosmos Pay`
          : `Acreditando ${formatUsdc(amount)} con Cosmos Pay`,
      run: async () => {
        const result = await services.payments.topUp(getWalletAddress(user), amount);
        onCreated?.(result.data.id);
        return result;
      },
    },
  ];
}

export function withdrawSteps(user: User, amount: number): TxStep[] {
  return [
    ...ensureWalletStep(),
    { label: `Retirando ${formatUsdc(amount)}`, run: () => services.payments.withdraw(getWalletAddress(user), amount) },
  ];
}
