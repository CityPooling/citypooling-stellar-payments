"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ChevronRight, Scale } from "lucide-react";
import { DisputeStatusPill } from "@/components/disputes/dispute-summary";
import { REASON_LABEL } from "@/components/disputes/labels";
import { Money } from "@/components/ui/money";
import { EmptyState } from "@/components/ui/screen";
import { useUsersById } from "@/data/hooks";
import { dateTime } from "@/lib/dates";
import { formatUsdc, shortName } from "@/lib/format";
import { useDemoStore } from "@/store/demo-store";

export default function AdminDisputasPage() {
  const disputes = useDemoStore((s) => s.disputes);
  const escrows = useDemoStore((s) => s.escrows);
  const bookings = useDemoStore((s) => s.bookings);
  const trips = useDemoStore((s) => s.trips);
  const usersById = useUsersById();
  const [filter, setFilter] = useState<"pendientes" | "resueltas">("pendientes");

  const all = useMemo(() => Object.values(disputes).sort((a, b) => b.createdAt.localeCompare(a.createdAt)), [disputes]);
  const pending = all.filter((d) => d.status !== "resuelta");
  const list = filter === "pendientes" ? pending : all.filter((d) => d.status === "resuelta");
  const frozen = pending.reduce((sum, d) => sum + (escrows[d.escrowId]?.amount ?? 0), 0);

  return (
    <main className="flex flex-1 flex-col overflow-y-auto bg-canvas">
      <div className="flex flex-col gap-4 px-4 pt-5 pb-3">
        <h1 className="text-[28px] font-semibold">Disputas</h1>
        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-card bg-surface p-4 shadow-soft">
            <p className="text-ink-muted">Pendientes</p>
            <p className="text-3xl font-bold">{pending.length}</p>
          </div>
          <div className="rounded-card bg-surface p-4 shadow-soft">
            <p className="text-ink-muted">Fondos congelados</p>
            <p className="text-xl font-bold">{formatUsdc(frozen)}</p>
          </div>
        </div>
        <div className="flex rounded-button bg-bg-gray p-1">
          {(["pendientes", "resueltas"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={`flex-1 rounded-[10px] py-2 ${filter === f ? "bg-surface font-semibold shadow-soft" : "text-ink-muted"}`}
            >
              {f === "pendientes" ? "Pendientes" : "Resueltas"}
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3 px-4 pb-6">
        {list.length === 0 && (
          <EmptyState icon={<Scale size={48} />} title={filter === "pendientes" ? "No hay disputas pendientes" : "Todavía no resolviste disputas"} />
        )}
        {list.map((d) => {
          const booking = bookings.find((b) => b.id === d.bookingId);
          const trip = trips.find((t) => t.id === booking?.tripId);
          const passenger = booking && usersById.get(booking.passengerId);
          const driver = trip && usersById.get(trip.driverId);
          const escrow = escrows[d.escrowId];
          return (
            <Link key={d.id} href={`/admin/disputas/${d.id}`} className="flex items-center gap-3 rounded-card bg-surface p-4 shadow-soft">
              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-2">
                  <DisputeStatusPill dispute={d} />
                  <span className="text-xs text-ink-muted">{dateTime(d.createdAt)}</span>
                </div>
                <p className="mt-2 font-semibold">{REASON_LABEL[d.reason]}</p>
                <p className="truncate text-sm text-ink-muted">
                  {passenger && shortName(passenger)} con {driver && shortName(driver)}
                </p>
              </div>
              {escrow && <Money amount={escrow.amount} showArs={false} className="font-semibold" />}
              <ChevronRight size={20} className="text-icon" />
            </Link>
          );
        })}
      </div>
    </main>
  );
}
