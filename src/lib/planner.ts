// Planificador: distribuye actividades en los huecos libres del día,
// detecta superposiciones y evita sobrecargar la jornada.

import type { Activity, Profile } from './types';
import { addDays, fromMinutes, toMinutes } from './dates';
import { occurrencesInRange } from './recurrence';

/** Porcentaje máximo del tiempo libre que el planificador está dispuesto a ocupar. */
export const MAX_LOAD = 0.85;

export interface Interval {
  id: string;
  start: number;
  end: number;
}

export interface DayPlan {
  date: string;
  fixed: Interval[];
  placements: { id: string; start_time: string }[];
  overflow: string[];
  overlaps: [string, string][];
  tight: [string, string][];
  windowMinutes: number;
  plannedMinutes: number;
  freeMinutes: number;
  loadPct: number;
}

type PlanProfile = Pick<Profile, 'day_start' | 'day_end' | 'buffer_minutes'>;

export function isFixed(a: Activity): boolean {
  return !!a.start_time && (a.time_fixed || a.kind === 'event');
}

/** Actividades pendientes que ocurren en `date` (incluye repeticiones). */
export function activitiesOn(all: Activity[], date: string, includeDone = false): Activity[] {
  return all.filter(
    (a) =>
      (includeDone || a.status === 'pending') &&
      a.kind !== 'birthday' &&
      occurrencesInRange(a, date, date).length > 0,
  );
}

export function sortByUrgency(a: Activity, b: Activity): number {
  if (a.priority !== b.priority) return a.priority - b.priority;
  if ((a.kind === 'deadline') !== (b.kind === 'deadline')) return a.kind === 'deadline' ? -1 : 1;
  if (a.postponed_count !== b.postponed_count) return b.postponed_count - a.postponed_count;
  return b.duration_minutes - a.duration_minutes;
}

export function findOverlaps(fixed: Interval[], buffer: number) {
  const sorted = [...fixed].sort((x, y) => x.start - y.start);
  const overlaps: [string, string][] = [];
  const tight: [string, string][] = [];
  for (let i = 0; i < sorted.length; i++) {
    for (let j = i + 1; j < sorted.length; j++) {
      const a = sorted[i];
      const b = sorted[j];
      if (b.start >= a.end + buffer) break;
      if (b.start < a.end) overlaps.push([a.id, b.id]);
      else if (buffer > 0 && b.start - a.end < buffer) tight.push([a.id, b.id]);
    }
  }
  return { overlaps, tight };
}

function freeSlots(winStart: number, winEnd: number, busy: { start: number; end: number }[]) {
  const slots: { start: number; end: number }[] = [];
  let cursor = winStart;
  for (const b of [...busy].sort((x, y) => x.start - y.start)) {
    if (b.end <= cursor) continue;
    if (b.start > cursor) slots.push({ start: cursor, end: Math.min(b.start, winEnd) });
    cursor = Math.max(cursor, b.end);
    if (cursor >= winEnd) break;
  }
  if (cursor < winEnd) slots.push({ start: cursor, end: winEnd });
  return slots.filter((s) => s.end - s.start >= 5);
}

const roundUp5 = (n: number) => Math.ceil(n / 5) * 5;

/**
 * Propone horarios para las actividades sin hora fija de un día.
 * `nowMin` se usa cuando `date` es hoy, para no proponer horas que ya pasaron.
 */
export function planDay(opts: {
  date: string;
  activities: Activity[];
  profile: PlanProfile;
  today: string;
  nowMin: number;
}): DayPlan {
  const { date, profile, today, nowMin } = opts;
  const buffer = profile.buffer_minutes ?? 10;
  const dayStart = toMinutes(profile.day_start) ?? 8 * 60;
  const dayEnd = toMinutes(profile.day_end) ?? 21 * 60;
  const winStart = date === today ? Math.max(dayStart, roundUp5(nowMin + 5)) : dayStart;
  const winEnd = Math.max(winStart, dayEnd);

  const items = activitiesOn(opts.activities, date);
  const fixed: Interval[] = [];
  const flexible: Activity[] = [];
  for (const a of items) {
    const s = toMinutes(a.start_time);
    const isVirtual = a.date !== date; // ocurrencia futura de una repetición
    if (s !== null && (isFixed(a) || isVirtual || (date === today && s >= winStart && a.time_fixed))) {
      fixed.push({ id: a.id, start: s, end: s + a.duration_minutes });
    } else if (!isVirtual) {
      flexible.push(a);
    }
  }

  const { overlaps, tight } = findOverlaps(fixed, buffer);
  const busy = fixed.map((f) => ({ start: f.start - buffer, end: f.end + buffer }));
  let slots = freeSlots(winStart, winEnd, busy);
  const windowMinutes = Math.max(0, winEnd - winStart);
  const freeTotal = slots.reduce((s, x) => s + (x.end - x.start), 0);
  const budget = Math.floor(freeTotal * MAX_LOAD);

  const placements: { id: string; start_time: string }[] = [];
  const overflow: string[] = [];
  let used = 0;

  for (const a of [...flexible].sort(sortByUrgency)) {
    const need = a.duration_minutes;
    if (a.priority > 1 && used + need > budget) {
      overflow.push(a.id);
      continue;
    }
    const idx = slots.findIndex((s) => s.end - roundUp5(s.start) >= need);
    if (idx === -1) {
      overflow.push(a.id);
      continue;
    }
    const slot = slots[idx];
    const start = roundUp5(slot.start);
    placements.push({ id: a.id, start_time: fromMinutes(start) });
    used += need + buffer;
    const next = { start: start + need + buffer, end: slot.end };
    slots = [...slots.slice(0, idx), ...(next.end - next.start >= 5 ? [next] : []), ...slots.slice(idx + 1)];
  }

  const fixedInWindow = fixed.reduce(
    (s, f) => s + Math.max(0, Math.min(f.end, winEnd) - Math.max(f.start, winStart)),
    0,
  );
  const plannedMinutes = fixedInWindow + placements.reduce((s, p) => s + (items.find((a) => a.id === p.id)?.duration_minutes ?? 0), 0);
  const freeMinutes = Math.max(0, windowMinutes - plannedMinutes);
  return {
    date,
    fixed,
    placements,
    overflow,
    overlaps,
    tight,
    windowMinutes,
    plannedMinutes,
    freeMinutes,
    loadPct: windowMinutes ? Math.round((plannedMinutes / windowMinutes) * 100) : 100,
  };
}

/** Tiempo libre que queda hoy considerando todo lo pendiente (con o sin hora). */
export function remainingFreeMinutes(opts: {
  activities: Activity[];
  profile: PlanProfile;
  today: string;
  nowMin: number;
}): number {
  const { profile, today, nowMin } = opts;
  const dayStart = toMinutes(profile.day_start) ?? 480;
  const dayEnd = toMinutes(profile.day_end) ?? 1260;
  const from = Math.max(dayStart, nowMin);
  if (from >= dayEnd) return 0;
  let busy = 0;
  for (const a of activitiesOn(opts.activities, today)) {
    const s = toMinutes(a.start_time);
    if (s === null) busy += a.duration_minutes;
    else busy += Math.max(0, Math.min(s + a.duration_minutes, dayEnd) - Math.max(s, from));
  }
  return Math.max(0, dayEnd - from - busy);
}

/**
 * Reparte actividades entre varios días según la capacidad libre de cada uno.
 * Lo más importante va a los primeros días; lo de baja prioridad, donde haya más espacio.
 */
export function distribute(opts: {
  items: Activity[];
  startDate: string;
  days: number;
  activities: Activity[];
  profile: PlanProfile;
  today: string;
  nowMin: number;
}): { moves: { id: string; date: string }[]; unplaced: string[] } {
  const { items, startDate, days, profile, today, nowMin } = opts;
  const movingIds = new Set(items.map((i) => i.id));
  const others = opts.activities.filter((a) => !movingIds.has(a.id));
  const capacity: { date: string; left: number }[] = [];
  for (let i = 0; i < days; i++) {
    const date = addDays(startDate, i);
    const plan = planDay({ date, activities: others, profile, today, nowMin });
    const flexLoad = activitiesOn(others, date)
      .filter((a) => !plan.fixed.some((f) => f.id === a.id))
      .reduce((s, a) => s + a.duration_minutes + profile.buffer_minutes, 0);
    const freeAfterFixed = plan.windowMinutes - plan.fixed.reduce((s, f) => s + (f.end - f.start), 0);
    capacity.push({ date, left: Math.floor(Math.max(0, freeAfterFixed) * MAX_LOAD) - flexLoad });
  }

  const moves: { id: string; date: string }[] = [];
  const unplaced: string[] = [];
  for (const a of [...items].sort(sortByUrgency)) {
    const need = a.duration_minutes + profile.buffer_minutes;
    let target: { date: string; left: number } | undefined;
    if (a.priority === 3) {
      target = [...capacity].filter((c) => c.left >= need).sort((x, y) => y.left - x.left)[0];
    } else {
      target = capacity.find((c) => c.left >= need);
    }
    if (!target) {
      unplaced.push(a.id);
      continue;
    }
    target.left -= need;
    moves.push({ id: a.id, date: target.date });
  }
  return { moves, unplaced };
}
