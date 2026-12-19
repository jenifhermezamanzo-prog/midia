// Utilidades de fecha que trabajan con strings 'YYYY-MM-DD' y 'HH:MM'
// para no depender de la zona horaria del servidor ni del navegador.

export const WEEKDAYS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const WEEKDAYS_SHORT = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
export const MONTHS = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre',
];

const pad = (n: number) => String(n).padStart(2, '0');

export function toISODate(y: number, m: number, d: number): string {
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`;
}

export function parts(date: string): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number);
  return [y, m, d];
}

export function addDays(date: string, n: number): string {
  const [y, m, d] = parts(date);
  return toISODate(y, m, d + n);
}

export function addMonths(date: string, n: number): string {
  const [y, m, d] = parts(date);
  const lastDay = new Date(Date.UTC(y, m - 1 + n + 1, 0)).getUTCDate();
  return toISODate(y, m + n, Math.min(d, lastDay));
}

export function weekday(date: string): number {
  const [y, m, d] = parts(date);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay();
}

export function diffDays(a: string, b: string): number {
  const [y1, m1, d1] = parts(a);
  const [y2, m2, d2] = parts(b);
  return Math.round((Date.UTC(y1, m1 - 1, d1) - Date.UTC(y2, m2 - 1, d2)) / 86400000);
}

/** Lunes de la semana de `date`. */
export function startOfWeek(date: string): string {
  const wd = weekday(date);
  return addDays(date, wd === 0 ? -6 : 1 - wd);
}

export function startOfMonth(date: string): string {
  const [y, m] = parts(date);
  return toISODate(y, m, 1);
}

export function daysInMonth(date: string): number {
  const [y, m] = parts(date);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}

/** Minutos desde medianoche. Acepta 'HH:MM' o 'HH:MM:SS'. */
export function toMinutes(time: string | null | undefined): number | null {
  if (!time) return null;
  const [h, m] = time.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}

export function fromMinutes(min: number): string {
  const m = Math.max(0, Math.min(24 * 60 - 1, Math.round(min)));
  return `${pad(Math.floor(m / 60))}:${pad(m % 60)}`;
}

export function shortTime(time: string | null | undefined): string {
  return time ? time.slice(0, 5) : '';
}

function zonedParts(now: Date, timeZone: string) {
  const fmt = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', second: '2-digit',
    hourCycle: 'h23',
  });
  const p: Record<string, string> = {};
  for (const x of fmt.formatToParts(now)) p[x.type] = x.value;
  return {
    y: Number(p.year), m: Number(p.month), d: Number(p.day),
    h: Number(p.hour) % 24, min: Number(p.minute), s: Number(p.second),
  };
}

export function todayIn(timeZone: string, now: Date = new Date()): string {
  const p = zonedParts(now, timeZone);
  return toISODate(p.y, p.m, p.d);
}

export function minutesNowIn(timeZone: string, now: Date = new Date()): number {
  const p = zonedParts(now, timeZone);
  return p.h * 60 + p.min;
}

/** Convierte una fecha y hora locales de `timeZone` al instante UTC correspondiente. */
export function zonedToUtc(date: string, time: string, timeZone: string): Date {
  const [y, m, d] = parts(date);
  const mins = toMinutes(time) ?? 0;
  const guess = Date.UTC(y, m - 1, d, Math.floor(mins / 60), mins % 60);
  // Dos iteraciones bastan para resolver el desfase, incluso cerca de cambios de horario.
  let ts = guess;
  for (let i = 0; i < 2; i++) {
    const p = zonedParts(new Date(ts), timeZone);
    const asUtc = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min, p.s);
    ts = ts - (asUtc - guess);
  }
  return new Date(ts);
}

export function browserTimeZone(): string {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'America/Santiago';
  } catch {
    return 'America/Santiago';
  }
}

export function formatLong(date: string): string {
  const [, m, d] = parts(date);
  return `${WEEKDAYS[weekday(date)]} ${d} de ${MONTHS[m - 1]}`;
}

export function formatShort(date: string): string {
  const [, m, d] = parts(date);
  return `${WEEKDAYS_SHORT[weekday(date)]} ${d} ${MONTHS[m - 1].slice(0, 3)}`;
}

/** "Hoy", "Mañana", "Ayer" o fecha corta. */
export function relativeDay(date: string, today: string): string {
  const diff = diffDays(date, today);
  if (diff === 0) return 'Hoy';
  if (diff === 1) return 'Mañana';
  if (diff === -1) return 'Ayer';
  if (diff > 1 && diff < 7) return capitalize(WEEKDAYS[weekday(date)]);
  return capitalize(formatShort(date));
}

export function formatDuration(min: number): string {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h} h ${m} min` : `${h} h`;
}

export function capitalize(s: string): string {
  return s ? s[0].toUpperCase() + s.slice(1) : s;
}

export function greeting(minutes: number): string {
  if (minutes < 5 * 60) return 'Buenas noches';
  if (minutes < 12 * 60) return 'Buenos días';
  if (minutes < 20 * 60) return 'Buenas tardes';
  return 'Buenas noches';
}
