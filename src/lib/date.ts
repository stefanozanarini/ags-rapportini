// Le date "di calendario" (giorno di un intervento) viaggiano come stringhe YYYY-MM-DD.
// I container girano con TZ=Europe/Rome, quindi l'ora locale è quella italiana.

const pad = (n: number) => String(n).padStart(2, "0");

export const isDayKey = (s: unknown): s is string =>
  typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s);

export const isHHMM = (s: unknown): s is string =>
  typeof s === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(s);

/** Giorno locale di un istante. */
export function dayKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export const todayKey = () => dayKey(new Date());

/** Valore per una colonna @db.Date (mezzanotte UTC del giorno). */
export function dbDate(key: string): Date {
  const [y, m, d] = key.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

/** Giorno di una colonna @db.Date. */
export function fromDbDate(d: Date): string {
  return d.toISOString().slice(0, 10);
}

/** Inizio e fine (esclusa) del giorno locale. */
export function localDayRange(key: string): [Date, Date] {
  const [y, m, d] = key.split("-").map(Number);
  return [new Date(y, m - 1, d), new Date(y, m - 1, d + 1)];
}

export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split("-").map(Number);
  return dayKey(new Date(y, m - 1, d + n));
}

export const hhmm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

export function endTime(inizio: string, minuti: number): string {
  const [h, m] = inizio.split(":").map(Number);
  const t = (h * 60 + m + minuti) % (24 * 60);
  return `${pad(Math.floor(t / 60))}:${pad(t % 60)}`;
}

export function durata(min: number): string {
  const h = Math.floor(min / 60), m = min % 60;
  return h && m ? `${h} h ${m} min` : h ? `${h} h` : `${m} min`;
}
