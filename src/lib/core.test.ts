import { describe, expect, it } from 'vitest';
import type { Activity } from './types';
import { distribute, planDay, remainingFreeMinutes } from './planner';
import { dueActivityNotices, morningNotice } from './reminders';
import { nextOccurrence, occurrencesInRange } from './recurrence';
import { addMonths, todayIn, zonedToUtc } from './dates';

const PROFILE = { day_start: '08:00', day_end: '21:00', buffer_minutes: 10 };
let n = 0;
function act(p: Partial<Activity>): Activity {
  return {
    id: p.id ?? `a${++n}`,
    title: p.title ?? 'Actividad',
    notes: null,
    category_id: null,
    kind: 'task',
    date: '2026-12-18',
    start_time: null,
    time_fixed: false,
    duration_minutes: 30,
    priority: 2,
    status: 'pending',
    completed_at: null,
    recurrence: null,
    recurrence_until: null,
    reminder_offsets: [],
    postponed_count: 0,
    ...p,
  };
}

describe('planDay', () => {
  it('ubica las tareas sin hora en los huecos, respetando compromisos y márgenes', () => {
    const acts = [
      act({ id: 'colegio', start_time: '08:00', time_fixed: true, duration_minutes: 30 }),
      act({ id: 'reunion', kind: 'event', start_time: '15:00', duration_minutes: 60 }),
      act({ id: 'compras', duration_minutes: 45 }),
      act({ id: 'pagar', duration_minutes: 10, priority: 1 }),
    ];
    const plan = planDay({ date: '2026-12-18', activities: acts, profile: PROFILE, today: '2026-12-17', nowMin: 600 });
    expect(plan.placements).toEqual([
      { id: 'pagar', start_time: '08:40' },
      { id: 'compras', start_time: '09:00' },
    ]);
    expect(plan.overflow).toEqual([]);
    expect(plan.overlaps).toEqual([]);
  });

  it('detecta superposiciones y horarios muy justos', () => {
    const acts = [
      act({ id: 'a', start_time: '10:00', time_fixed: true, duration_minutes: 60 }),
      act({ id: 'b', start_time: '10:30', time_fixed: true }),
      act({ id: 'c', start_time: '11:05', time_fixed: true }),
    ];
    const plan = planDay({ date: '2026-12-18', activities: acts, profile: PROFILE, today: '2026-12-17', nowMin: 0 });
    expect(plan.overlaps).toEqual([['a', 'b']]);
    expect(plan.tight).toEqual([['a', 'c'], ['b', 'c']]);
  });

  it('no sobrecarga el día: lo de baja prioridad que no cabe queda fuera', () => {
    const acts = Array.from({ length: 12 }, (_, i) => act({ id: `t${i}`, duration_minutes: 90, priority: i < 2 ? 1 : 3 }));
    const plan = planDay({ date: '2026-12-18', activities: acts, profile: PROFILE, today: '2026-12-17', nowMin: 0 });
    expect(plan.placements.map((p) => p.id)).toContain('t0');
    expect(plan.placements.map((p) => p.id)).toContain('t1');
    expect(plan.overflow.length).toBeGreaterThan(3);
    expect(plan.loadPct).toBeLessThanOrEqual(90);
  });

  it('hoy no propone horas que ya pasaron', () => {
    const plan = planDay({
      date: '2026-12-17', activities: [act({ id: 'x', date: '2026-12-17' })], profile: PROFILE, today: '2026-12-17', nowMin: 14 * 60 + 2,
    });
    expect(plan.placements[0].start_time).toBe('14:10');
  });

  it('calcula el tiempo libre restante', () => {
    const acts = [act({ date: '2026-12-17', start_time: '19:00', time_fixed: true, duration_minutes: 60 }), act({ date: '2026-12-17', duration_minutes: 30 })];
    expect(remainingFreeMinutes({ activities: acts, profile: PROFILE, today: '2026-12-17', nowMin: 18 * 60 })).toBe(180 - 90);
  });
});

describe('distribute', () => {
  it('reparte pendientes en los próximos días sin pasarse de capacidad', () => {
    const items = Array.from({ length: 6 }, (_, i) => act({ id: `p${i}`, date: '2026-12-17', duration_minutes: 240, priority: 2 }));
    const { moves, unplaced } = distribute({
      items, startDate: '2026-12-18', days: 3, activities: items, profile: PROFILE, today: '2026-12-17', nowMin: 600,
    });
    expect(unplaced).toEqual([]);
    const perDay = moves.reduce<Record<string, number>>((acc, m) => ({ ...acc, [m.date]: (acc[m.date] ?? 0) + 1 }), {});
    expect(Object.values(perDay).every((c) => c <= 2)).toBe(true);
  });
});

describe('recurrence', () => {
  it('calcula la siguiente ocurrencia', () => {
    expect(nextOccurrence('2026-12-18', 'weekdays')).toBe('2026-12-21'); // viernes → lunes
    expect(nextOccurrence('2027-01-31', 'monthly')).toBe('2027-02-28');
    expect(addMonths('2028-02-29', 12)).toBe('2029-02-28');
    expect(occurrencesInRange(act({ date: '2026-12-17', recurrence: 'daily' }), '2026-12-17', '2026-12-20')).toHaveLength(4);
  });
});

describe('zonas horarias', () => {
  it('convierte hora local de Santiago a UTC (horario de verano -03)', () => {
    expect(zonedToUtc('2026-12-18', '08:00', 'America/Santiago').toISOString()).toBe('2026-12-18T11:00:00.000Z');
    expect(zonedToUtc('2026-07-10', '08:00', 'America/Santiago').toISOString()).toBe('2026-07-10T12:00:00.000Z');
    expect(todayIn('America/Santiago', new Date('2026-12-18T02:30:00Z'))).toBe('2026-12-17');
  });
});

describe('avisos', () => {
  const tz = { timezone: 'America/Santiago' };
  it('envía el aviso a la anticipación configurada y no antes', () => {
    const a = act({ id: 'col', date: '2026-12-18', start_time: '08:00', reminder_offsets: [15, 1440] });
    // 07:45 local = 10:45Z
    expect(dueActivityNotices([a], tz, new Date('2026-12-18T10:44:00Z'))).toHaveLength(0);
    const due = dueActivityNotices([a], tz, new Date('2026-12-18T10:46:00Z'));
    expect(due.map((d) => d.key)).toEqual(['a:col:2026-12-18:15']);
    expect(due[0].body).toBe('En 15 min · 08:00');
    // aviso del día anterior
    expect(dueActivityNotices([a], tz, new Date('2026-12-17T11:01:00Z')).map((d) => d.key)).toEqual(['a:col:2026-12-18:1440']);
  });

  it('avisa ocurrencias de actividades repetitivas aunque la anterior no se haya marcado', () => {
    const pill = act({ id: 'pill', date: '2026-12-15', start_time: '09:00', recurrence: 'daily', reminder_offsets: [0] });
    const due = dueActivityNotices([pill], tz, new Date('2026-12-18T12:05:00Z'));
    expect(due.map((d) => d.key)).toEqual(['a:pill:2026-12-18:0']);
  });

  it('no avisa actividades completadas', () => {
    const a = act({ status: 'done', start_time: '08:00', reminder_offsets: [0] });
    expect(dueActivityNotices([a], tz, new Date('2026-12-18T11:00:00Z'))).toHaveLength(0);
  });

  it('arma el resumen de la mañana', () => {
    const acts = [
      act({ date: '2026-12-18', title: 'Llevar a Tomás', start_time: '08:00', time_fixed: true }),
      act({ date: '2026-12-18', title: 'Pagar la luz', priority: 1 }),
      act({ date: '2026-12-15', title: 'Llamar al banco' }),
    ];
    const prof = { ...tz, morning_summary: true, morning_summary_time: '07:30', display_name: 'Ana' };
    const m = morningNotice(acts, prof, new Date('2026-12-18T10:31:00Z'));
    expect(m?.title).toBe('Buenos días, Ana ☀️');
    expect(m?.body).toBe('Hoy tienes 2 actividades. Primero: Llevar a Tomás a las 08:00. Lo más importante: Pagar la luz. 1 quedaron de días anteriores.');
    expect(morningNotice(acts, prof, new Date('2026-12-18T10:00:00Z'))).toBeNull();
  });
});

describe('repeticiones antiguas', () => {
  it('encuentra la ocurrencia de hoy aunque la serie empiece hace años', () => {
    const old = act({ date: '2022-01-03', recurrence: 'daily' });
    expect(occurrencesInRange(old, '2026-12-17', '2026-12-17')).toEqual(['2026-12-17']);
    const wk = act({ date: '2022-01-03', recurrence: 'weekly' }); // lunes
    expect(occurrencesInRange(wk, '2026-12-14', '2026-12-20')).toEqual(['2026-12-14']);
    const wd = act({ date: '2022-01-03', recurrence: 'weekdays' });
    expect(occurrencesInRange(wd, '2026-12-19', '2026-12-21')).toEqual(['2026-12-21']);
  });
});
