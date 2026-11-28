"use client";

import { useState } from "react";
import { Route } from "lucide-react";
import { MyTripsList, splitUpcoming, useMyTrips } from "@/components/trips/my-trips";
import { ButtonLink } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/screen";
import { TopBar } from "@/components/ui/top-bar";
import { useCurrentUser } from "@/data/hooks";
import { useDemoStore } from "@/store/demo-store";

export default function TusViajesPage() {
  const user = useCurrentUser();
  const role = useDemoStore((s) => s.role) === "conductor" ? "conductor" : "pasajero";
  const items = useMyTrips(user, role);
  const { upcoming, history } = splitUpcoming(items);
  const [tab, setTab] = useState<"proximos" | "historial">("proximos");
  const list = tab === "proximos" ? upcoming : history;

  return (
    <>
      <TopBar title="Tus viajes" backHref="/" />
      <div className="flex shrink-0 border-b border-line bg-surface">
        {(["proximos", "historial"] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 py-3 text-lg ${tab === t ? "border-b-4 border-selected font-medium text-ink" : "text-ink-muted"}`}
          >
            {t === "proximos" ? "Próximos" : "Historial"}
          </button>
        ))}
      </div>
      <main className="flex-1 overflow-y-auto px-4 py-4">
        {list.length === 0 ? (
          <EmptyState icon={<Route size={48} />} title={tab === "proximos" ? "No tenés viajes próximos" : "Todavía no hay historial"}>
            {role === "pasajero" && tab === "proximos" && (
              <div className="mt-4 w-56">
                <ButtonLink href="/buscar">Buscar viaje</ButtonLink>
              </div>
            )}
          </EmptyState>
        ) : (
          <MyTripsList items={list} role={role} />
        )}
      </main>
    </>
  );
}
