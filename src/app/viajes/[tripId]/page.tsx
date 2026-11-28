"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { ArrowRight, Car, CircleCheck, Route, UserRound } from "lucide-react";
import { EscrowBadge } from "@/components/escrow/escrow-status";
import { TxProgress, type TxFlow } from "@/components/tx/tx-progress";
import { Avatar } from "@/components/ui/avatar";
import { Button, ButtonLink } from "@/components/ui/button";
import { Money } from "@/components/ui/money";
import { Card, EmptyState } from "@/components/ui/screen";
import { TopBar } from "@/components/ui/top-bar";
import { acceptBooking, refundBookingSteps, refundNeedsDispute, startTripSteps } from "@/data/actions";
import { useTrip, useUsersById } from "@/data/hooks";
import type { Booking } from "@/domain/types";
import { weekdayShort } from "@/lib/dates";
import { fullName } from "@/lib/format";
import { useDemoStore } from "@/store/demo-store";

const TRIP_STATUS = { publicado: "Publicado", en_curso: "En curso", finalizado: "Finalizado", cancelado: "Cancelado" };

export default function DriverTripPage() {
  const { tripId } = useParams<{ tripId: string }>();
  const router = useRouter();
  const trip = useTrip(tripId);
  const usersById = useUsersById();
  const bookings = useDemoStore((s) => s.bookings);
  const escrows = useDemoStore((s) => s.escrows);
  const disputes = useDemoStore((s) => s.disputes);
  const [flow, setFlow] = useState<TxFlow | null>(null);

  if (!trip) {
    return (
      <>
        <TopBar title="Viaje" />
        <EmptyState icon={<Route size={48} />} title="No encontramos este viaje" />
      </>
    );
  }

  const driver = usersById.get(trip.driverId)!;
  const tripBookings = bookings.filter((b) => b.tripId === trip.id && b.status !== "cancelada");
  const accepted = tripBookings.filter((b) => ["aceptada", "en_curso", "completada"].includes(b.status));
  const pending = tripBookings.filter((b) => b.status === "pendiente");

  function reject(booking: Booking) {
    setFlow({
      title: "Rechazando la petición",
      steps: refundBookingSteps(booking, "rechazada"),
      successTitle: "Petición rechazada",
      successMessage: refundNeedsDispute(booking)
        ? "Se pidió el reembolso: CityPooling lo resuelve desde el panel y los fondos vuelven al pasajero."
        : "Los fondos volvieron a la wallet del pasajero.",
    });
  }

  function start() {
    const viaDispute = pending.some(refundNeedsDispute);
    setFlow({
      title: "Empezando el viaje",
      steps: startTripSteps(trip!),
      successTitle: "¡Buen viaje!",
      successMessage:
        pending.length === 0
          ? undefined
          : viaDispute
            ? "Las peticiones sin responder se rechazaron y se pidió su reembolso a CityPooling."
            : "Las peticiones sin responder se rechazaron y se reembolsaron.",
      continueLabel: "Ver viaje en curso",
      onSuccess: () => router.push(`/viaje-activo/${trip!.id}`),
    });
  }

  return (
    <>
      <TopBar
        title={weekdayShort(trip.date)}
        backHref="/viajes"
        right={<span className="rounded-full bg-surface px-3 py-1.5 text-sm text-ink-muted shadow-soft ring-1 ring-line">{TRIP_STATUS[trip.status]}</span>}
      />
      <main className="flex flex-1 flex-col gap-4 overflow-y-auto bg-canvas px-4 py-4">
        <Card className="flex items-center justify-between text-center">
          <div className="flex-1">
            <p className="text-lg">{trip.origin.label}</p>
            <p className="text-ink-muted">{trip.departureTime}</p>
          </div>
          <ArrowRight size={24} />
          <div className="flex-1">
            <p className="text-lg">{trip.destination.label}</p>
            <p className="text-ink-muted">{trip.arrivalTime}</p>
          </div>
        </Card>

        <Card>
          <Car size={26} className="text-secondary" />
          <div className="mt-2 flex items-center gap-4">
            <Avatar user={driver} size={64} />
            <div className="flex-1">
              <p className="text-lg">{fullName(driver)}</p>
              <p className="text-ink-muted">
                {driver.rating.toFixed(1)} <span className="text-warning">★</span>
              </p>
            </div>
            {driver.vehicle && (
              <div className="text-right">
                <p>
                  {driver.vehicle.model} {driver.vehicle.color}
                </p>
                <p className="text-ink-muted">{driver.vehicle.plate}</p>
              </div>
            )}
          </div>
        </Card>

        <Card className="flex flex-col gap-5">
          <UserRound size={26} className="text-secondary" />
          {tripBookings.length === 0 && <p className="text-ink-muted">Todavía no hay pasajeros en este viaje.</p>}
          {tripBookings.map((booking) => {
            const passenger = usersById.get(booking.passengerId)!;
            const escrow = booking.escrowId ? escrows[booking.escrowId] : undefined;
            const dispute = escrow ? Object.values(disputes).find((d) => d.escrowId === escrow.id) : undefined;
            return (
              <div key={booking.id} className="flex flex-col gap-3 border-b border-line pb-4 last:border-0 last:pb-0">
                <div className="flex items-center gap-4">
                  <Avatar user={passenger} size={56} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-lg">{fullName(passenger)}</p>
                    <p className="text-ink-muted">
                      {passenger.rating.toFixed(1)} <span className="text-warning">★</span>
                    </p>
                    {escrow && (
                      <div className="mt-1">
                        <EscrowBadge status={escrow.status} />
                      </div>
                    )}
                  </div>
                  <Money amount={booking.tripCost} className="text-lg text-action" />
                </div>
                {booking.status === "pendiente" && (
                  <div className="flex gap-3">
                    <Button variant="danger" onClick={() => reject(booking)}>
                      Rechazar
                    </Button>
                    <Button onClick={() => acceptBooking(booking.id)}>Aceptar</Button>
                  </div>
                )}
                {booking.status === "aceptada" && (
                  <span className="flex items-center justify-center gap-2 rounded-full border-2 border-action py-2 text-lg font-medium text-action">
                    <CircleCheck size={22} className="fill-action text-white" /> Aceptado
                  </span>
                )}
                {booking.status === "rechazada" && <p className="text-center text-ink-muted">Rechazado · fondos devueltos</p>}
                {escrow?.status === "completado" && (
                  <div className="flex items-center justify-between rounded-button bg-cream p-3 text-sm">
                    <span>Esperando que {passenger.firstName} confirme el viaje.</span>
                    <Link href={`/disputas/nueva?booking=${booking.id}`} className="font-medium text-error">
                      Reportar
                    </Link>
                  </div>
                )}
                {dispute && (
                  <Link href={`/disputas/${dispute.id}`} className="text-sm font-medium text-error">
                    Ver disputa →
                  </Link>
                )}
              </div>
            );
          })}
        </Card>
      </main>
      <footer className="shrink-0 border-t border-line bg-surface px-4 pt-3 pb-4">
        {trip.status === "publicado" && (
          <Button onClick={start} disabled={accepted.length === 0}>
            {accepted.length === 0 ? "Aceptá al menos un pasajero" : "Empezar viaje"}
          </Button>
        )}
        {trip.status === "en_curso" && <ButtonLink href={`/viaje-activo/${trip.id}`}>Ver viaje en curso</ButtonLink>}
        {trip.status === "finalizado" && (
          <p className="py-3 text-center text-lg text-ink-muted">Viaje finalizado</p>
        )}
      </footer>
      <TxProgress flow={flow} onClose={() => setFlow(null)} />
    </>
  );
}
