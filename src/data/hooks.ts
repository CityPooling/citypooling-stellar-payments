"use client";

import { useEffect, useMemo } from "react";
import type { Booking, Escrow, Trip, User } from "@/domain/types";
import { services, servicesMode } from "@/services";
import { selectCurrentUser, selectWalletAddress, useDemoStore } from "@/store/demo-store";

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

/** Dirección con la que opera el usuario (wallet conectada o, si no hay, la del fixture). */
export function useWalletAddress(user: User): string {
  return useDemoStore((s) => selectWalletAddress(s, user));
}

/**
 * Saldo de una dirección, refrescado desde la WalletService al montar y cuando
 * cambia la dirección. En testnet trae el saldo USDC real de Horizon y lo deja en
 * el store; en mock la WalletService lee del propio store, así que no cambia nada.
 */
export function useWalletBalance(address: string): number {
  // En live solo consultamos cuentas reales (wallets conectadas): la dirección
  // del fixture es inventada y Horizon la rechaza.
  const connected = useDemoStore((s) =>
    Object.values(s.walletByUser).some((c) => c?.address === address),
  );
  const shouldFetch = servicesMode === "mock" || connected;
  useEffect(() => {
    if (!shouldFetch) return;
    let cancelled = false;
    services.wallet
      .getBalance(address)
      .then((balance) => {
        if (cancelled) return;
        useDemoStore.setState((s) =>
          s.balances[address] === balance ? s : { balances: { ...s.balances, [address]: balance } },
        );
      })
      .catch((err) => console.warn("[wallet] no se pudo leer el saldo", err));
    return () => {
      cancelled = true;
    };
  }, [address, shouldFetch]);
  return useBalance(address);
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
