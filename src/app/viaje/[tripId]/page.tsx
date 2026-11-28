"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { BadgeCheck, MessageSquare, Route, Share2 } from "lucide-react";
import { RouteMap } from "@/components/map/route-map";
import { RouteTimes } from "@/components/trips/route-times";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/screen";
import { TopBar } from "@/components/ui/top-bar";
import { ReservationSheet } from "@/components/trips/reservation-sheet";
import { useTrip, useUsersById } from "@/data/hooks";
import { numericDate } from "@/lib/dates";
import { fullName } from "@/lib/format";

export default function PropuestaViajePage() {
  const { tripId } = useParams<{ tripId: string }>();
  const trip = useTrip(tripId);
  const usersById = useUsersById();
  const [sheetOpen, setSheetOpen] = useState(false);

  if (!trip) {
    return (
      <>
        <TopBar title="Propuesta de viaje" />
        <EmptyState icon={<Route size={48} />} title="No encontramos este viaje" />
      </>
    );
  }

  const driver = usersById.get(trip.driverId)!;

  return (
    <>
      <TopBar title="Propuesta de viaje" right={<Share2 size={24} className="text-selected" />} />
      <main className="flex flex-1 flex-col overflow-y-auto">
        <RouteMap path={trip.path} className="h-[340px] shrink-0" />
        <section className="flex items-start gap-4 border-b border-line px-4 py-4">
          <Avatar user={driver} size={64} driverBadge />
          <div className="flex flex-1 flex-col">
            <span className="text-xl font-semibold">{fullName(driver)}</span>
            {driver.vehicle && (
              <span className="text-ink-muted">
                {driver.vehicle.model} {driver.vehicle.color}
              </span>
            )}
            {driver.isNewUser ? (
              <span className="text-peach">Nuevo usuario</span>
            ) : (
              <span>
                <span className="text-warning">★</span> {driver.rating.toFixed(1)}{" "}
                <span className="text-sm text-ink-muted">({driver.tripsCount} viajes)</span>
              </span>
            )}
          </div>
          {driver.identityValidated ? (
            <span className="flex items-center gap-1 text-info">
              <BadgeCheck size={20} className="fill-info text-white" /> Validado
            </span>
          ) : (
            <span className="text-sm text-ink-muted">Sin DNI validado</span>
          )}
        </section>
        <section className="flex flex-col gap-4 px-4 py-5">
          <h2 className="flex items-center gap-2 text-xl font-semibold">
            <Route size={24} /> Detalles del viaje <span className="font-normal text-ink-muted">{numericDate(trip.date)}</span>
          </h2>
          <RouteTimes
            variant="icons"
            from={trip.origin.label}
            to={trip.destination.label}
            fromTime={trip.departureTime}
            toTime={trip.arrivalTime}
          />
        </section>
      </main>
      <footer className="flex shrink-0 gap-3 bg-surface px-4 pt-2 pb-4">
        <Button variant="ghost" className="!w-auto px-6" disabled title="El chat no forma parte de la demo">
          <MessageSquare size={20} /> Chat
        </Button>
        <Button onClick={() => setSheetOpen(true)}>Sumarse al viaje</Button>
      </footer>
      {sheetOpen && <ReservationSheet trip={trip} driver={driver} onClose={() => setSheetOpen(false)} />}
    </>
  );
}
