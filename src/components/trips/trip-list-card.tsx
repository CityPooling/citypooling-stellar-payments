import Link from "next/link";
import { CalendarDays, Car, ChevronRight, User as UserIcon } from "lucide-react";
import type { ReactNode } from "react";
import type { Trip } from "@/domain/types";
import { RouteTimes } from "./route-times";

export function TripListCard({
  href,
  trip,
  role,
  status,
  cta,
}: {
  href: string;
  trip: Trip;
  role: "conductor" | "pasajero";
  status?: ReactNode;
  cta?: string;
}) {
  return (
    <Link href={href} className="block rounded-card border border-alternate bg-surface p-4">
      <div className="flex flex-wrap items-center gap-2">
        <span className="flex items-center gap-2 rounded-full bg-bg-gray px-3 py-1.5 text-sm tracking-wide text-ink-muted uppercase">
          {role === "conductor" ? <Car size={18} /> : <UserIcon size={18} />}
          {trip.type === "rutina" ? "Rutina" : "Viaje único"}
        </span>
        <span className="rounded-full bg-bg-gray px-3 py-1.5 text-sm tracking-wide text-ink-muted uppercase">{trip.direction}</span>
        <span className="ml-auto">{status}</span>
      </div>
      <div className="mt-4">
        <RouteTimes
          from={`${trip.origin.label} - ${trip.origin.locality}`}
          to={`${trip.destination.label} - ${trip.destination.locality}`}
          fromTime={trip.departureTime}
          toTime={trip.arrivalTime}
        />
      </div>
      {cta && (
        <p className="mt-3 flex items-center justify-end gap-1 text-lg font-medium text-action">
          {cta} <ChevronRight size={20} />
        </p>
      )}
    </Link>
  );
}

export function DayHeader({ label, highlight = false }: { label: string; highlight?: boolean }) {
  return (
    <div
      className={`flex items-center gap-4 rounded-card px-4 py-3 ${
        highlight ? "bg-gradient-to-r from-bg-blue to-transparent" : "bg-gradient-to-r from-bg-gray to-transparent"
      }`}
    >
      <span
        className={`flex h-11 w-11 items-center justify-center rounded-button text-white ${highlight ? "bg-info" : "bg-icon"}`}
      >
        <CalendarDays size={22} />
      </span>
      <span className="text-xl font-semibold">{label}</span>
    </div>
  );
}
