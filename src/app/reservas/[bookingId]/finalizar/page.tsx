"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Route, Star } from "lucide-react";
import { TxProgress, type TxFlow } from "@/components/tx/tx-progress";
import { Avatar } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Money } from "@/components/ui/money";
import { EmptyState } from "@/components/ui/screen";
import { TopBar } from "@/components/ui/top-bar";
import { confirmTripSteps } from "@/data/actions";
import { useBooking, useEscrow, useTrip, useUsersById } from "@/data/hooks";

const TAGS = ["Puntual", "Buena onda", "Manejo seguro", "Auto limpio", "Buena música"];

export default function FinalizarReservaPage() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const router = useRouter();
  const booking = useBooking(bookingId);
  const trip = useTrip(booking?.tripId ?? "");
  const escrow = useEscrow(booking?.escrowId);
  const usersById = useUsersById();
  const [rating, setRating] = useState(5);
  const [tags, setTags] = useState<string[]>([]);
  const [flow, setFlow] = useState<TxFlow | null>(null);

  if (!booking || !trip || !escrow) {
    return (
      <>
        <TopBar title="Fin del viaje" />
        <EmptyState icon={<Route size={48} />} title="No encontramos esta reserva" />
      </>
    );
  }

  const driver = usersById.get(trip.driverId)!;
  const canConfirm = escrow.status === "completado";

  function confirm() {
    setFlow({
      title: "Confirmando el viaje",
      steps: confirmTripSteps(booking!),
      successTitle: "¡Gracias por viajar!",
      successMessage: `Le liberamos el pago a ${driver.firstName} desde el escrow.`,
      continueLabel: "Volver a la reserva",
      onSuccess: () => router.push(`/reservas/${booking!.id}`),
    });
  }

  return (
    <>
      <TopBar title="Fin del viaje" />
      <main className="flex flex-1 flex-col items-center gap-6 overflow-y-auto px-5 py-6 text-center">
        <Avatar user={driver} size={96} driverBadge />
        <div>
          <h2 className="text-[26px] font-bold">¿Cómo estuvo tu viaje con {driver.firstName}?</h2>
          <p className="mt-1 text-ink-muted">
            {trip.origin.label} → {trip.destination.label}
          </p>
        </div>
        <div className="flex gap-2">
          {[1, 2, 3, 4, 5].map((n) => (
            <button key={n} onClick={() => setRating(n)} aria-label={`${n} estrellas`}>
              <Star size={40} className={n <= rating ? "fill-warning text-warning" : "text-line"} />
            </button>
          ))}
        </div>
        <div className="flex flex-wrap justify-center gap-2">
          {TAGS.map((tag) => {
            const active = tags.includes(tag);
            return (
              <button
                key={tag}
                onClick={() => setTags((t) => (active ? t.filter((x) => x !== tag) : [...t, tag]))}
                className={`rounded-full border-2 px-4 py-2 ${active ? "border-selected bg-selected-fill text-selected" : "border-line text-ink-muted"}`}
              >
                {tag}
              </button>
            );
          })}
        </div>
        <div className="w-full rounded-card bg-canvas p-4 text-left">
          <div className="flex items-center justify-between">
            <span>Se le paga a {driver.firstName}</span>
            <Money amount={escrow.amount - escrow.platformFee} className="font-semibold text-action" />
          </div>
          <div className="mt-2 flex items-center justify-between text-sm text-ink-muted">
            <span>Comisión CityPooling</span>
            <Money amount={escrow.platformFee} showArs={false} />
          </div>
        </div>
      </main>
      <footer className="flex shrink-0 flex-col gap-2 border-t border-line bg-surface px-4 pt-3 pb-4">
        <Button onClick={confirm} disabled={!canConfirm}>
          {canConfirm ? "Confirmar y liberar pago" : "Este viaje ya no espera confirmación"}
        </Button>
        <Link href={`/disputas/nueva?booking=${booking.id}`} className="py-2 text-center font-medium text-error">
          Tuve un problema
        </Link>
      </footer>
      <TxProgress flow={flow} onClose={() => setFlow(null)} />
    </>
  );
}
