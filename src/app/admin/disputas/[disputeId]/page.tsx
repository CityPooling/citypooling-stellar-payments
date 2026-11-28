"use client";

import { useParams } from "next/navigation";
import { useState } from "react";
import { Scale } from "lucide-react";
import { DisputeDetails } from "@/components/disputes/dispute-summary";
import { useDisputeContext } from "@/components/disputes/use-dispute";
import { EscrowTimeline } from "@/components/escrow/escrow-status";
import { TxProgress, type TxFlow } from "@/components/tx/tx-progress";
import { Button } from "@/components/ui/button";
import { Card, EmptyState, Screen } from "@/components/ui/screen";
import { resolveDisputeSteps } from "@/data/actions";
import { formatUsdc } from "@/lib/format";
import { servicesMode } from "@/services";
import { netFeeRate } from "@/services/stellar/dispute-service";

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export default function AdminDisputaPage() {
  const { disputeId } = useParams<{ disputeId: string }>();
  const ctx = useDisputeContext(disputeId);
  // Una disputa de cancelación es un pedido de reembolso: arranca todo al pasajero.
  const [passengerPct, setPassengerPct] = useState(ctx?.dispute.reason === "cancelacion" ? 100 : 50);
  const [note, setNote] = useState("");
  const [flow, setFlow] = useState<TxFlow | null>(null);

  if (!ctx) {
    return (
      <Screen title="Disputa" backHref="/admin/disputas">
        <EmptyState icon={<Scale size={48} />} title="No encontramos esta disputa" />
      </Screen>
    );
  }

  const { dispute, escrow, passenger, driver } = ctx;
  // Live: Trustless Work exige repartir el balance completo del escrow y el
  // contrato descuenta las comisiones de cada parte. Mock: se reparte el neto.
  const live = servicesMode === "stellar";
  const distributable = live ? escrow.amount : round2(escrow.amount - escrow.platformFee);
  const passengerAmount = round2((distributable * passengerPct) / 100);
  const driverAmount = round2(distributable - passengerAmount);
  const keep = live ? 1 - netFeeRate(escrow.platformFee, escrow.amount) : 1;
  const passengerNet = round2(passengerAmount * keep);
  const driverNet = round2(driverAmount * keep);
  const open = dispute.status !== "resuelta";

  function resolve() {
    setFlow({
      title: "Resolviendo la disputa",
      steps: resolveDisputeSteps(dispute.id, passengerAmount, driverAmount, note.trim()),
      successTitle: "Disputa resuelta",
      successMessage: `${passenger.firstName} recibe ${formatUsdc(passengerNet)} y ${driver.firstName} ${formatUsdc(driverNet)}.`,
    });
  }

  return (
    <>
      <Screen
        title="Revisar disputa"
        backHref="/admin/disputas"
        className="flex flex-col gap-4 bg-canvas px-4 py-5"
        footer={
          open ? (
            <Button onClick={resolve}>Resolver y repartir fondos</Button>
          ) : (
            <p className="py-3 text-center text-ink-muted">Esta disputa ya está resuelta.</p>
          )
        }
      >
        <DisputeDetails {...ctx} />

        {open && (
          <Card className="flex flex-col gap-4">
            <p className="text-lg font-semibold">Reparto del escrow</p>
            <p className="text-sm text-ink-muted">
              {live
                ? `Se reparten los ${formatUsdc(distributable)} del escrow. El contrato descuenta de cada parte la comisión de CityPooling y el 0,3% de Trustless Work; abajo ves lo que recibe cada uno. Firmás con la wallet de CityPooling.`
                : `Se reparten ${formatUsdc(distributable)}. La comisión de ${formatUsdc(escrow.platformFee)} queda para CityPooling.`}
            </p>
            <div className="grid grid-cols-3 gap-2">
              {[
                { label: "Todo al pasajero", pct: 100 },
                { label: "50 / 50", pct: 50 },
                { label: "Todo al conductor", pct: 0 },
              ].map((preset) => (
                <button
                  key={preset.label}
                  onClick={() => setPassengerPct(preset.pct)}
                  className={`rounded-button border-2 px-2 py-2 text-sm ${
                    passengerPct === preset.pct ? "border-selected bg-selected-fill text-selected" : "border-line text-ink-muted"
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={passengerPct}
              onChange={(e) => setPassengerPct(Number(e.target.value))}
              className="accent-[var(--cp-selected)]"
              aria-label="Porcentaje para el pasajero"
            />
            <div className="grid grid-cols-2 gap-3 text-center">
              <div className="rounded-button bg-bg-blue p-3">
                <p className="text-sm text-ink-muted">{passenger.firstName} (pasajero)</p>
                <p className="text-xl font-bold">{formatUsdc(passengerNet)}</p>
              </div>
              <div className="rounded-button bg-bg-green p-3">
                <p className="text-sm text-ink-muted">{driver.firstName} (conductor)</p>
                <p className="text-xl font-bold">{formatUsdc(driverNet)}</p>
              </div>
            </div>
            <textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              rows={3}
              placeholder="Motivo de la decisión (lo ven las dos partes)"
              className="rounded-button border border-line p-3 outline-none focus:border-selected"
            />
          </Card>
        )}

        <Card>
          <p className="mb-3 font-semibold">Movimientos del escrow</p>
          <EscrowTimeline escrow={escrow} />
        </Card>
      </Screen>
      <TxProgress flow={flow} onClose={() => setFlow(null)} />
    </>
  );
}
