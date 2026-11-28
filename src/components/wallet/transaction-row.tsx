import Link from "next/link";
import { ArrowDownLeft, ArrowUpRight, Lock, Scale, Undo2 } from "lucide-react";
import type { Transaction, TransactionType } from "@/domain/types";
import { dateTime } from "@/lib/dates";
import { Money } from "@/components/ui/money";

export const TX_META: Record<TransactionType, { label: string; icon: typeof Lock; tone: string }> = {
  recarga: { label: "Carga de saldo", icon: ArrowDownLeft, tone: "bg-bg-green text-action" },
  retiro: { label: "Extracción", icon: ArrowUpRight, tone: "bg-bg-gray text-ink" },
  escrow_fondeo: { label: "Depósito en escrow", icon: Lock, tone: "bg-bg-blue text-info" },
  escrow_liberacion: { label: "Cobro de viaje", icon: ArrowDownLeft, tone: "bg-bg-green text-action" },
  escrow_reembolso: { label: "Devolución de escrow", icon: Undo2, tone: "bg-bg-green text-action" },
  resolucion_disputa: { label: "Resolución de disputa", icon: Scale, tone: "bg-cream text-selected" },
};

export function TransactionRow({ tx }: { tx: Transaction }) {
  const meta = TX_META[tx.type];
  const Icon = meta.icon;
  return (
    <Link href={`/saldo/movimientos/${tx.id}`} className="flex items-center gap-3 py-3">
      <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-full ${meta.tone}`}>
        <Icon size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 truncate font-medium">
          {meta.label}
          {tx.status === "pendiente" && (
            <span className="rounded-full bg-cream px-2 py-0.5 text-xs font-medium text-selected">Pendiente</span>
          )}
          {tx.status === "fallida" && (
            <span className="rounded-full bg-red-100 px-2 py-0.5 text-xs font-medium text-error">No se completó</span>
          )}
        </p>
        <p className="truncate text-sm text-ink-muted">
          {tx.description} · {dateTime(tx.createdAt)}
        </p>
      </div>
      {/* Una recarga pendiente o fallida no sumó saldo: el monto va apagado. */}
      <Money
        amount={tx.amount}
        signed
        showArs={false}
        className={
          tx.status === "pendiente" || tx.status === "fallida"
            ? "font-semibold text-ink-muted"
            : tx.amount > 0
              ? "font-semibold text-action"
              : "font-semibold"
        }
      />
    </Link>
  );
}
