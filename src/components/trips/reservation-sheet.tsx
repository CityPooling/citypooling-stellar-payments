"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { DollarSign, Info, Lock, Send, Tag, Wallet, X } from "lucide-react";
import type { Trip, User } from "@/domain/types";
import { quoteBooking, requestSeatSteps } from "@/data/actions";
import { useCurrentUser, useWalletAddress, useWalletBalance } from "@/data/hooks";
import { formatUsdc, shortAddress } from "@/lib/format";
import { services } from "@/services";
import { useDemoStore } from "@/store/demo-store";
import { Button, ButtonLink } from "@/components/ui/button";
import { Money } from "@/components/ui/money";
import { TxProgress, type TxFlow } from "@/components/tx/tx-progress";
import { HowPaymentWorks } from "@/components/wallet/how-payment-works";

export function ReservationSheet({ trip, driver, onClose }: { trip: Trip; driver: User; onClose: () => void }) {
  const router = useRouter();
  const passenger = useCurrentUser();
  const walletBalance = useWalletBalance(useWalletAddress(passenger));
  const balance = walletBalance.balance ?? 0;
  useDemoStore((s) => s.walletByUser);
  const wallet = services.wallet.getConnection();
  const quote = quoteBooking(trip);
  const [flow, setFlow] = useState<TxFlow | null>(null);
  const [explainer, setExplainer] = useState(false);
  const [connecting, setConnecting] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);

  // En live, sin wallet no sabemos el saldo: primero se conecta, después se decide.
  const needsWallet = walletBalance.status === "disconnected";
  const balanceKnown = walletBalance.status === "ready" || walletBalance.balance !== undefined;
  const enough = balanceKnown && balance >= quote.total;

  async function connect() {
    setConnecting(true);
    setConnectError(null);
    try {
      await services.wallet.connect();
    } catch (e) {
      setConnectError((e as Error).message);
    } finally {
      setConnecting(false);
    }
  }
  const fee = quote.serviceFee * (1 - quote.serviceFeeDiscountPct / 100);

  function send() {
    const { steps, bookingId } = requestSeatSteps(trip, passenger, driver);
    setFlow({
      title: "Enviando tu petición",
      steps,
      successTitle: "¡Petición enviada!",
      successMessage: `Tu pago quedó protegido en el escrow. Si ${driver.firstName} no te acepta, vuelve a tu wallet.`,
      continueLabel: "Ver mi reserva",
      onSuccess: () => router.push(`/reservas/${bookingId}`),
    });
  }

  return (
    <div className="absolute inset-0 z-[900] flex flex-col bg-black/40">
      <div className="mt-16 flex flex-1 flex-col rounded-t-sheet bg-surface">
        <div className="flex justify-end px-4 pt-4">
          <button onClick={onClose} aria-label="Cerrar" className="p-2">
            <X size={28} />
          </button>
        </div>
        <div className="flex flex-1 flex-col gap-5 overflow-y-auto px-5">
          <h2 className="flex items-center gap-3 text-[26px] font-bold">
            <DollarSign size={28} className="text-action" /> Detalles de la reserva
          </h2>
          <div className="flex flex-wrap gap-2">
            <span className="rounded-full bg-bg-green px-4 py-1.5 text-ink-muted">
              Tu saldo: {balanceKnown ? formatUsdc(balance) : needsWallet ? "conectá tu wallet" : "…"}
            </span>
            <span className="flex items-center gap-1.5 rounded-full bg-canvas px-4 py-1.5 text-sm text-ink-muted">
              <Wallet size={15} /> {wallet ? shortAddress(wallet.address) : "Wallet sin conectar"}
            </span>
          </div>
          <p className="text-lg text-ink-muted">
            Tu pago queda en un escrow en la red Stellar y se le transfiere al conductor cuando confirmás que el viaje se realizó.
          </p>

          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-lg">
                Costo del viaje <Info size={20} className="text-icon" />
              </p>
              <p className="text-info">{trip.origin.label} → {trip.destination.label}</p>
            </div>
            <Money amount={quote.tripCost} className="text-xl font-semibold text-action" />
          </div>
          <div className="flex items-start justify-between">
            <p className="flex items-center gap-2 text-lg">
              Comisión de servicio <Info size={20} className="text-icon" />
            </p>
            <div className="flex flex-col items-end">
              <Money amount={fee} className="text-xl font-semibold text-action" />
              {quote.serviceFeeDiscountPct > 0 && (
                <span className="mt-1 flex items-center gap-1 rounded-button bg-action px-3 py-1 text-sm text-white">
                  <Tag size={14} /> -{quote.serviceFeeDiscountPct}%
                </span>
              )}
            </div>
          </div>
          <div className="flex items-start justify-between border-t border-line pt-4">
            <p className="flex items-center gap-2 text-xl font-bold">
              Total a reservar <Lock size={20} className="text-icon" />
            </p>
            <Money amount={quote.total} className="text-xl font-bold" />
          </div>
          {balanceKnown && !enough && (
            <div className="rounded-button bg-red-50 p-3 text-error">
              No te alcanza el saldo para reservar. Cargá al menos {formatUsdc(quote.total - balance)}.
            </div>
          )}
          {walletBalance.status === "error" && (
            <div className="rounded-button bg-red-50 p-3 text-error">
              No pudimos leer tu saldo en Stellar.{" "}
              <button onClick={walletBalance.refresh} className="font-medium underline">
                Reintentar
              </button>
            </div>
          )}
          {connectError && <div className="rounded-button bg-red-50 p-3 text-error">{connectError}</div>}
        </div>
        <div className="flex flex-col gap-3 px-5 pt-3 pb-5">
          <Button variant="outline" onClick={() => setExplainer(true)}>
            ¿Cómo funciona el pago?
          </Button>
          {needsWallet ? (
            <Button onClick={connect} disabled={connecting}>
              <Wallet size={20} /> {connecting ? "Conectando…" : "Conectar wallet"}
            </Button>
          ) : !balanceKnown ? (
            <Button disabled>Leyendo tu saldo…</Button>
          ) : enough ? (
            <Button onClick={send}>
              <Send size={20} /> Enviar petición de viaje
            </Button>
          ) : (
            <ButtonLink href="/saldo/cargar">Cargar saldo</ButtonLink>
          )}
        </div>
      </div>
      {explainer && <HowPaymentWorks onClose={() => setExplainer(false)} />}
      <TxProgress flow={flow} onClose={() => setFlow(null)} />
    </div>
  );
}
