import { ExternalLink } from "lucide-react";
import type { Escrow, EscrowEventType, EscrowStatus } from "@/domain/types";
import { dateTime } from "@/lib/dates";
import { shortHash } from "@/lib/format";
import { explorerUrl } from "@/lib/explorer";

const STATUS: Record<EscrowStatus, { label: string; className: string }> = {
  creado: { label: "Escrow creado", className: "bg-bg-gray text-ink-muted" },
  fondeado: { label: "Fondos en escrow", className: "bg-bg-blue text-info" },
  completado: { label: "Esperando aprobación", className: "bg-cream text-selected" },
  aprobado: { label: "Aprobado", className: "bg-bg-green text-action" },
  liberado: { label: "Pagado al conductor", className: "bg-bg-green text-action" },
  en_disputa: { label: "En disputa", className: "bg-red-100 text-error" },
  resuelto: { label: "Disputa resuelta", className: "bg-bg-gray text-ink" },
  reembolsado: { label: "Reembolsado", className: "bg-bg-gray text-ink-muted" },
};

const EVENT_LABEL: Record<EscrowEventType, string> = {
  creado: "Escrow creado",
  fondeado: "Fondos depositados",
  completado: "Viaje marcado como realizado",
  aprobado: "Viaje aprobado por el pasajero",
  liberado: "Pago liberado al conductor",
  disputa_abierta: "Disputa abierta",
  disputa_resuelta: "Disputa resuelta",
  reembolsado: "Fondos devueltos al pasajero",
};

export function EscrowBadge({ status }: { status: EscrowStatus }) {
  const { label, className } = STATUS[status];
  return <span className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${className}`}>{label}</span>;
}

export function EscrowTimeline({ escrow }: { escrow: Escrow }) {
  return (
    <ol className="flex flex-col">
      {escrow.events.map((event, i) => (
        <li key={`${event.type}-${event.txHash}`} className="grid grid-cols-[1.25rem_1fr] gap-x-3">
          <span className="flex flex-col items-center">
            <span className="mt-1.5 h-3 w-3 rounded-full bg-action" />
            {i < escrow.events.length - 1 && <span className="w-0.5 flex-1 bg-alternate" />}
          </span>
          <div className="pb-4">
            <p className="font-medium">{EVENT_LABEL[event.type]}</p>
            <p className="flex items-center gap-2 text-xs text-ink-muted">
              {dateTime(event.at)}
              <a href={explorerUrl(event.txHash)} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-mono text-action">
                {shortHash(event.txHash)} <ExternalLink size={11} />
              </a>
            </p>
          </div>
        </li>
      ))}
    </ol>
  );
}
