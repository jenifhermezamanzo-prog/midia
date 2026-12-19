'use client';

import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Wand2 } from 'lucide-react';
import { PageHeader } from '@/components/AppShell';
import { ActivityRow } from '@/components/ActivityRow';
import { useData } from '@/components/DataProvider';
import { useUI } from '@/components/UIProvider';
import type { Activity } from '@/lib/types';
import { occurrencesInRange } from '@/lib/recurrence';
import { planDay } from '@/lib/planner';
import {
  MONTHS, WEEKDAYS_SHORT, addDays, addMonths, capitalize, formatLong, parts, shortTime,
  startOfMonth, startOfWeek, toMinutes, weekday,
} from '@/lib/dates';

type View = 'day' | 'week' | 'month';
type Entry = { a: Activity; date: string };

const HOUR_PX = 56;

export default function CalendarPage() {
  const { snap, today, nowMin, category } = useData();
  const { openEditor, openPlan } = useUI();
  const [view, setView] = useState<View>('week');
  const [cursor, setCursor] = useState(today);

  const range = useMemo(() => {
    if (view === 'day') return [cursor, cursor];
    if (view === 'week') {
      const s = startOfWeek(cursor);
      return [s, addDays(s, 6)];
    }
    const s = startOfWeek(startOfMonth(cursor));
    return [s, addDays(s, 41)];
  }, [view, cursor]);

  const byDate = useMemo(() => {
    const map = new Map<string, Entry[]>();
    for (const a of snap.activities) {
      for (const d of occurrencesInRange(a, range[0], range[1])) {
        if (!map.has(d)) map.set(d, []);
        map.get(d)!.push({ a, date: d });
      }
    }
    for (const list of map.values()) {
      list.sort((x, y) => (toMinutes(x.a.start_time) ?? -1) - (toMinutes(y.a.start_time) ?? -1));
    }
    return map;
  }, [snap.activities, range]);

  function step(dir: number) {
    if (view === 'day') setCursor(addDays(cursor, dir));
    else if (view === 'week') setCursor(addDays(cursor, 7 * dir));
    else setCursor(addMonths(startOfMonth(cursor), dir));
  }

  const [cy, cm] = parts(cursor);
  const title =
    view === 'day'
      ? capitalize(formatLong(cursor))
      : view === 'month'
        ? `${capitalize(MONTHS[cm - 1])} ${cy}`
        : (() => {
            const [s, e] = range;
            const [, sm, sd] = parts(s);
            const [, em, ed] = parts(e);
            return sm === em ? `${sd} – ${ed} de ${MONTHS[em - 1]}` : `${sd} ${MONTHS[sm - 1].slice(0, 3)} – ${ed} ${MONTHS[em - 1].slice(0, 3)}`;
          })();

  const color = (a: Activity) => category(a.category_id)?.color ?? 'var(--primary)';

  return (
    <>
      <PageHeader title="Calendario" />
      <div className="cal-head">
        <div className="seg" role="group" aria-label="Vista">
          {(['day', 'week', 'month'] as View[]).map((v) => (
            <button key={v} aria-pressed={view === v} onClick={() => setView(v)}>
              {v === 'day' ? 'Día' : v === 'week' ? 'Semana' : 'Mes'}
            </button>
          ))}
        </div>
        <div className="cal-nav">
          <button className="icon-btn" onClick={() => step(-1)} aria-label="Anterior"><ChevronLeft /></button>
          <button className="btn btn-sm btn-ghost" onClick={() => setCursor(today)}>Hoy</button>
          <button className="icon-btn" onClick={() => step(1)} aria-label="Siguiente"><ChevronRight /></button>
        </div>
      </div>
      <h2 className="h2" style={{ marginBottom: 14 }} aria-live="polite">{title}</h2>

      {view === 'month' && (
        <div className="month" role="grid" aria-label={title}>
          {[1, 2, 3, 4, 5, 6, 0].map((d) => (
            <div key={d} className="month-dow" role="columnheader">{WEEKDAYS_SHORT[d]}</div>
          ))}
          {Array.from({ length: 42 }, (_, i) => addDays(range[0], i)).map((d) => {
            const [, m, day] = parts(d);
            const list = byDate.get(d) ?? [];
            const out = m !== cm;
            if (i42Hidden(d, range[0], cursor)) return null;
            return (
              <button
                key={d}
                role="gridcell"
                className={`mday${out ? ' out' : ''}${d === today ? ' today' : ''}`}
                onClick={() => {
                  setCursor(d);
                  setView('day');
                }}
                aria-label={`${formatLong(d)}: ${list.length} actividades`}
              >
                <span className="mnum">{day}</span>
                {list.slice(0, 3).map(({ a }) => (
                  <span key={a.id} className={`mchip${a.status === 'done' ? ' done' : ''}`} style={{ ['--c' as string]: color(a) }}>
                    {a.kind === 'birthday' ? '🎂 ' : a.start_time ? `${shortTime(a.start_time)} ` : ''}{a.title}
                  </span>
                ))}
                {list.length > 3 && <span className="tiny muted">+{list.length - 3} más</span>}
                <span className="mdots">
                  {list.slice(0, 4).map(({ a }) => <span key={a.id} className="dot" style={{ background: color(a), width: 6, height: 6 }} />)}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {view === 'week' && (
        <div className="week">
          {Array.from({ length: 7 }, (_, i) => addDays(range[0], i)).map((d) => {
            const list = byDate.get(d) ?? [];
            const [, , day] = parts(d);
            return (
              <div key={d} className={`wday${d === today ? ' today' : ''}`}>
                <div className="wday-h">
                  <button onClick={() => { setCursor(d); setView('day'); }}>
                    {capitalize(WEEKDAYS_SHORT[weekday(d)])} {day}
                  </button>
                  <button className="icon-btn sm" aria-label={`Agregar el ${formatLong(d)}`} onClick={() => openEditor(undefined, { date: d })}>
                    <Plus />
                  </button>
                </div>
                {list.length === 0 && <span className="tiny muted">Libre</span>}
                {list.map(({ a }) => (
                  <button key={a.id} className={`witem${a.status === 'done' ? ' done' : ''}`} style={{ ['--c' as string]: color(a) }} onClick={() => openEditor(a)}>
                    {a.kind === 'birthday' ? '🎂 ' : a.start_time ? <b>{shortTime(a.start_time)}</b> : null}
                    {a.title}
                  </button>
                ))}
              </div>
            );
          })}
        </div>
      )}

      {view === 'day' && <DayView date={cursor} entries={byDate.get(cursor) ?? []} color={color} nowMin={cursor === today ? nowMin : null} onPlan={() => openPlan(cursor)} plan={planDay({ date: cursor, activities: snap.activities, profile: snap.profile, today, nowMin })} />}
    </>
  );
}

// En la vista mensual se ocultan semanas completas que no pertenecen al mes.
function i42Hidden(d: string, start: string, cursor: string) {
  const idx = Math.round((Date.parse(d) - Date.parse(start)) / 86400000);
  const rowStart = addDays(start, idx - (idx % 7));
  const [, m] = parts(cursor);
  const rowHasMonth = Array.from({ length: 7 }, (_, i) => parts(addDays(rowStart, i))[1]).includes(m);
  return !rowHasMonth;
}

function DayView({
  date, entries, color, nowMin, onPlan, plan,
}: {
  date: string;
  entries: Entry[];
  color: (a: Activity) => string;
  nowMin: number | null;
  onPlan: () => void;
  plan: ReturnType<typeof planDay>;
}) {
  const { snap } = useData();
  const { openEditor } = useUI();
  const timed = entries.filter((e) => e.a.start_time && e.a.kind !== 'birthday');
  const untimed = entries.filter((e) => !e.a.start_time || e.a.kind === 'birthday');
  const startH = Math.min(Math.floor((toMinutes(snap.profile.day_start) ?? 480) / 60), ...timed.map((e) => Math.floor(toMinutes(e.a.start_time)! / 60)));
  const endH = Math.max(Math.ceil((toMinutes(snap.profile.day_end) ?? 1260) / 60), ...timed.map((e) => Math.ceil((toMinutes(e.a.start_time)! + e.a.duration_minutes) / 60)));
  const hours = Array.from({ length: Math.max(1, endH - startH) }, (_, i) => startH + i);
  const clash = new Set(plan.overlaps.flat());

  // Columnas para actividades que se cruzan
  const sorted = [...timed].sort((x, y) => toMinutes(x.a.start_time)! - toMinutes(y.a.start_time)!);
  const cols: { e: Entry; col: number; of: number }[] = [];
  let group: { e: Entry; col: number }[] = [];
  let groupEnd = -1;
  const flush = () => {
    const of = Math.max(1, ...group.map((g) => g.col + 1));
    group.forEach((g) => cols.push({ ...g, of }));
    group = [];
  };
  for (const e of sorted) {
    const s = toMinutes(e.a.start_time)!;
    if (s >= groupEnd) {
      flush();
      groupEnd = -1;
    }
    const used = new Set(group.filter((g) => toMinutes(g.e.a.start_time)! + g.e.a.duration_minutes > s).map((g) => g.col));
    let col = 0;
    while (used.has(col)) col++;
    group.push({ e, col });
    groupEnd = Math.max(groupEnd, s + e.a.duration_minutes);
  }
  flush();

  return (
    <div className="grid-2">
      <div className="card" style={{ padding: '18px 14px 18px 8px' }}>
        <div className="timeline" style={{ height: hours.length * HOUR_PX }}>
          {hours.map((h) => (
            <div key={h} className="hour"><span>{String(h).padStart(2, '0')}:00</span></div>
          ))}
          {nowMin !== null && nowMin >= startH * 60 && nowMin <= endH * 60 && (
            <div className="now-line" style={{ top: ((nowMin - startH * 60) / 60) * HOUR_PX }} aria-hidden />
          )}
          {cols.map(({ e, col, of }) => {
            const s = toMinutes(e.a.start_time)!;
            const top = ((s - startH * 60) / 60) * HOUR_PX;
            const h = Math.max(26, (e.a.duration_minutes / 60) * HOUR_PX - 3);
            return (
              <button
                key={e.a.id}
                className={`block${e.a.status === 'done' ? ' done' : ''}${clash.has(e.a.id) ? ' clash' : ''}`}
                style={{ top, height: h, ['--c' as string]: color(e.a), left: `calc(8px + ${(col / of) * 100}%)`, width: `calc(${100 / of}% - 12px)`, right: 'auto' }}
                onClick={() => openEditor(e.a)}
              >
                <b>{e.a.title}</b>
                {h > 40 && <span className="tiny muted">{shortTime(e.a.start_time)} · {e.a.duration_minutes} min</span>}
              </button>
            );
          })}
        </div>
      </div>
      <div className="card">
        <div className="section-head">
          <h3 className="h3">Sin hora</h3>
          {untimed.some((e) => e.a.status === 'pending' && e.a.kind !== 'birthday') && (
            <button className="btn btn-sm btn-soft" onClick={onPlan}><Wand2 /> Organizar</button>
          )}
        </div>
        {untimed.length === 0 ? (
          <p className="muted small" style={{ margin: 0 }}>Todo tiene horario.</p>
        ) : (
          <div className="items">
            {untimed.map((e) => <ActivityRow key={e.a.id} a={e.a} occurrence={date} showTime={false} />)}
          </div>
        )}
        <div className="row between small muted" style={{ marginTop: 12 }}>
          <span>Ocupación: {plan.loadPct}%</span>
          {plan.overlaps.length > 0 && <span style={{ color: 'var(--danger)', fontWeight: 700 }}>{plan.overlaps.length} cruce(s) de horario</span>}
        </div>
      </div>
    </div>
  );
}

