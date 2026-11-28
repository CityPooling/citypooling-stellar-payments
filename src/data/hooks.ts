"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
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

/** Cada cuánto se relee el saldo real en live mientras la pestaña está visible. */
const LIVE_BALANCE_POLL_MS = 15_000;

export type BalanceStatus = "disconnected" | "loading" | "ready" | "error";

export interface WalletBalance {
  /** undefined mientras no se conoce (sin wallet en live, o leyendo por primera vez). */
  balance: number | undefined;
  status: BalanceStatus;
  error?: string;
  refresh: () => void;
}

/**
 * Saldo de una dirección, leído desde la WalletService y guardado en el store.
 * En live trae el USDC real de Horizon: al montar, al volver a la pestaña y cada
 * 15 s mientras está visible (así una recarga de Cosmos Pay aparece sola). En
 * mock la WalletService lee del propio store.
 *
 * En live solo se consultan wallets conectadas: la dirección del fixture es
 * inventada y Horizon la rechaza. Sin wallet, el estado es "disconnected".
 */
export function useWalletBalance(address: string): WalletBalance {
  const live = servicesMode === "stellar";
  const connected = useDemoStore((s) =>
    Object.values(s.walletByUser).some((c) => c?.address === address),
  );
  const shouldFetch = !live || connected;
  const stored = useDemoStore((s) => s.balances[address]);
  // Resultado de la última lectura, atado a la dirección que se leyó: si cambia la
  // dirección, hasta que llegue la nueva lectura el estado es "loading".
  const [last, setLast] = useState<{ address: string; ok: boolean; error?: string } | null>(null);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick((t) => t + 1), []);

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
        setLast({ address, ok: true });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        setLast({ address, ok: false, error: err instanceof Error ? err.message : String(err) });
      });
    return () => {
      cancelled = true;
    };
  }, [address, shouldFetch, tick]);

  const status: BalanceStatus = !shouldFetch
    ? "disconnected"
    : last?.address !== address
      ? "loading"
      : last.ok
        ? "ready"
        : "error";
  const error = status === "error" ? last?.error : undefined;

  // Live: releer al volver a la pestaña y periódicamente mientras está visible.
  useEffect(() => {
    if (!live || !shouldFetch) return;
    const onVisible = () => {
      if (document.visibilityState === "visible") refresh();
    };
    window.addEventListener("focus", refresh);
    document.addEventListener("visibilitychange", onVisible);
    const id = window.setInterval(() => {
      if (document.visibilityState === "visible") refresh();
    }, LIVE_BALANCE_POLL_MS);
    return () => {
      window.removeEventListener("focus", refresh);
      document.removeEventListener("visibilitychange", onVisible);
      window.clearInterval(id);
    };
  }, [live, shouldFetch, refresh]);

  // Mientras haya un valor guardado lo seguimos mostrando, también si una relectura
  // falla: un error pasajero de Horizon no tiene que convertir el saldo en 0.
  const known = status === "ready" || (status !== "disconnected" && stored !== undefined);
  return { balance: known ? (stored ?? 0) : undefined, status, error, refresh };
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
