"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { ExternalLink, ReceiptText } from "lucide-react";
import { TX_META } from "@/components/wallet/transaction-row";
import { Money } from "@/components/ui/money";
import { Card, EmptyState, Screen } from "@/components/ui/screen";
import { TopUpPayment } from "@/components/wallet/top-up-payment";

const STATUS_LABEL = { pendiente: "Pendiente de pago", acreditada: "Acreditada", fallida: "No se completó" } as const;
import { dateTime } from "@/lib/dates";
import { explorerUrl } from "@/lib/explorer";
import { shortAddress, shortHash } from "@/lib/format";
import { useDemoStore } from "@/store/demo-store";

export default function MovimientoPage() {
  const { txId } = useParams<{ txId: string }>();
  const tx = useDemoStore((s) => s.transactions.find((t) => t.id === txId));

  if (!tx) {
    return (
      <Screen title="Movimiento" backHref="/saldo">
        <EmptyState icon={<ReceiptText size={48} />} title="No encontramos este movimiento" />
      </Screen>
    );
  }

  const meta = TX_META[tx.type];
  const Icon = meta.icon;

  return (
    <Screen title="Movimiento" backHref="/saldo" className="flex flex-col gap-4 bg-canvas px-4 py-6">
      <div className="flex flex-col items-center gap-3 text-center">
        <span className={`flex h-16 w-16 items-center justify-center rounded-full ${meta.tone}`}>
          <Icon size={30} />
        </span>
        <p className="text-lg">{meta.label}</p>
        <Money
          amount={tx.amount}
          signed
          className={`!items-center text-3xl font-bold ${
            tx.status === "pendiente" || tx.status === "fallida" ? "text-ink-muted" : tx.amount > 0 ? "text-action" : ""
          }`}
        />
      </div>
      {tx.payment && <TopUpPayment tx={tx} />}
      <Card className="flex flex-col divide-y divide-line">
        <Row label="Detalle" value={tx.description} />
        {tx.status && <Row label="Estado" value={STATUS_LABEL[tx.status]} />}
        <Row label="Fecha" value={dateTime(tx.createdAt)} />
        <Row label="Wallet" value={<span className="font-mono">{shortAddress(tx.address)}</span>} />
        {/* Una recarga pendiente todavía no tiene transacción: su txHash es el id del link. */}
        {tx.status !== "pendiente" && tx.status !== "fallida" && (
          <Row
            label="Transacción"
            value={
              <a href={explorerUrl(tx.txHash)} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-mono text-action">
                {shortHash(tx.txHash)} <ExternalLink size={13} />
              </a>
            }
          />
        )}
        {tx.bookingId && (
          <Row
            label="Reserva"
            value={
              <Link href={`/reservas/${tx.bookingId}`} className="text-action">
                Ver reserva
              </Link>
            }
          />
        )}
      </Card>
    </Screen>
  );
}

function Row({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-4 py-3">
      <span className="text-ink-muted">{label}</span>
      <span className="text-right">{value}</span>
    </div>
  );
}
