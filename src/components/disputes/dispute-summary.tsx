import { ExternalLink, Paperclip } from "lucide-react";
import type { Booking, Dispute, Escrow, Trip, User } from "@/domain/types";
import { dateTime, numericDate } from "@/lib/dates";
import { explorerUrl } from "@/lib/explorer";
import { fullName, shortHash } from "@/lib/format";
import { Avatar } from "@/components/ui/avatar";
import { Money } from "@/components/ui/money";
import { Card } from "@/components/ui/screen";
import { REASON_LABEL, STATUS_LABEL } from "./labels";

export function DisputeStatusPill({ dispute }: { dispute: Dispute }) {
  const { label, className } = STATUS_LABEL[dispute.status];
  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${className}`}>{label}</span>;
}

export function DisputeSteps({ dispute }: { dispute: Dispute }) {
  const steps = ["Abierta", "En revisión", "Resuelta"];
  const current = dispute.status === "resuelta" ? 2 : 1;
  return (
    <div className="flex items-center">
      {steps.map((label, i) => (
        <div key={label} className="flex flex-1 items-center last:flex-none">
          <div className="flex flex-col items-center gap-1">
            <span className={`h-4 w-4 rounded-full ${i <= current ? "bg-action" : "bg-line"}`} />
            <span className={`text-xs ${i <= current ? "text-ink" : "text-ink-muted"}`}>{label}</span>
          </div>
          {i < steps.length - 1 && <span className={`mx-1 mb-5 h-0.5 flex-1 ${i < current ? "bg-action" : "bg-line"}`} />}
        </div>
      ))}
    </div>
  );
}

export function DisputeDetails({
  dispute,
  escrow,
  booking,
  trip,
  passenger,
  driver,
  openedBy,
}: {
  dispute: Dispute;
  escrow: Escrow;
  booking: Booking;
  trip: Trip;
  passenger: User;
  driver: User;
  openedBy?: User;
}) {
  return (
    <>
      <Card className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <p className="text-lg font-semibold">{REASON_LABEL[dispute.reason]}</p>
          <DisputeStatusPill dispute={dispute} />
        </div>
        {dispute.description && <p className="rounded-button bg-canvas p-3 italic">“{dispute.description}”</p>}
        <p className="text-sm text-ink-muted">
          Abierta por {openedBy ? fullName(openedBy) : "un participante"} · {dateTime(dispute.createdAt)}
        </p>
        {dispute.evidenceUrls.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {dispute.evidenceUrls.map((name) => (
              <span key={name} className="flex items-center gap-1 rounded-full bg-canvas px-3 py-1 text-sm">
                <Paperclip size={13} /> {name}
              </span>
            ))}
          </div>
        )}
      </Card>

      <Card className="flex flex-col gap-3">
        <p className="font-semibold">
          Viaje del {numericDate(trip.date)} · {booking.pickupTime}
        </p>
        <p className="text-ink-muted">
          {booking.pickup.label} → {booking.dropoff.label}
        </p>
        {[
          { user: passenger, role: "Pasajero" },
          { user: driver, role: "Conductor" },
        ].map(({ user, role }) => (
          <div key={user.id} className="flex items-center gap-3">
            <Avatar user={user} size={40} driverBadge={role === "Conductor"} />
            <div>
              <p>{fullName(user)}</p>
              <p className="text-sm text-ink-muted">{role}</p>
            </div>
          </div>
        ))}
        <div className="flex items-center justify-between border-t border-line pt-3">
          <span className="text-ink-muted">Monto en escrow</span>
          <Money amount={escrow.amount} className="font-semibold" />
        </div>
      </Card>

      {dispute.resolution && (
        <Card className="flex flex-col gap-2 ring-2 ring-action">
          <p className="text-lg font-semibold">Resolución</p>
          <div className="flex justify-between">
            <span>Para {passenger.firstName}</span>
            <Money amount={dispute.resolution.passengerAmount} className="font-semibold" />
          </div>
          <div className="flex justify-between">
            <span>Para {driver.firstName}</span>
            <Money amount={dispute.resolution.driverAmount} className="font-semibold" />
          </div>
          {dispute.resolution.note && <p className="rounded-button bg-canvas p-3 text-ink-muted">{dispute.resolution.note}</p>}
          <a
            href={explorerUrl(dispute.resolution.txHash)}
            target="_blank"
            rel="noreferrer"
            className="flex items-center gap-1 font-mono text-sm text-action"
          >
            tx {shortHash(dispute.resolution.txHash)} <ExternalLink size={12} />
          </a>
        </Card>
      )}
    </>
  );
}
