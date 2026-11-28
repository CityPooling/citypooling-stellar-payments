"use client";

import { useMemo } from "react";
import type { Booking, Escrow, Trip, User } from "@/domain/types";
import { relativeDay, dayDiff } from "@/lib/dates";
import { useDemoStore } from "@/store/demo-store";
import { EscrowBadge } from "@/components/escrow/escrow-status";
import { DayHeader, TripListCard } from "./trip-list-card";

export interface MyTripItem {
  key: string;
  href: string;
  trip: Trip;
  booking?: Booking;
  escrow?: Escrow;
  pendingRequests: number;
  done: boolean;
}

const BOOKING_LABEL: Record<Booking["status"], string> = {
  pendiente: "Pendiente",
  aceptada: "Aceptada",
  rechazada: "Rechazada",
  cancelada: "Cancelada",
  en_curso: "En curso",
  completada: "Completada",
};

export function useMyTrips(user: User, role: "conductor" | "pasajero"): MyTripItem[] {
  const trips = useDemoStore((s) => s.trips);
  const bookings = useDemoStore((s) => s.bookings);
  const escrows = useDemoStore((s) => s.escrows);

  return useMemo(() => {
    if (role === "conductor") {
      return trips
        .filter((t) => t.driverId === user.id)
        .map((trip) => ({
          key: trip.id,
          href: `/viajes/${trip.id}`,
          trip,
          pendingRequests: bookings.filter((b) => b.tripId === trip.id && b.status === "pendiente").length,
          done: trip.status === "finalizado" || trip.status === "cancelado",
        }));
    }
    return bookings
      .filter((b) => b.passengerId === user.id)
      .map((booking) => {
        const trip = trips.find((t) => t.id === booking.tripId)!;
        const escrow = booking.escrowId ? escrows[booking.escrowId] : undefined;
        const settled = !escrow || ["liberado", "reembolsado", "resuelto"].includes(escrow.status);
        return {
          key: booking.id,
          href: `/reservas/${booking.id}`,
          trip,
          booking,
          escrow,
          pendingRequests: 0,
          done: settled || ["rechazada", "cancelada"].includes(booking.status),
        };
      });
  }, [role, trips, bookings, escrows, user.id]);
}

function sortByDate(items: MyTripItem[], desc = false): MyTripItem[] {
  return [...items].sort((a, b) => {
    const cmp = (a.trip.date + a.trip.departureTime).localeCompare(b.trip.date + b.trip.departureTime);
    return desc ? -cmp : cmp;
  });
}

export function MyTripsList({ items, role }: { items: MyTripItem[]; role: "conductor" | "pasajero" }) {
  const groups = new Map<string, MyTripItem[]>();
  for (const item of items) {
    const list = groups.get(item.trip.date) ?? [];
    list.push(item);
    groups.set(item.trip.date, list);
  }

  return (
    <div className="flex flex-col gap-4">
      {[...groups.entries()].map(([date, list]) => (
        <div key={date} className="flex flex-col gap-3">
          <DayHeader label={relativeDay(date)} highlight={dayDiff(date) >= 0 && dayDiff(date) <= 1} />
          {list.map((item) => (
            <TripListCard
              key={item.key}
              href={item.href}
              trip={item.trip}
              role={role}
              status={<ItemStatus item={item} />}
              cta={ctaFor(item, role)}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

function ItemStatus({ item }: { item: MyTripItem }) {
  if (item.escrow) return <EscrowBadge status={item.escrow.status} />;
  if (item.booking) return <span className="text-sm text-ink-muted">{BOOKING_LABEL[item.booking.status]}</span>;
  if (item.pendingRequests > 0)
    return (
      <span className="rounded-full bg-selected px-3 py-1 text-xs font-semibold text-white">
        {item.pendingRequests} {item.pendingRequests === 1 ? "petición" : "peticiones"}
      </span>
    );
  if (item.trip.status === "en_curso") return <span className="text-sm font-semibold text-success">En curso</span>;
  if (item.trip.status === "finalizado") return <span className="text-sm text-ink-muted">Finalizado</span>;
  return null;
}

function ctaFor(item: MyTripItem, role: "conductor" | "pasajero"): string | undefined {
  if (role === "conductor") {
    if (item.trip.status === "en_curso") return "Ver viaje en curso";
    if (item.pendingRequests > 0) return "Revisar peticiones";
    if (item.trip.status === "publicado") return "Ver pasajeros";
    return undefined;
  }
  if (item.escrow?.status === "completado") return "Confirmar viaje";
  if (item.trip.status === "en_curso") return "Ver viaje en curso";
  return undefined;
}

export function splitUpcoming(items: MyTripItem[]) {
  return {
    upcoming: sortByDate(items.filter((i) => !i.done)),
    history: sortByDate(items.filter((i) => i.done), true),
  };
}
