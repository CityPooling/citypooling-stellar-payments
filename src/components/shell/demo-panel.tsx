"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { RotateCcw } from "lucide-react";
import type { Role } from "@/domain/types";
import { fullName } from "@/lib/format";
import { servicesMode } from "@/services";
import { useStellarMode } from "@/services/stellar/use-stellar-mode";
import { selectCurrentUser, useDemoStore } from "@/store/demo-store";

const ROLES: { id: Role; label: string }[] = [
  { id: "pasajero", label: "Pasajero" },
  { id: "conductor", label: "Conductor" },
  { id: "admin", label: "Admin CityPooling" },
];

export function DemoPanel({ className = "" }: { className?: string }) {
  const router = useRouter();
  const role = useDemoStore((s) => s.role);
  const setRole = useDemoStore((s) => s.setRole);
  const reset = useDemoStore((s) => s.reset);
  const user = useDemoStore(selectCurrentUser);
  const stellar = useStellarMode();

  function changeRole(next: Role) {
    setRole(next);
    router.push(next === "admin" ? "/admin/disputas" : "/");
  }

  return (
    <aside className={`w-64 flex-col gap-5 rounded-card bg-surface p-5 shadow-soft ${className}`}>
      <div>
        <p className="text-xs font-semibold tracking-wide text-ink-muted uppercase">Controles de demo</p>
        <p className="mt-1 text-sm text-ink-muted">No forman parte de la app.</p>
      </div>

      <div className="flex flex-col gap-2">
        <p className="text-sm font-medium">Ver como</p>
        {ROLES.map((r) => (
          <button
            key={r.id}
            onClick={() => changeRole(r.id)}
            className={`rounded-button border px-3 py-2 text-left text-sm transition-colors ${
              role === r.id
                ? "border-selected bg-selected-fill font-semibold text-ink"
                : "border-line text-ink-muted hover:border-alternate"
            }`}
          >
            {r.label}
          </button>
        ))}
        <p className="text-xs text-ink-muted">Usuario: {fullName(user)}</p>
      </div>

      <div className="flex flex-col gap-1 text-sm">
        <p className="font-medium">Servicios</p>
        <p className="text-ink-muted">
          Modo <span className="font-mono font-semibold text-ink">{servicesMode}</span>
          {stellar.enabled && (
            <>
              {" · backend "}
              <span className="font-mono font-semibold text-ink">
                {stellar.backend ?? (stellar.error ? "error" : "…")}
              </span>
            </>
          )}
        </p>
        {stellar.enabled && stellar.error && (
          <p className="text-xs text-error">
            No se pudo leer la configuración del servidor: {stellar.error}{" "}
            <button onClick={stellar.retry} className="underline">
              Reintentar
            </button>
          </p>
        )}
        {stellar.enabled && stellar.backend === "mock" && (
          <p className="text-xs text-error">Falta TRUSTLESS_WORK_API_KEY en el servidor: reservas y disputas no van a andar.</p>
        )}
        {stellar.enabled && stellar.config?.mode.cosmosPay === "mock" && (
          <p className="text-xs text-error">Falta COSMOS_PAY_API_KEY en el servidor: las recargas no van a andar.</p>
        )}
        {stellar.enabled && stellar.config && !stellar.config.platformAddress && (
          <p className="text-xs text-error">Falta PLATFORM_ADDRESS en el servidor: no se pueden crear escrows.</p>
        )}
        <Link href="/dev/servicios" className="text-action hover:underline">
          Probar servicios →
        </Link>
      </div>

      <button
        onClick={() => {
          reset();
          router.push("/");
        }}
        className="mt-auto flex items-center justify-center gap-2 rounded-button border border-line px-3 py-2 text-sm text-ink-muted hover:border-error hover:text-error"
      >
        <RotateCcw size={16} />
        Reiniciar demo
      </button>
    </aside>
  );
}
