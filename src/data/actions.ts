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
  return [{ label: "Conectando tu wallet Stellar", run: async () => void (await services.wallet.connect()) }];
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
        // Se resuelven acá (no al armar los pasos) porque el paso anterior puede
        // haber recién conectado la wallet del pasajero.
        const result = await services.escrow.create({
          booking,
          passengerAddress: getWalletAddress(passenger),
          driverAddress: getWalletAddress(driver),
        });
        escrowId = result.data.id;
        return result;
      },
    },
    {
      label: `Depositando ${formatUsdc(quote.total)} en el escrow`,
      run: () => services.escrow.fund(escrowId!),
    },
  ];
  return { steps, bookingId: booking.id };
}

export function acceptBooking(bookingId: string): void {
  state().updateBooking(bookingId, { status: "aceptada" });
}

export function refundBookingSteps(booking: Booking, finalStatus: "rechazada" | "cancelada"): TxStep[] {
  return [
    {
      label: "Devolviendo los fondos del escrow al pasajero",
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
  return [
    ...pending.flatMap((b) => refundBookingSteps(b, "rechazada")),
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
  const riding = state().bookings.filter((b) => b.tripId === trip.id && b.status === "en_curso");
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
    {
      label: "Abriendo la disputa y congelando el escrow",
      run: async () => {
        const result = await services.disputes.open({
          escrowId: booking.escrowId!,
          openedBy: getWalletAddress(openedBy),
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
    {
      label: "Repartiendo los fondos del escrow",
      run: () => services.disputes.resolve({ disputeId, passengerAmount, driverAmount, note }),
    },
  ];
}

export function topUpSteps(user: User, amount: number): TxStep[] {
  return [
    ...ensureWalletStep(),
    {
      label:
        servicesMode === "stellar"
          ? `Creando el link de pago de ${formatUsdc(amount)} en Cosmos Pay`
          : `Acreditando ${formatUsdc(amount)} con Cosmos Pay`,
      run: () => services.payments.topUp(getWalletAddress(user), amount),
    },
  ];
}

export function withdrawSteps(user: User, amount: number): TxStep[] {
  return [
    ...ensureWalletStep(),
    { label: `Retirando ${formatUsdc(amount)}`, run: () => services.payments.withdraw(getWalletAddress(user), amount) },
  ];
}
