"use client";

import { useState } from "react";
import { ExternalLink, Loader2, Wallet } from "lucide-react";
import { explorerAccountUrl } from "@/lib/explorer";
import { shortAddress } from "@/lib/format";
import { services } from "@/services";
import { useDemoStore } from "@/store/demo-store";

export function WalletCard() {
  useDemoStore((s) => s.walletByUser);
  const connection = services.wallet.getConnection();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function toggle() {
    setBusy(true);
    setError(null);
    try {
      if (connection) await services.wallet.disconnect();
      else await services.wallet.connect();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex items-center gap-3 rounded-card bg-surface p-4 shadow-soft ring-1 ring-line">
      <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-secondary text-white">
        <Wallet size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <p className="font-semibold">Wallet Stellar</p>
        {connection ? (
          <a href={explorerAccountUrl(connection.address)} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-mono text-sm text-action">
            {shortAddress(connection.address)} <ExternalLink size={12} />
          </a>
        ) : (
          <p className="text-sm text-ink-muted">Conectala para pagar con USDC</p>
        )}
        {error && <p className="text-sm text-error">{error}</p>}
      </div>
      <button
        onClick={toggle}
        disabled={busy}
        className={`flex min-w-28 items-center justify-center gap-2 rounded-button px-4 py-2 font-medium ${
          connection ? "border border-line text-ink-muted" : "bg-action text-white"
        }`}
      >
        {busy && <Loader2 size={16} className="animate-spin" />}
        {connection ? "Desconectar" : "Conectar"}
      </button>
    </div>
  );
}
