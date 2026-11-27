"use client";

const DAY_LETTERS = ["D", "L", "M", "X", "J", "V", "S"];

function startOfWeek(date: Date): Date {
  const d = new Date(date);
  const offset = (d.getDay() + 6) % 7;
  d.setDate(d.getDate() - offset);
  d.setHours(0, 0, 0, 0);
  return d;
}

function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function WeekStrip({ daysWithTrips }: { daysWithTrips: Set<string> }) {
  const today = new Date();
  const monday = startOfWeek(today);
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return d;
  });

  return (
    <div className="flex justify-between rounded-card border border-alternate px-3 py-3">
      {days.map((d) => {
        const iso = isoDate(d);
        const isToday = iso === isoDate(today);
        return (
          <div key={iso} className="flex flex-col items-center gap-1">
            <span
              className={`flex h-10 w-10 items-center justify-center rounded-full text-[17px] ${
                isToday ? "bg-selected text-white" : "bg-canvas text-ink"
              }`}
            >
              {d.getDate()}
            </span>
            <span className="text-sm text-ink-muted">{DAY_LETTERS[d.getDay()]}</span>
            <span className={`h-1.5 w-1.5 rounded-full ${daysWithTrips.has(iso) ? "bg-action" : "bg-transparent"}`} />
          </div>
        );
      })}
    </div>
  );
}
