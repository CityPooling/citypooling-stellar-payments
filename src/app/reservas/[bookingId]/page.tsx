"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { ChevronDown, ChevronUp, Hourglass, Route, ShieldCheck } from "lucide-react";
import { EscrowBadge, EscrowTimeline } from "@/components/escrow/escrow-status";
import { RouteMap } from "@/components/map/route-map";
import { RouteTimes } from "@/components/trips/route-times";
import { TxProgress, type TxFlow } from "@/components/tx/tx-progress";
import { Avatar } from "@/components/ui/avatar";
import { Button, ButtonLink } from "@/components/ui/button";
import { Money } from "@/components/ui/money";
import { Card, EmptyState } from "@/components/ui/screen";
import { TopBar } from "@/components/ui/top-bar";
import { refundBookingSteps, refundNeedsDispute } from "@/data/actions";
import { useBooking, useEscrow, useTrip, useUsersById } from "@/data/hooks";
import { numericDate, weekdayShort } from "@/lib/dates";
import { fullName, shortAddress } from "@/lib/format";
import { explorerAccountUrl } from "@/lib/explorer";
import { useDemoStore } from "@/store/demo-store";

export default function ReservaPage() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const booking = useBooking(bookingId);
  const trip = useTrip(booking?.tripId ?? "");
  const escrow = useEscrow(booking?.escrowId);
  const usersById = useUsersById();
  const dispute = useDemoStore((s) => (escrow ? Object.values(s.disputes).find((d) => d.escrowId === escrow.id) : undefined));
  const [flow, setFlow] = useState<TxFlow | null>(null);
  const [showTimeline, setShowTimeline] = useState(false);

  if (!booking || !trip) {
    return (
      <>
        <TopBar title="Tu reserva" />
        <EmptyState icon={<Route size={48} />} title="No encontramos esta reserva" />
      </>
    );
  }

  const driver = usersById.get(trip.driverId)!;

  function cancel() {
    setFlow({
      title: "Cancelando tu reserva",
      steps: refundBookingSteps(booking!, "cancelada"),
      successTitle: "Reserva cancelada",
      successMessage: refundNeedsDispute(booking!)
        ? "Pediste el reembolso: CityPooling lo resuelve desde el panel y los fondos vuelven a tu wallet (menos la comisión de servicio y el 0,3% de Trustless Work)."
        : "Los fondos del escrow volvieron a tu wallet.",
    });
  }

  const awaitingApproval = trip.status === "finalizado" && escrow?.status === "completado";

  return (
    <>
      <TopBar title={`Tu reserva · ${weekdayShort(trip.date)}`} backHref="/viajes" />
      <main className="flex flex-1 flex-col gap-4 overflow-y-auto bg-canvas pb-4">
        <RouteMap path={trip.path} className="h-44 shrink-0" />

        <div className="flex flex-col gap-4 px-4">
          <StatusBanner status={booking.status} tripStatus={trip.status} escrowStatus={escrow?.status} driverName={driver.firstName} />

          <Card className="flex items-center gap-4">
            <Avatar user={driver} size={56} driverBadge />
            <div className="flex-1">
              <p className="text-lg font-semibold">{fullName(driver)}</p>
              {driver.vehicle && (
                <p className="text-ink-muted">
                  {driver.vehicle.model} {driver.vehicle.color} · {driver.vehicle.plate}
                </p>
              )}
            </div>
          </Card>

          <Card className="flex flex-col gap-3">
            <p className="font-semibold">
              Detalles del viaje <span className="font-normal text-ink-muted">{numericDate(trip.date)}</span>
            </p>
            <RouteTimes variant="icons" from={booking.pickup.label} to={booking.dropoff.label} fromTime={booking.pickupTime} toTime={booking.dropoffTime} />
          </Card>

          {escrow && (
            <Card className="flex flex-col gap-3">
              <div className="flex items-center justify-between">
                <p className="flex items-center gap-2 font-semibold">
                  <ShieldCheck size={20} className="text-action" /> Pago protegido
                </p>
                <EscrowBadge status={escrow.status} />
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink-muted">
                  {escrow.status === "creado" && booking.status === "cancelada" ? "No se llegó a depositar" : "Total en escrow"}
                </span>
                <Money amount={escrow.amount} className="text-lg font-semibold" />
              </div>
              <a href={explorerAccountUrl(escrow.contractId)} target="_blank" rel="noreferrer" className="font-mono text-xs text-action">
                Contrato {shortAddress(escrow.contractId)}
              </a>
              <button onClick={() => setShowTimeline((v) => !v)} className="flex items-center gap-1 text-sm text-ink-muted">
                {showTimeline ? <ChevronUp size={16} /> : <ChevronDown size={16} />} Movimientos en la blockchain
              </button>
              {showTimeline && <EscrowTimeline escrow={escrow} />}
            </Card>
          )}

          {dispute && (
            <ButtonLink href={`/disputas/${dispute.id}`} variant="danger">
              Ver disputa
            </ButtonLink>
          )}
        </div>
      </main>
      <footer className="flex shrink-0 flex-col gap-2 border-t border-line bg-surface px-4 pt-3 pb-4">
        {(booking.status === "pendiente" || booking.status === "aceptada") && (
          <Button variant="danger" onClick={cancel}>
            Cancelar reserva
          </Button>
        )}
        {trip.status === "en_curso" && booking.status === "en_curso" && (
          <ButtonLink href={`/viaje-activo/${trip.id}`}>Ver viaje en curso</ButtonLink>
        )}
        {awaitingApproval && (
          <>
            <ButtonLink href={`/reservas/${booking.id}/finalizar`}>Confirmar viaje y liberar pago</ButtonLink>
            <Link href={`/disputas/nueva?booking=${booking.id}`} className="py-2 text-center font-medium text-error">
              Tuve un problema
            </Link>
          </>
        )}
        {!awaitingApproval && booking.status !== "pendiente" && booking.status !== "aceptada" && trip.status !== "en_curso" && (
          <ButtonLink href="/viajes" variant="ghost">
            Volver a tus viajes
          </ButtonLink>
        )}
      </footer>
      <TxProgress flow={flow} onClose={() => setFlow(null)} />
    </>
  );
}

function StatusBanner({
  status,
  tripStatus,
  escrowStatus,
  driverName,
}: {
  status: string;
  tripStatus: string;
  escrowStatus?: string;
  driverName: string;
}) {
  let text = "";
  let tone = "bg-bg-blue text-info";
  if (escrowStatus === "en_disputa") {
    text = "Hay una disputa abierta. Los fondos están congelados hasta que CityPooling la resuelva.";
    tone = "bg-red-50 text-error";
  } else if (escrowStatus === "resuelto") text = "La disputa se resolvió y los fondos se repartieron.";
  else if (escrowStatus === "liberado") {
    text = `¡Listo! El pago se liberó a ${driverName}.`;
    tone = "bg-bg-green text-action";
  } else if (status === "cancelada" && escrowStatus === "creado") {
    // El escrow se creó pero el depósito no se hizo (falló o se canceló la firma).
    text = "La reserva no se completó: el depósito en el escrow no se hizo y no se movió plata de tu wallet.";
    tone = "bg-red-50 text-error";
  } else if (status === "rechazada") text = `${driverName} no pudo llevarte. Te devolvimos el total a tu wallet.`;
  else if (status === "cancelada") text = "Cancelaste la reserva. Te devolvimos el total a tu wallet.";
  else if (tripStatus === "finalizado" && escrowStatus === "completado") {
    text = "El viaje terminó. Confirmalo para liberar el pago, o avisanos si tuviste un problema.";
    tone = "bg-cream text-selected";
  } else if (tripStatus === "en_curso") text = "Estás viajando. ¡Buen viaje!";
  else if (status === "aceptada") {
    text = `${driverName} aceptó tu petición. Tu pago está protegido en el escrow.`;
    tone = "bg-bg-green text-action";
  } else if (status === "pendiente") text = `Esperando que ${driverName} acepte tu petición. Tu pago ya está en el escrow.`;

  if (!text) return null;
  return (
    <div className={`flex items-start gap-3 rounded-card p-4 ${tone}`}>
      <Hourglass size={20} className="mt-0.5 shrink-0" />
      <p>{text}</p>
    </div>
  );
}
