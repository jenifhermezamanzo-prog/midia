// Cálculo de avisos. Se usa en el servidor (cron cada minuto → push)
// y en el navegador (avisos dentro de la app mientras está abierta).

import type { Activity, Profile } from './types';
import { addDays, diffDays, minutesNowIn, shortTime, todayIn, toMinutes, zonedToUtc } from './dates';
import { occurrencesInRange } from './recurrence';
import { activitiesOn, sortByUrgency } from './planner';

export interface Notice {
  key: string;
  title: string;
  body: string;
  url: string;
  tag: string;
}

/** Hora usada como referencia para actividades sin hora. */
export const ALL_DAY_REFERENCE = '09:00';
/** Tolerancia: un aviso atrasado hasta este margen todavía se envía. */
export const LATE_TOLERANCE_MIN = 20;

export const REMINDER_PRESETS: { value: number; label: string }[] = [
  { value: 0, label: 'A la hora' },
  { value: 5, label: '5 min antes' },
  { value: 10, label: '10 min antes' },
  { value: 15, label: '15 min antes' },
  { value: 30, label: '30 min antes' },
  { value: 60, label: '1 hora antes' },
  { value: 120, label: '2 horas antes' },
  { value: 1440, label: '1 día antes' },
  { value: 2880, label: '2 días antes' },
  { value: 10080, label: '1 semana antes' },
];

export function offsetLabel(min: number): string {
  return REMINDER_PRESETS.find((p) => p.value === min)?.label ?? `${min} min antes`;
}

function whenText(offset: number, hasTime: boolean, time: string | null): string {
  if (offset === 0) return hasTime ? `Ahora · ${shortTime(time)}` : 'Hoy';
  if (offset < 60) return `En ${offset} min${hasTime ? ` · ${shortTime(time)}` : ''}`;
  if (offset < 1440) {
    const h = Math.round(offset / 60);
    return `En ${h} hora${h > 1 ? 's' : ''}${hasTime ? ` · ${shortTime(time)}` : ''}`;
  }
  const d = Math.round(offset / 1440);
  if (d === 1) return `Mañana${hasTime ? ` a las ${shortTime(time)}` : ''}`;
  return `En ${d} días`;
}

export function dueActivityNotices(
  activities: Activity[],
  profile: Pick<Profile, 'timezone'>,
  now: Date = new Date(),
): Notice[] {
  const tz = profile.timezone || 'America/Santiago';
  const today = todayIn(tz, now);
  const out: Notice[] = [];
  for (const a of activities) {
    if (a.status !== 'pending' || !a.date || !a.reminder_offsets?.length) continue;
    const maxOffsetDays = Math.ceil(Math.max(...a.reminder_offsets) / 1440);
    for (const occ of occurrencesInRange(a, addDays(today, -1), addDays(today, maxOffsetDays + 1))) {
      const base = zonedToUtc(occ, a.start_time ?? ALL_DAY_REFERENCE, tz).getTime();
      for (const offset of a.reminder_offsets) {
        const fireAt = base - offset * 60000;
        const late = now.getTime() - fireAt;
        if (late < 0 || late > LATE_TOLERANCE_MIN * 60000) continue;
        const prefix = a.kind === 'deadline' ? 'Vence · ' : a.kind === 'birthday' ? '🎂 ' : '';
        out.push({
          key: `a:${a.id}:${occ}:${offset}`,
          title: `${prefix}${a.title}`,
          body: a.kind === 'birthday' && offset === 0 ? 'Hoy es el cumpleaños' : whenText(offset, !!a.start_time, a.start_time),
          url: `/?a=${a.id}`,
          tag: `a:${a.id}:${occ}:${offset}`,
        });
      }
    }
  }
  return out;
}

/** Resumen de la mañana: se envía una vez al día después de la hora elegida. */
export function morningNotice(
  activities: Activity[],
  profile: Pick<Profile, 'timezone' | 'morning_summary' | 'morning_summary_time' | 'display_name'>,
  now: Date = new Date(),
): Notice | null {
  if (!profile.morning_summary) return null;
  const tz = profile.timezone || 'America/Santiago';
  const today = todayIn(tz, now);
  const nowMin = minutesNowIn(tz, now);
  const at = toMinutes(profile.morning_summary_time) ?? 450;
  if (nowMin < at || nowMin > at + 60) return null;

  const todays = activitiesOn(activities, today);
  const overdue = activities.filter((a) => a.status === 'pending' && a.date && a.date < today && !a.recurrence);
  const birthdays = activities.filter((a) => a.kind === 'birthday' && occurrencesInRange(a, today, today).length);
  const timed = todays.filter((a) => a.start_time).sort((x, y) => (toMinutes(x.start_time) ?? 0) - (toMinutes(y.start_time) ?? 0));
  const top = [...todays].sort(sortByUrgency)[0];

  const parts: string[] = [];
  if (!todays.length) parts.push('Hoy tienes el día libre de pendientes.');
  else parts.push(`Hoy tienes ${todays.length} actividad${todays.length > 1 ? 'es' : ''}.`);
  if (timed[0]) parts.push(`Primero: ${timed[0].title} a las ${shortTime(timed[0].start_time)}.`);
  if (top && top.priority === 1 && top.id !== timed[0]?.id) parts.push(`Lo más importante: ${top.title}.`);
  if (birthdays.length) parts.push(`🎂 ${birthdays.map((b) => b.title).join(', ')}.`);
  if (overdue.length) parts.push(`${overdue.length} quedaron de días anteriores.`);

  const name = profile.display_name ? `, ${profile.display_name}` : '';
  return {
    key: `m:${today}`,
    title: `Buenos días${name} ☀️`,
    body: parts.join(' '),
    url: '/',
    tag: `m:${today}`,
  };
}

/** Días hasta una fecha, para textos como "vence en 3 días". */
export function daysUntil(date: string, today: string): number {
  return diffDays(date, today);
}
