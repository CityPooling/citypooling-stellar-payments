"use client";

import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Flag, LogOut, PersonStanding, Play, Route } from "lucide-react";
import { RouteMap } from "@/components/map/route-map";
import { TxProgress, type TxFlow } from "@/components/tx/tx-progress";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/screen";
import { TopBar } from "@/components/ui/top-bar";
import { finishTripSteps } from "@/data/actions";
import { useCurrentUser, useTrip, useUsersById } from "@/data/hooks";
import type { User } from "@/domain/types";
import { weekdayShort } from "@/lib/dates";
import { fullName } from "@/lib/format";
import { useDemoStore } from "@/store/demo-store";

interface Stop {
  time: string;
  kind: "inicio" | "subida" | "bajada" | "fin";
  label: string;
  user?: User;
}

const ICONS = { inicio: Play, subida: PersonStanding, bajada: LogOut, fin: Flag };

export default function ViajeActivoPage() {
  const { tripId } = useParams<{ tripId: string }>();
  const router = useRouter();
  const trip = useTrip(tripId);
  const me = useCurrentUser();
  const usersById = useUsersById();
  const bookings = useDemoStore((s) => s.bookings);
  const [flow, setFlow] = useState<TxFlow | null>(null);

  if (!trip) {
    return (
      <>
        <TopBar title="Viaje en curso" />
        <EmptyState icon={<Route size={48} />} title="No encontramos este viaje" />
      </>
    );
  }

  const riders = bookings.filter((b) => b.tripId === trip.id && ["en_curso", "completada"].includes(b.status));
  const stops: Stop[] = [
    { time: trip.departureTime, kind: "inicio" as const, label: trip.origin.label },
    ...riders.map<Stop>((b) => ({ time: b.pickupTime, kind: "subida", label: b.pickup.label, user: usersById.get(b.passengerId) })),
    ...riders.map<Stop>((b) => ({ time: b.dropoffTime, kind: "bajada", label: b.dropoff.label, user: usersById.get(b.passengerId) })),
    { time: trip.arrivalTime, kind: "fin" as const, label: trip.destination.label },
  ].sort((a, b) => a.time.localeCompare(b.time));

  const isDriver = me.id === trip.driverId;
  const myBooking = bookings.find((b) => b.tripId === trip.id && b.passengerId === me.id);

  function finish() {
    setFlow({
      title: "Finalizando el viaje",
      steps: finishTripSteps(trip!, usersById),
      successTitle: "Viaje finalizado",
      successMessage: "Tus pasajeros tienen que confirmar el viaje para liberar el pago del escrow.",
      continueLabel: "Ver resumen",
      onSuccess: () => router.push(`/viajes/${trip!.id}`),
    });
  }

  return (
    <>
      <TopBar
        title={weekdayShort(trip.date)}
        right={
          <span className="rounded-full bg-bg-green px-3 py-1.5 text-sm font-medium text-action">
            {trip.status === "en_curso" ? "En curso" : "Finalizado"}
          </span>
        }
      />
      <main className="flex flex-1 flex-col overflow-y-auto bg-canvas">
        <RouteMap path={trip.path} className="h-56 shrink-0" />
        <section className="m-4 rounded-card bg-surface p-4 shadow-soft">
          <Route size={26} />
          <ol className="mt-3 flex flex-col">
            {stops.map((stop, i) => {
              const Icon = ICONS[stop.kind];
              return (
                <li key={`${stop.kind}-${stop.time}-${i}`} className="grid grid-cols-[3.5rem_2.75rem_1fr] items-stretch gap-x-2">
                  <span className="pt-3 text-lg text-ink-muted">{stop.time}</span>
                  <span className="flex flex-col items-center">
                    <span className="mt-2 flex h-10 w-10 items-center justify-center rounded-full border-2 border-action bg-surface">
                      <Icon size={18} className={stop.kind === "fin" ? "fill-action text-action" : "text-ink"} />
                    </span>
                    {i < stops.length - 1 && <span className="w-0.5 flex-1 bg-selected" />}
                  </span>
                  <div className="my-1.5 flex min-w-0 items-center gap-3 rounded-button bg-surface px-3 py-2 shadow-soft ring-1 ring-line">
                    {stop.user && <Avatar user={stop.user} size={40} />}
                    <div className="min-w-0">
                      {stop.user && <p className="truncate">{fullName(stop.user)}</p>}
                      <p className={`truncate ${stop.user ? "" : "text-ink-muted"}`}>{stop.label}</p>
                    </div>
                  </div>
                </li>
              );
            })}
          </ol>
        </section>
      </main>
      <footer className="shrink-0 border-t border-line bg-surface px-4 pt-3 pb-4">
        {isDriver && trip.status === "en_curso" && <Button onClick={finish}>Finalizar viaje</Button>}
        {!isDriver && trip.status === "en_curso" && (
          <p className="py-2 text-center text-ink-muted">Cuando lleguen, el conductor finaliza el viaje y vas a poder confirmarlo.</p>
        )}
        {trip.status === "finalizado" && (
          <Button onClick={() => router.push(isDriver ? `/viajes/${trip.id}` : `/reservas/${myBooking?.id}`)}>
            Ver resumen
          </Button>
        )}
      </footer>
      <TxProgress flow={flow} onClose={() => setFlow(null)} />
    </>
  );
}
