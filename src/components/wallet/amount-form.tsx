"use client";

import { useRouter } from "next/navigation";
import { useState, type ReactNode } from "react";
import type { User } from "@/domain/types";
import { formatArs, formatUsdc } from "@/lib/format";
import { useCurrentUser, useWalletAddress, useWalletBalance } from "@/data/hooks";
import { TxProgress, type TxFlow, type TxStep } from "@/components/tx/tx-progress";
import { Button } from "@/components/ui/button";
import { Screen } from "@/components/ui/screen";

export function AmountForm({
  title,
  intro,
  presets,
  max,
  submitLabel,
  flowTitle,
  successTitle,
  buildSteps,
  footnote,
  successHref,
  continueLabel = "Volver a Saldo",
}: {
  title: string;
  intro: string;
  presets: number[];
  max?: (balance: number) => number;
  submitLabel: string;
  flowTitle: string;
  successTitle: string;
  buildSteps: (user: User, amount: number) => TxStep[];
  footnote?: ReactNode;
  /** A dónde ir al terminar (se evalúa al final del flujo). Default: /saldo. */
  successHref?: () => string;
  continueLabel?: string;
}) {
  const router = useRouter();
  const user = useCurrentUser();
  const wallet = useWalletBalance(useWalletAddress(user));
  const balance = wallet.balance ?? 0;
  const [raw, setRaw] = useState("");
  const [flow, setFlow] = useState<TxFlow | null>(null);

  const amount = Number(raw.replace(",", "."));
  const limit = max?.(balance);
  const valid = Number.isFinite(amount) && amount > 0 && (limit === undefined || amount <= limit + 1e-9);

  function submit() {
    setFlow({
      title: flowTitle,
      steps: buildSteps(user, amount),
      successTitle,
      continueLabel,
      onSuccess: () => router.push(successHref?.() ?? "/saldo"),
    });
  }

  return (
    <>
      <Screen
        title={title}
        backHref="/saldo"
        className="flex flex-col gap-6 px-5 py-6"
        footer={
          <Button onClick={submit} disabled={!valid}>
            {submitLabel}
          </Button>
        }
      >
        <p className="text-ink-muted">{intro}</p>
        <div className="flex flex-col items-center gap-1">
          <div className="flex items-baseline gap-2">
            <input
              inputMode="decimal"
              value={raw}
              onChange={(e) => setRaw(e.target.value.replace(/[^\d.,]/g, ""))}
              placeholder="0"
              className="w-44 bg-transparent text-right text-5xl font-bold outline-none placeholder:text-line"
              aria-label="Monto en USDC"
            />
            <span className="text-2xl font-semibold text-ink-muted">USDC</span>
          </div>
          <span className="text-ink-muted">≈ {formatArs(valid ? amount : 0)}</span>
        </div>
        <div className="flex justify-center gap-2">
          {presets.map((p) => (
            <button key={p} onClick={() => setRaw(String(p))} className="rounded-full border-2 border-peach px-4 py-2 font-medium text-selected">
              {p} USDC
            </button>
          ))}
        </div>
        <p className="text-center text-sm text-ink-muted">
          Saldo disponible:{" "}
          {wallet.balance !== undefined
            ? formatUsdc(balance)
            : wallet.status === "disconnected"
              ? "conectá tu wallet (se conecta al confirmar)"
              : "…"}
        </p>
        {limit !== undefined && amount > limit + 1e-9 && (
          <p className="text-center text-error">Podés extraer hasta {formatUsdc(limit)}.</p>
        )}
        {footnote}
      </Screen>
      <TxProgress flow={flow} onClose={() => setFlow(null)} />
    </>
  );
}
