"use client";

import { useMemo, useState } from "react";
import { ArrowUpDown, CalendarDays, Clock3, Info, MapPin, SearchX } from "lucide-react";
import { TripResultCard } from "@/components/trips/trip-result-card";
import { EmptyState } from "@/components/ui/screen";
import { TopBar } from "@/components/ui/top-bar";
import { seatsLeft, useCurrentUser, useUsersById } from "@/data/hooks";
import { dayDiff } from "@/lib/dates";
import { useDemoStore } from "@/store/demo-store";

export default function BuscarPage() {
  const user = useCurrentUser();
  const usersById = useUsersById();
  const trips = useDemoStore((s) => s.trips);
  const bookings = useDemoStore((s) => s.bookings);
  const communities = useDemoStore((s) => s.communities);
  const [query, setQuery] = useState("");

  const community = communities.find((c) => user.communityIds.includes(c.id)) ?? communities[0];

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    return trips
      .filter((t) => t.status === "publicado" && t.communityId === community.id && dayDiff(t.date) >= 0)
      .filter((t) => t.driverId !== user.id)
      .filter((t) => !bookings.some((b) => b.tripId === t.id && b.passengerId === user.id && b.status !== "cancelada" && b.status !== "rechazada"))
      .filter((t) => seatsLeft(t, bookings) > 0)
      .filter((t) => !q || `${t.destination.label} ${t.destination.locality} ${t.origin.label}`.toLowerCase().includes(q))
      .sort((a, b) => (a.date + a.departureTime).localeCompare(b.date + b.departureTime));
  }, [trips, bookings, community.id, user.id, query]);

  return (
    <>
      <TopBar title="Buscar viaje" backHref="/" />
      <main className="flex flex-1 flex-col gap-5 overflow-y-auto bg-surface px-4 pt-4 pb-8">
        <div className="flex items-center gap-3 rounded-card px-4 py-3 shadow-soft ring-1 ring-line">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-secondary text-xs font-bold text-white">CP</span>
          <span className="flex-1 text-lg leading-tight font-semibold">{community.name}</span>
          <Info size={22} className="text-ink-muted" />
        </div>

        <div className="flex flex-col gap-3 rounded-card p-4 shadow-soft ring-1 ring-line">
          <p className="text-ink-muted">Buscá viajes publicados</p>
          <div className="relative flex flex-col gap-2">
            <div className="flex items-center gap-3 rounded-button border border-alternate px-4 py-3.5">
              <span className="h-5 w-5 rounded-full border-[3px]" style={{ borderColor: "var(--cp-info-accent)" }} />
              <span className="text-[17px]">Mi ubicación actual</span>
            </div>
            <span className="absolute top-1/2 right-6 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full border border-alternate bg-surface">
              <ArrowUpDown size={18} />
            </span>
            <label className="flex items-center gap-3 rounded-button border border-alternate px-4 py-3.5">
              <MapPin size={22} className="fill-brand-red text-white" strokeWidth={1.5} />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="¿A dónde vas?"
                className="flex-1 bg-transparent text-[17px] outline-none placeholder:text-ink-muted"
              />
            </label>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <span className="flex items-center gap-2 rounded-button border border-line px-3 py-2.5 text-ink-muted">
              <CalendarDays size={18} /> Esta semana
            </span>
            <span className="flex items-center gap-2 rounded-button border border-line px-3 py-2.5 text-ink-muted">
              <Clock3 size={18} /> Llegada
            </span>
          </div>
        </div>

        <div className="flex items-center justify-between">
          <span className="text-lg text-ink-muted">
            {results.length} {results.length === 1 ? "viaje encontrado" : "viajes encontrados"}
          </span>
          {query && (
            <button onClick={() => setQuery("")} className="text-lg text-selected">
              Limpiar filtros
            </button>
          )}
        </div>

        {results.length === 0 ? (
          <EmptyState icon={<SearchX size={48} />} title="No hay viajes para esa búsqueda">
            Probá con otro destino.
          </EmptyState>
        ) : (
          results.map((trip) => (
            <TripResultCard
              key={trip.id}
              trip={trip}
              driver={usersById.get(trip.driverId)!}
              community={community}
              seats={seatsLeft(trip, bookings)}
            />
          ))
        )}
      </main>
    </>
  );
}
