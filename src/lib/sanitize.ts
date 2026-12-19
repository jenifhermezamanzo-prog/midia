// Validación de lo que devuelve la IA: nunca se confía en su formato.
import type { Draft, Kind, Priority, Recurrence } from './types';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const KINDS: Kind[] = ['task', 'event', 'deadline', 'birthday'];
const RECS: Recurrence[] = ['daily', 'weekdays', 'weekly', 'monthly', 'yearly'];
const PODS = ['mañana', 'tarde', 'noche'] as const;

export const isDate = (v: unknown): v is string => typeof v === 'string' && DATE_RE.test(v) && !Number.isNaN(Date.parse(v));
export const isTime = (v: unknown): v is string => typeof v === 'string' && TIME_RE.test(v);

function normTime(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const m = v.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const t = `${m[1].padStart(2, '0')}:${m[2]}`;
  return isTime(t) ? t : null;
}

export function sanitizeDraft(raw: unknown, categories: string[]): Draft | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const title = typeof r.title === 'string' ? r.title.trim().slice(0, 200) : '';
  if (!title) return null;
  const kind = KINDS.includes(r.kind as Kind) ? (r.kind as Kind) : 'task';
  const start_time = normTime(r.start_time ?? r.time);
  const duration = Math.round(Number(r.duration_minutes ?? r.duration ?? 30));
  const p = Number(r.priority);
  const cat = typeof r.category === 'string' ? categories.find((c) => c.toLowerCase() === (r.category as string).toLowerCase()) ?? null : null;
  const recurrence = RECS.includes(r.recurrence as Recurrence) ? (r.recurrence as Recurrence) : kind === 'birthday' ? 'yearly' : null;
  const pod = PODS.includes(r.part_of_day as (typeof PODS)[number]) ? (r.part_of_day as Draft['part_of_day']) : null;
  return {
    title: title[0].toUpperCase() + title.slice(1),
    date: isDate(r.date) ? r.date : null,
    start_time,
    duration_minutes: Number.isFinite(duration) ? Math.min(1440, Math.max(5, duration)) : 30,
    kind,
    priority: (p === 1 || p === 2 || p === 3 ? p : 2) as Priority,
    recurrence,
    category: cat,
    needs_time: kind === 'event' && !start_time,
    part_of_day: start_time ? null : pod,
  };
}

export type AssistantAction =
  | { type: 'move'; ref: string; date: string; time: string | null }
  | { type: 'create'; title: string; date: string | null; time: string | null; duration: number; priority: Priority }
  | { type: 'done'; ref: string }
  | { type: 'priority'; ref: string; priority: Priority };

export function sanitizeActions(raw: unknown, refs: Set<string>): AssistantAction[] {
  if (!Array.isArray(raw)) return [];
  const out: AssistantAction[] = [];
  for (const x of raw.slice(0, 30)) {
    if (!x || typeof x !== 'object') continue;
    const r = x as Record<string, unknown>;
    const ref = typeof r.ref === 'string' ? r.ref : '';
    if (r.type === 'move' && refs.has(ref) && isDate(r.date)) out.push({ type: 'move', ref, date: r.date, time: normTime(r.time) });
    else if (r.type === 'done' && refs.has(ref)) out.push({ type: 'done', ref });
    else if (r.type === 'priority' && refs.has(ref) && [1, 2, 3].includes(Number(r.priority))) out.push({ type: 'priority', ref, priority: Number(r.priority) as Priority });
    else if (r.type === 'create' && typeof r.title === 'string' && r.title.trim()) {
      const d = Math.round(Number(r.duration ?? 30));
      out.push({
        type: 'create',
        title: r.title.trim().slice(0, 200),
        date: isDate(r.date) ? r.date : null,
        time: normTime(r.time),
        duration: Number.isFinite(d) ? Math.min(1440, Math.max(5, d)) : 30,
        priority: ([1, 2, 3].includes(Number(r.priority)) ? Number(r.priority) : 2) as Priority,
      });
    }
  }
  return out;
}
