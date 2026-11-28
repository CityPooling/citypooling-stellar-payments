"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowDown, Info, Plus, ReceiptText } from "lucide-react";
import { HowPaymentWorks } from "@/components/wallet/how-payment-works";
import { TransactionRow } from "@/components/wallet/transaction-row";
import { WalletCard } from "@/components/wallet/wallet-card";
import { useCurrentUser, useWalletAddress, useWalletBalance, heldAsPassenger, pendingAsDriver } from "@/data/hooks";
import { formatArs, formatUsdc } from "@/lib/format";
import { useDemoStore } from "@/store/demo-store";

export default function SaldoPage() {
  const user = useCurrentUser();
  const address = useWalletAddress(user);
  const wallet = useWalletBalance(address);
  const known = wallet.balance !== undefined;
  const balance = wallet.balance ?? 0;
  const escrows = useDemoStore((s) => s.escrows);
  const allTransactions = useDemoStore((s) => s.transactions);
  const [explainer, setExplainer] = useState(false);

  const held = heldAsPassenger(escrows, address);
  const toCollect = pendingAsDriver(escrows, address);
  const transactions = allTransactions.filter((t) => t.address === address);

  return (
    <div className="flex flex-col gap-5 px-4 pt-6 pb-8">
      <header className="flex items-center justify-between">
        <h1 className="text-[32px] font-semibold">Saldo</h1>
        <button onClick={() => setExplainer(true)} className="text-lg font-medium text-action">
          Conocer más
        </button>
      </header>

      {held > 0 && (
        <div className="rounded-card border border-info bg-bg-blue p-4">
          <p className="flex gap-3 text-lg text-ink-muted">
            <Info size={24} className="shrink-0 text-info" />
            Tenés {formatUsdc(held)} en escrow por reservas en curso.
          </p>
          <button onClick={() => setExplainer(true)} className="mt-2 ml-9 text-lg font-medium text-action">
            ¿Qué significa?
          </button>
        </div>
      )}

      <section className="rounded-card border border-alternate bg-canvas p-5">
        <p className="flex items-center gap-2 text-2xl">
          Tu saldo <Info size={22} className="text-icon" />
        </p>
        <div className="mt-3 flex items-start justify-between gap-3">
          <div>
            <p className="text-ink-muted">Saldo disponible</p>
            <p className="leading-tight font-bold whitespace-nowrap text-action">
              {/* Sin saldo conocido (sin wallet o leyendo por primera vez) no mostramos un 0 falso. */}
              <span className="text-[34px]">{known ? formatUsdc(balance).replace(" USDC", "") : "…"}</span>{" "}
              <span className="text-lg">USDC</span>
            </p>
            <p className="text-ink-muted">≈ {known ? formatArs(balance) : "…"}</p>
            {wallet.status === "disconnected" && (
              <p className="mt-1 text-sm text-ink-muted">Conectá tu wallet para ver tu saldo real.</p>
            )}
            {wallet.status === "error" && (
              <p className="mt-1 text-sm text-error">
                No pudimos leer tu saldo en Stellar.{" "}
                <button onClick={wallet.refresh} className="font-medium underline">
                  Reintentar
                </button>
              </p>
            )}
          </div>
          <div className="flex flex-col gap-2">
            <Link href="/saldo/cargar" className="flex items-center justify-center gap-2 rounded-button bg-success px-5 py-3 font-medium text-white">
              <Plus size={20} /> Cargar
            </Link>
            <Link href="/saldo/extraer" className="flex items-center justify-center gap-2 rounded-button bg-action px-5 py-3 font-medium text-white">
              <ArrowDown size={20} /> Extraer
            </Link>
          </div>
        </div>
        <div className="mt-4 flex justify-between border-t border-alternate pt-4">
          {user.role === "conductor" ? (
            <div>
              <p className="text-ink-muted">Por cobrar en escrow</p>
              <p className="text-xl font-bold">{formatUsdc(toCollect)}</p>
            </div>
          ) : (
            <div>
              <p className="text-ink-muted">En escrow</p>
              <p className="text-xl font-bold">{formatUsdc(held)}</p>
            </div>
          )}
          <div className="text-right">
            <p className="text-ink-muted">Saldo total</p>
            <p className="text-xl font-bold">
              {known ? formatUsdc(balance + (user.role === "conductor" ? toCollect : held)) : "…"}
            </p>
          </div>
        </div>
      </section>

      <WalletCard />

      <section>
        <h2 className="flex items-center gap-2 text-xl font-semibold">
          <ReceiptText size={22} /> Movimientos
        </h2>
        {transactions.length === 0 ? (
          <p className="mt-3 text-ink-muted">Todavía no tenés movimientos.</p>
        ) : (
          <div className="mt-1 divide-y divide-line">
            {transactions.map((tx) => (
              <TransactionRow key={tx.id} tx={tx} />
            ))}
          </div>
        )}
      </section>

      {explainer && <HowPaymentWorks onClose={() => setExplainer(false)} />}
    </div>
  );
}
