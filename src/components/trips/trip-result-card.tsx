import Link from "next/link";
import { CalendarDays } from "lucide-react";
import type { Community, Trip, User } from "@/domain/types";
import { weekdayWithDate } from "@/lib/dates";
import { formatUsdc, shortName } from "@/lib/format";
import { Avatar } from "@/components/ui/avatar";
import { RouteTimes } from "./route-times";

export function TripResultCard({
  trip,
  driver,
  community,
  seats,
}: {
  trip: Trip;
  driver: User;
  community: Community;
  seats: number;
}) {
  return (
    <Link href={`/viaje/${trip.id}`} className="block rounded-card bg-surface p-4 shadow-card/30 shadow-soft ring-1 ring-line transition-shadow hover:shadow-card">
      <div className="flex items-center gap-4">
        <Avatar user={driver} size={60} driverBadge />
        <div className="flex flex-col">
          <span className="text-xl font-semibold">{shortName(driver)}</span>
          {driver.isNewUser ? (
            <span className="text-peach">Nuevo usuario</span>
          ) : (
            <span className="text-ink-muted">
              ★ {driver.rating.toFixed(1)} · {driver.tripsCount} viajes
            </span>
          )}
        </div>
      </div>
      <p className="mt-4 flex items-center gap-2 font-semibold">
        <CalendarDays size={20} className="text-ink-muted" />
        {weekdayWithDate(trip.date)}
      </p>
      <div className="mt-3">
        <RouteTimes
          from={`${trip.origin.label}, ${trip.origin.locality}`}
          to={`${trip.destination.label}, ${trip.destination.locality}`}
          fromTime={trip.departureTime}
          toTime={trip.arrivalTime}
        />
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-line pt-3">
        <span className="rounded-button bg-surface px-3 py-1.5 text-sm shadow-soft ring-1 ring-line">{community.shortName}</span>
        <div className="flex flex-col items-end">
          <span className="text-xl font-semibold text-action">~ {formatUsdc(trip.pricePerSeat)}</span>
          <span className="text-xs text-ink-muted">
            {seats} {seats === 1 ? "lugar libre" : "lugares libres"}
          </span>
        </div>
      </div>
    </Link>
  );
}
