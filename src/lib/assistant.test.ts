import { describe, expect, it } from 'vitest';
import type { Activity, Snapshot } from './types';
import { DEFAULT_PROFILE } from './types';
import { buildContext, localAssistant } from './assistant';
import { sanitizeActions, sanitizeDraft } from './sanitize';

const TODAY = '2026-12-17';
const a = (p: Partial<Activity>): Activity => ({
  id: p.id ?? Math.random().toString(36).slice(2), title: 'x', notes: null, category_id: null, kind: 'task', date: TODAY,
  start_time: null, time_fixed: false, duration_minutes: 30, priority: 2, status: 'pending', completed_at: null,
  recurrence: null, recurrence_until: null, reminder_offsets: [], postponed_count: 0, ...p,
});
const snap = (activities: Activity[]): Snapshot => ({
  profile: { id: 'u', ...DEFAULT_PROFILE }, categories: [], activities, lists: [], list_items: [], goals: [], goal_steps: [],
});

describe('asistente local', () => {
  const s = snap([
    a({ id: 'dent', title: 'Dentista', date: '2026-12-18', start_time: '10:30', time_fixed: true, kind: 'event' }),
    a({ id: 'luz', title: 'Pagar la luz', kind: 'deadline', priority: 1 }),
    a({ id: 'ropa', title: 'Ordenar ropa', duration_minutes: 60 }),
  ]);
  const { idToRef, refToId, context } = buildContext(s, TODAY, 10 * 60);

  it('responde qué hay mañana con datos reales', () => {
    const r = localAssistant('¿Qué actividades tengo mañana?', s, TODAY, 600, idToRef);
    expect(r.reply).toContain('10:30 Dentista');
  });
  it('prioriza lo importante', () => {
    expect(localAssistant('¿Qué es lo más importante que debo hacer hoy?', s, TODAY, 600, idToRef).reply).toContain('Pagar la luz');
  });
  it('reparte la semana sin mover vencimientos ni compromisos', () => {
    const r = localAssistant('Ayúdame a distribuir mis tareas durante la semana', s, TODAY, 600, idToRef);
    const moved = r.actions.map((x) => ('ref' in x ? refToId.get(x.ref) : null));
    expect(moved).toEqual(['ropa']);
  });
  it('el contexto usa referencias cortas, no ids', () => {
    expect(context.actividades.map((x) => x.ref)).toEqual(['a1', 'a2', 'a3']);
    expect(JSON.stringify(context)).not.toContain('"dent"');
  });
});

describe('validación de respuestas de IA', () => {
  it('descarta acciones con referencias o fechas inválidas', () => {
    const acts = sanitizeActions(
      [
        { type: 'move', ref: 'a1', date: '2026-12-20', time: '9:05' },
        { type: 'move', ref: 'a99', date: '2026-12-20' },
        { type: 'move', ref: 'a1', date: 'mañana' },
        { type: 'delete', ref: 'a1' },
        { type: 'create', title: '  Llamar a Pedro ', duration: 99999 },
      ],
      new Set(['a1']),
    );
    expect(acts).toEqual([
      { type: 'move', ref: 'a1', date: '2026-12-20', time: '09:05' },
      { type: 'create', title: 'Llamar a Pedro', date: null, time: null, duration: 1440, priority: 2 },
    ]);
  });
  it('normaliza borradores', () => {
    expect(sanitizeDraft({ title: 'reunión', kind: 'event', category: 'trabajo', priority: 7 }, ['Trabajo'])).toMatchObject({
      title: 'Reunión', category: 'Trabajo', priority: 2, needs_time: true,
    });
    expect(sanitizeDraft({ title: '' }, [])).toBeNull();
  });
});
