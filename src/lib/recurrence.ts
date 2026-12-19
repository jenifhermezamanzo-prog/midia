import type { Activity, Recurrence } from './types';
import { addDays, addMonths, diffDays, weekday } from './dates';

export function nextOccurrence(date: string, rule: Recurrence): string {
  switch (rule) {
    case 'daily':
      return addDays(date, 1);
    case 'weekdays': {
      let d = addDays(date, 1);
      while (weekday(d) === 0 || weekday(d) === 6) d = addDays(d, 1);
      return d;
    }
    case 'weekly':
      return addDays(date, 7);
    case 'monthly':
      return addMonths(date, 1);
    case 'yearly':
      return addMonths(date, 12);
  }
}

/**
 * Fechas en que aparece una actividad dentro de [from, to].
 * Una actividad repetitiva guarda su próxima ocurrencia en `date`;
 * las siguientes se calculan para mostrarlas en el calendario.
 */
export function occurrencesInRange(a: Activity, from: string, to: string, max = 400): string[] {
  if (!a.date) return [];
  if (!a.recurrence || a.status === 'done') {
    return a.date >= from && a.date <= to ? [a.date] : [];
  }
  const out: string[] = [];
  let d = fastForward(a.date, a.recurrence, from);
  let guard = 0;
  while (d <= to && guard++ < max) {
    if (a.recurrence_until && d > a.recurrence_until) break;
    if (d >= from) out.push(d);
    d = nextOccurrence(d, a.recurrence);
  }
  return out;
}

/** Salta directo cerca de `from` para repeticiones muy antiguas (sin recorrer día por día). */
function fastForward(date: string, rule: Recurrence, from: string): string {
  const gap = diffDays(from, date);
  if (gap <= 7) return date;
  if (rule === 'daily') return addDays(date, gap - 1);
  if (rule === 'weekly') return addDays(date, Math.floor((gap - 1) / 7) * 7);
  if (rule === 'weekdays') {
    let d = addDays(from, -3);
    while (weekday(d) === 0 || weekday(d) === 6) d = addDays(d, 1);
    return d;
  }
  return date; // mensual y anual: pocas iteraciones
}
