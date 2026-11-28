"use client";

/**
 * Pago de una recarga con Cosmos Pay. La recarga trae USDC a TU wallet desde
 * otra: el link (SEP-7) se paga escaneando el QR desde el celular, abriéndolo en
 * una wallet que entienda `web+stellar:` o, con la extensión, desde OTRA cuenta.
 * Mientras tanto la recarga queda pendiente y no suma saldo; esta pantalla
 * consulta a Cosmos cada pocos segundos y la marca acreditada cuando se paga.
 */

import { useEffect, useState } from "react";
import { CheckCircle2, Copy, ExternalLink, Loader2, Wallet, XCircle } from "lucide-react";
import type { Transaction } from "@/domain/types";
import { shortAddress } from "@/lib/format";
import { services } from "@/services";
import { getStellarPublicConfig } from "@/services/stellar/runtime";
import { toWalletError } from "@/services/stellar/wallet";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/screen";

const POLL_MS = 5000;

export function TopUpPayment({ tx }: { tx: Transaction }) {
  const [paying, setPaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const pending = tx.status === "pendiente";

  // Consulta el estado del link mientras esté pendiente.
  useEffect(() => {
    if (!pending || !services.payments.refreshTopUp) return;
    let cancelled = false;
    const check = () => {
      services.payments.refreshTopUp!(tx.id).catch((e) => {
        if (!cancelled) console.warn("[recarga] no se pudo consultar Cosmos Pay", e);
      });
    };
    check();
    const id = window.setInterval(check, POLL_MS);
    return () => {
      cancelled = true;
      window.clearInterval(id);
    };
  }, [pending, tx.id]);

  if (tx.status === "acreditada") {
    return (
      <Card className="flex items-center gap-3 text-action">
        <CheckCircle2 size={24} /> Recarga acreditada en tu wallet.
      </Card>
    );
  }
  if (tx.status === "fallida") {
    return (
      <Card className="flex items-center gap-3 text-error">
        <XCircle size={24} /> El link de pago venció o se canceló. Generá otra recarga.
      </Card>
    );
  }
  if (!pending || !tx.payment?.uri) return null;
  const uri = tx.payment.uri;

  async function payWithExtension() {
    setPaying(true);
    setError(null);
    try {
      const config = await getStellarPublicConfig();
      const { WebClient } = await import("@cosmosapp/pay_sdk/web");
      // La red se fuerza: el URI de Cosmos no la trae y sin esto podría asumir mainnet.
      const client = new WebClient({ network: config.network });
      const { address } = await client.connect({ network: config.network });
      if (address === tx.address) {
        throw new Error(
          `La extensión tiene activa la misma cuenta que recibe la recarga (${shortAddress(address)}). ` +
            "Elegí en la extensión otra cuenta con USDC de testnet y reintentá.",
        );
      }
      await client.pay(uri);
      await services.payments.refreshTopUp?.(tx.id);
    } catch (e) {
      setError(toWalletError(e, "No se pudo pagar la recarga.").message);
    } finally {
      setPaying(false);
    }
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(uri);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setError("No se pudo copiar el link.");
    }
  }

  return (
    <Card className="flex flex-col items-center gap-4 text-center">
      <p className="font-semibold">Pagá la recarga desde otra wallet</p>
      <p className="text-sm text-ink-muted">
        El USDC llega a tu wallet ({shortAddress(tx.address)}). Escaneá el QR con la wallet del celular, abrí el link
        en una wallet compatible o pagá desde otra cuenta de tu extensión.
      </p>
      {tx.payment.qr && (
        // eslint-disable-next-line @next/next/no-img-element -- data URL que genera Cosmos Pay
        <img src={tx.payment.qr} alt="QR del link de pago de Cosmos Pay" className="h-52 w-52 rounded-input bg-white p-2" />
      )}
      <div className="flex w-full flex-col gap-2">
        <Button onClick={payWithExtension} disabled={paying}>
          {paying ? <Loader2 size={18} className="animate-spin" /> : <Wallet size={18} />}
          {paying ? "Esperando la firma…" : "Pagar con la extensión"}
        </Button>
        <a
          href={uri}
          className="flex items-center justify-center gap-2 rounded-button border border-line px-4 py-3 font-medium text-action"
        >
          <ExternalLink size={18} /> Abrir en mi wallet
        </a>
        <button onClick={copy} className="flex items-center justify-center gap-2 py-2 text-sm text-ink-muted">
          <Copy size={16} /> {copied ? "Link copiado" : "Copiar link de pago"}
        </button>
      </div>
      {error && <p className="text-sm text-error">{error}</p>}
      <p className="flex items-center gap-2 text-sm text-ink-muted">
        <Loader2 size={14} className="animate-spin" /> Esperando el pago. Se acredita solo cuando llega a la red.
      </p>
    </Card>
  );
}
