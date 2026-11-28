"use client";

import { useMemo } from "react";
import type { Booking, Escrow, Trip, User } from "@/domain/types";
import { selectCurrentUser, useDemoStore } from "@/store/demo-store";

const ACTIVE_BOOKING: Booking["status"][] = ["pendiente", "aceptada", "en_curso", "completada"];
const HELD_STATUSES: Escrow["status"][] = ["fondeado", "completado", "aprobado", "en_disputa"];

export function useCurrentUser(): User {
  return useDemoStore(selectCurrentUser);
}

export function useUsersById(): Map<string, User> {
  const users = useDemoStore((s) => s.users);
  return useMemo(() => new Map(users.map((u) => [u.id, u])), [users]);
}

export function useTrip(id: string): Trip | undefined {
  return useDemoStore((s) => s.trips.find((t) => t.id === id));
}

export function useBooking(id: string): Booking | undefined {
  return useDemoStore((s) => s.bookings.find((b) => b.id === id));
}

export function useEscrow(id: string | undefined): Escrow | undefined {
  return useDemoStore((s) => (id ? s.escrows[id] : undefined));
}

export function useBalance(address: string): number {
  return useDemoStore((s) => s.balances[address] ?? 0);
}

export function activeBookingsForTrip(bookings: Booking[], tripId: string): Booking[] {
  return bookings.filter((b) => b.tripId === tripId && ACTIVE_BOOKING.includes(b.status));
}

export function seatsLeft(trip: Trip, bookings: Booking[]): number {
  return trip.seatsTotal - activeBookingsForTrip(bookings, trip.id).length;
}

export function isHeld(escrow: Escrow): boolean {
  return HELD_STATUSES.includes(escrow.status);
}

/** Lo que el usuario tiene depositado en escrows sin liberar (como pasajero). */
export function heldAsPassenger(escrows: Record<string, Escrow>, address: string): number {
  return Object.values(escrows)
    .filter((e) => e.roles.approver === address && isHeld(e))
    .reduce((sum, e) => sum + e.amount, 0);
}

/** Lo que el conductor va a cobrar de escrows fondeados y sin liberar. */
export function pendingAsDriver(escrows: Record<string, Escrow>, address: string): number {
  return Object.values(escrows)
    .filter((e) => e.roles.receiver === address && isHeld(e))
    .reduce((sum, e) => sum + e.amount - e.platformFee, 0);
}
