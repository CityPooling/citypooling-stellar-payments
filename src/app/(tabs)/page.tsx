"use client";

import Image from "next/image";
import Link from "next/link";
import { useMemo } from "react";
import { BookOpen, Briefcase, CalendarDays, Car, House, MapPin, User } from "lucide-react";
import { WeekStrip } from "@/components/home/week-strip";
import { MyTripsList, splitUpcoming, useMyTrips } from "@/components/trips/my-trips";
import { selectCurrentUser, useDemoStore } from "@/store/demo-store";

const QUICK_DESTINATIONS = [
  { label: "Ir a casa", icon: House },
  { label: "Ir a la universidad", icon: BookOpen },
  { label: "Ir al trabajo", icon: Briefcase },
];

export default function HomePage() {
  const role = useDemoStore((s) => s.role);
  const setRole = useDemoStore((s) => s.setRole);
  const user = useDemoStore(selectCurrentUser);
  const trips = useDemoStore((s) => s.trips);
  const bookings = useDemoStore((s) => s.bookings);

  const myTripDates = useMemo(() => {
    const dates =
      role === "conductor"
        ? trips.filter((t) => t.driverId === user.id).map((t) => t.date)
        : bookings
            .filter((b) => b.passengerId === user.id)
            .map((b) => trips.find((t) => t.id === b.tripId)?.date)
            .filter((d): d is string => Boolean(d));
    return new Set(dates);
  }, [role, trips, bookings, user.id]);

  const tripRole = role === "conductor" ? "conductor" : "pasajero";
  const { upcoming } = splitUpcoming(useMyTrips(user, tripRole));

  return (
    <div className="flex flex-col gap-6 px-4 pt-6 pb-8">
      <header className="flex items-center justify-between">
        <Image src="/brand/isologotipo.png" alt="CityPooling" width={190} height={42} priority />
      </header>

      <WeekStrip daysWithTrips={myTripDates} />

      <section className="flex flex-col gap-4">
        <h1 className="text-[28px] font-semibold">Viajar</h1>
        <div className="flex flex-col gap-3 rounded-card border border-alternate p-3">
          <div className="flex rounded-button bg-bg-gray p-1">
            <RoleToggle active={role === "conductor"} onClick={() => setRole("conductor")} icon={Car} label="Soy conductor" />
            <RoleToggle active={role !== "conductor"} onClick={() => setRole("pasajero")} icon={User} label="Soy pasajero" />
          </div>
          <div className="flex items-center gap-3 rounded-button border border-line px-4 py-3.5">
            <span className="h-5 w-5 rounded-full border-[3px] border-info-accent" style={{ borderColor: "var(--cp-info-accent)" }} />
            <span className="text-[17px]">Desde mi ubicación actual</span>
          </div>
          <Link
            href="/buscar"
            className="flex items-center gap-3 rounded-button border-2 border-alternate bg-canvas px-4 py-3.5 text-ink-muted"
          >
            <MapPin size={22} className="fill-brand-red text-brand-red" strokeWidth={1.5} color="white" />
            <span className="text-[17px]">¿A dónde vas hoy?</span>
          </Link>
        </div>

        <div className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1">
          {QUICK_DESTINATIONS.map(({ label, icon: Icon }) => (
            <Link
              key={label}
              href="/buscar"
              className="flex shrink-0 items-center gap-2 rounded-full border-2 border-peach px-4 py-2.5 font-medium text-selected"
            >
              <Icon size={18} />
              {label}
            </Link>
          ))}
        </div>

        {upcoming.length > 0 ? (
          <div className="flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-semibold">Tus próximos viajes</h2>
              <Link href="/viajes" className="text-action">
                Ver todos
              </Link>
            </div>
            <MyTripsList items={upcoming.slice(0, 3)} role={tripRole} />
          </div>
        ) : (
          <div className="flex flex-col items-center gap-4 rounded-card border border-alternate px-4 py-6">
            <p className="text-[17px] text-ink-muted">No tenés viajes próximos</p>
            <Link
              href={role === "conductor" ? "/viajes" : "/buscar"}
              className="flex items-center gap-2 rounded-button bg-action px-6 py-3 font-medium text-white"
            >
              <CalendarDays size={20} />
              {role === "conductor" ? "Ver mis viajes" : "Buscar viaje"}
            </Link>
          </div>
        )}
      </section>
    </div>
  );
}

function RoleToggle({
  active,
  onClick,
  icon: Icon,
  label,
}: {
  active: boolean;
  onClick: () => void;
  icon: typeof Car;
  label: string;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex flex-1 items-center justify-center gap-2 rounded-[10px] py-2.5 text-[16px] transition-colors ${
        active ? "bg-surface font-semibold text-ink shadow-soft" : "text-ink-muted"
      }`}
    >
      <Icon size={20} className={active ? "text-action" : "text-secondary"} />
      {label}
    </button>
  );
}
