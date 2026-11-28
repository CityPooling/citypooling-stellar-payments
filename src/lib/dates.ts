const WEEKDAYS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];

function parseDay(iso: string): Date {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function localIsoDay(date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function dayDiff(iso: string): number {
  const today = parseDay(localIsoDay());
  return Math.round((parseDay(iso).getTime() - today.getTime()) / 86_400_000);
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "Miércoles 24/06" */
export function weekdayWithDate(iso: string): string {
  const d = parseDay(iso);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${capitalize(WEEKDAYS[d.getDay()])} ${dd}/${mm}`;
}

/** "jueves 11" */
export function weekdayShort(iso: string): string {
  const d = parseDay(iso);
  return `${WEEKDAYS[d.getDay()]} ${d.getDate()}`;
}

/** "Hoy", "Mañana", "Ayer" o "Jueves 25/6" */
export function relativeDay(iso: string): string {
  const diff = dayDiff(iso);
  if (diff === 0) return "Hoy";
  if (diff === 1) return "Mañana";
  if (diff === -1) return "Ayer";
  const d = parseDay(iso);
  return `${capitalize(WEEKDAYS[d.getDay()])} ${d.getDate()}/${d.getMonth() + 1}`;
}

/** "24/6/2026" */
export function numericDate(iso: string): string {
  const d = parseDay(iso);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

/** "27/11 · 18:30" */
export function dateTime(isoTimestamp: string): string {
  const d = new Date(isoTimestamp);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  return `${d.getDate()}/${d.getMonth() + 1} · ${hh}:${mm}`;
}
