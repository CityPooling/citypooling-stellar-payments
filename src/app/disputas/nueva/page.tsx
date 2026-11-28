"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useRef, useState } from "react";
import { Camera, Lock, Scale, X } from "lucide-react";
import { DRIVER_REASONS, PASSENGER_REASONS, REASON_LABEL } from "@/components/disputes/labels";
import { TxProgress, type TxFlow } from "@/components/tx/tx-progress";
import { Button } from "@/components/ui/button";
import { Money } from "@/components/ui/money";
import { EmptyState, Screen } from "@/components/ui/screen";
import { openDisputeSteps } from "@/data/actions";
import { useBooking, useCurrentUser, useEscrow, useTrip, useUsersById } from "@/data/hooks";
import type { DisputeReason } from "@/domain/types";
import { shortName } from "@/lib/format";

export default function NuevaDisputaPage() {
  return (
    <Suspense>
      <NuevaDisputa />
    </Suspense>
  );
}

function NuevaDisputa() {
  const router = useRouter();
  const bookingId = useSearchParams().get("booking") ?? "";
  const me = useCurrentUser();
  const booking = useBooking(bookingId);
  const trip = useTrip(booking?.tripId ?? "");
  const escrow = useEscrow(booking?.escrowId);
  const usersById = useUsersById();
  const [reason, setReason] = useState<DisputeReason | null>(null);
  const [description, setDescription] = useState("");
  const [evidence, setEvidence] = useState<string[]>([]);
  const [flow, setFlow] = useState<TxFlow | null>(null);
  const openedId = useRef("");

  if (!booking || !trip || !escrow) {
    return (
      <Screen title="Tuve un problema">
        <EmptyState icon={<Scale size={48} />} title="No encontramos la reserva" />
      </Screen>
    );
  }

  const isDriver = me.id === trip.driverId;
  const counterpart = usersById.get(isDriver ? booking.passengerId : trip.driverId)!;
  const reasons = isDriver ? DRIVER_REASONS : PASSENGER_REASONS;
  const canOpen = ["fondeado", "completado", "aprobado"].includes(escrow.status);

  function submit() {
    setFlow({
      title: "Abriendo la disputa",
      steps: openDisputeSteps(booking!, me, reason!, description.trim(), evidence, (id) => (openedId.current = id)),
      successTitle: "Disputa abierta",
      successMessage: "Los fondos quedaron congelados en el escrow. CityPooling va a revisar el caso y decidir cómo repartirlos.",
      continueLabel: "Ver estado de la disputa",
      onSuccess: () => router.replace(`/disputas/${openedId.current}`),
    });
  }

  return (
    <>
      <Screen
        title="Tuve un problema"
        className="flex flex-col gap-5 px-4 py-5"
        footer={
          <Button onClick={submit} disabled={!reason || !canOpen}>
            Abrir disputa
          </Button>
        }
      >
        <div className="flex items-start gap-3 rounded-card bg-cream p-4">
          <Lock size={20} className="mt-0.5 shrink-0 text-selected" />
          <div>
            <p>
              Al abrir una disputa, los fondos del viaje con {shortName(counterpart)} quedan congelados en el escrow hasta que CityPooling
              resuelva.
            </p>
            <div className="mt-2 flex items-center justify-between">
              <span className="text-ink-muted">Monto en escrow</span>
              <Money amount={escrow.amount} className="font-semibold" />
            </div>
          </div>
        </div>
        {!canOpen && <p className="text-error">Este escrow ya no admite disputas.</p>}

        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-lg font-semibold">¿Qué pasó?</legend>
          {reasons.map((r) => (
            <label
              key={r}
              className={`flex cursor-pointer items-center gap-3 rounded-button border-2 px-4 py-3 ${
                reason === r ? "border-selected bg-selected-fill" : "border-line"
              }`}
            >
              <input type="radio" name="reason" checked={reason === r} onChange={() => setReason(r)} className="accent-[var(--cp-selected)]" />
              {REASON_LABEL[r]}
            </label>
          ))}
        </fieldset>

        <label className="flex flex-col gap-2">
          <span className="text-lg font-semibold">Contanos más</span>
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            rows={4}
            placeholder="Qué pasó, dónde y a qué hora"
            className="rounded-button border border-line p-3 outline-none focus:border-selected"
          />
        </label>

        <div className="flex flex-col gap-2">
          <span className="text-lg font-semibold">Evidencia</span>
          <div className="flex flex-wrap gap-2">
            {evidence.map((name) => (
              <span key={name} className="flex items-center gap-2 rounded-full bg-canvas px-3 py-1.5 text-sm">
                {name}
                <button onClick={() => setEvidence((e) => e.filter((x) => x !== name))} aria-label={`Quitar ${name}`}>
                  <X size={14} />
                </button>
              </span>
            ))}
            <button
              onClick={() => setEvidence((e) => [...e, `captura-${e.length + 1}.jpg`])}
              className="flex items-center gap-2 rounded-full border-2 border-dashed border-line px-4 py-1.5 text-ink-muted"
            >
              <Camera size={16} /> Adjuntar foto
            </button>
          </div>
        </div>
      </Screen>
      <TxProgress flow={flow} onClose={() => setFlow(null)} />
    </>
  );
}
