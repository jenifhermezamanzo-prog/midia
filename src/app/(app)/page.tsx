'use client';

import { useMemo, useState } from 'react';
import { ArrowRight, CalendarClock, Check, ChevronDown, Mic, Sparkles, Trash2, Wand2, CloudRain } from 'lucide-react';
import { PageHeader } from '@/components/AppShell';
import { ActivityRow } from '@/components/ActivityRow';
import { useData } from '@/components/DataProvider';
import { useUI } from '@/components/UIProvider';
import { activitiesOn, distribute, planDay, remainingFreeMinutes, sortByUrgency } from '@/lib/planner';
import { occurrencesInRange } from '@/lib/recurrence';
import { addDays, capitalize, formatDuration, formatLong, greeting, relativeDay, shortTime, toMinutes } from '@/lib/dates';
import type { Activity } from '@/lib/types';

export default function MiDiaPage() {
  const { snap, today, nowMin, applyMoves, toggleDone, deleteActivity, toast } = useData();
  const { openCapture, openPlan, openRelax } = useUI();
  const [quick, setQuick] = useState('');
  const [showDone, setShowDone] = useState(false);
  const acts = snap.activities;

  const pending = useMemo(() => activitiesOn(acts, today), [acts, today]);
  const doneToday = useMemo(() => acts.filter((a) => a.status === 'done' && a.date === today), [acts, today]);
  const birthdays = useMemo(() => acts.filter((a) => a.kind === 'birthday' && occurrencesInRange(a, today, today).length), [acts, today]);
  const overdue = useMemo(
    () =>
      acts
        .filter((a) => a.status === 'pending' && a.date && a.date < today && a.kind !== 'birthday' && (!a.recurrence || !occurrencesInRange(a, today, today).length))
        .sort(sortByUrgency),
    [acts, today],
  );
  const plan = useMemo(() => planDay({ date: today, activities: acts, profile: snap.profile, today, nowMin }), [acts, snap.profile, today, nowMin]);
  const free = remainingFreeMinutes({ activities: acts, profile: snap.profile, today, nowMin });
  const conflicts = new Set(plan.overlaps.flat());
  const suggested = new Map(plan.placements.map((p) => [p.id, p.start_time]));

  const timed = pending.filter((a) => a.start_time).sort((a, b) => (toMinutes(a.start_time) ?? 0) - (toMinutes(b.start_time) ?? 0));
  const untimed = pending.filter((a) => !a.start_time).sort(sortByUrgency);
  const important = [...pending].sort(sortByUrgency).filter((a) => a.priority === 1).slice(0, 3);
  const nextUp = timed.find((a) => (toMinutes(a.start_time) ?? 0) + a.duration_minutes > nowMin);

  const upcoming = useMemo(() => {
    const out: { a: Activity; date: string }[] = [];
    for (let i = 1; i <= 7; i++) {
      const d = addDays(today, i);
      for (const a of acts) {
        if (a.status !== 'pending') continue;
        if (!(a.start_time || a.kind !== 'task' || a.priority === 1)) continue;
        if (occurrencesInRange(a, d, d).length && !(a.recurrence === 'daily' || a.recurrence === 'weekdays')) out.push({ a, date: d });
      }
    }
    return out.sort((x, y) => (x.date === y.date ? (toMinutes(x.a.start_time) ?? 9999) - (toMinutes(y.a.start_time) ?? 9999) : x.date < y.date ? -1 : 1)).slice(0, 8);
  }, [acts, today]);

  const name = snap.profile.display_name;
  const total = pending.length + doneToday.length;

  function spreadOverdue() {
    const { moves, unplaced } = distribute({ items: overdue, startDate: today, days: 4, activities: acts, profile: snap.profile, today, nowMin });
    applyMoves([...moves, ...unplaced.map((id) => ({ id, date: addDays(today, 4) }))]);
    toast('Repartí los pendientes en los próximos días');
  }

  return (
    <>
      <PageHeader eyebrow={capitalize(formatLong(today))} title={`${greeting(nowMin)}${name ? `, ${name}` : ''}`} />

      <form
        className="quick"
        onSubmit={(e) => {
          e.preventDefault();
          if (quick.trim()) {
            openCapture(quick);
            setQuick('');
          } else openCapture();
        }}
      >
        <input
          value={quick}
          onChange={(e) => setQuick(e.target.value)}
          placeholder="Anota algo… «mañana pagar la luz y llamar a mamá a las 6»"
          aria-label="Anotar rápido"
          enterKeyHint="done"
        />
        <button type="button" className="icon-btn" aria-label="Dictar por voz" onClick={() => openCapture()} style={{ color: 'var(--primary)' }}>
          <Mic />
        </button>
        <button type="submit" className="btn btn-primary btn-sm" aria-label="Organizar">
          <Sparkles />
        </button>
      </form>

      <div className="stat-row" style={{ marginTop: 16 }}>
        <div className="stat"><b>{pending.length}</b><span>Pendientes</span></div>
        <div className="stat"><b>{doneToday.length}</b><span>Completadas</span></div>
        <div className="stat"><b>{free >= 60 ? `${Math.floor(free / 60)}h${free % 60 ? ` ${free % 60}` : ''}` : `${free}m`}</b><span>Tiempo libre</span></div>
      </div>

      {birthdays.length > 0 && (
        <div className="card accent" style={{ marginTop: 16 }}>
          <div className="row">
            <span style={{ fontSize: '1.6rem' }} aria-hidden>🎂</span>
            <div className="grow">
              <b>Hoy: {birthdays.map((b) => b.title.replace(/^cumplea[ñn]os de (la |el )?/i, '')).join(', ')}</b>
              <div className="small muted">Un mensaje a tiempo vale mucho.</div>
            </div>
          </div>
        </div>
      )}

      {overdue.length > 0 && (
        <section className="card warn" style={{ marginTop: 16 }} aria-labelledby="overdue-h">
          <div className="section-head" style={{ marginBottom: 4 }}>
            <h2 className="h3" id="overdue-h">¿Lo movemos? · {overdue.length} {overdue.length === 1 ? 'quedó' : 'quedaron'} pendiente{overdue.length > 1 ? 's' : ''}</h2>
            {overdue.length > 1 && (
              <button className="link-btn" onClick={spreadOverdue}>Repartir todo</button>
            )}
          </div>
          <p className="small muted" style={{ margin: '0 0 6px' }}>Sin culpa: elige qué hacer con cada una.</p>
          <div className="items">
            {overdue.slice(0, 5).map((a) => (
              <div key={a.id} className="item" style={{ alignItems: 'center', flexWrap: 'wrap', rowGap: 8 }}>
                <div style={{ flex: '1 1 220px', minWidth: 0 }}>
                  <div className="item-title">{a.title}</div>
                  <div className="item-meta">Era para {relativeDay(a.date!, today).toLowerCase()}{a.start_time ? ` · ${shortTime(a.start_time)}` : ''}</div>
                </div>
                <div className="row" style={{ gap: 4 }}>
                  <button className="btn btn-sm btn-soft" onClick={() => applyMoves([{ id: a.id, date: today }])}>Hoy</button>
                  <button className="btn btn-sm btn-ghost" onClick={() => applyMoves([{ id: a.id, date: addDays(today, 1) }])}>Mañana</button>
                  <label className="icon-btn sm" title="Elegir día" style={{ position: 'relative' }}>
                    <CalendarClock />
                    <input
                      type="date"
                      min={today}
                      aria-label={`Elegir día para «${a.title}»`}
                      style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}
                      onChange={(e) => e.target.value && applyMoves([{ id: a.id, date: e.target.value }])}
                    />
                  </label>
                  <button className="icon-btn sm" aria-label={`Ya hice «${a.title}»`} title="Ya lo hice" onClick={() => toggleDone(a.id)}><Check /></button>
                  <button className="icon-btn sm" aria-label={`Eliminar «${a.title}»`} title="Ya no es necesario" onClick={() => deleteActivity(a.id)}><Trash2 /></button>
                </div>
              </div>
            ))}
          </div>
          {overdue.length > 5 && <p className="tiny muted" style={{ margin: '6px 0 0' }}>y {overdue.length - 5} más.</p>}
        </section>
      )}

      <div className="grid-2 section">
        <section className="card" aria-labelledby="agenda-h">
          <div className="section-head">
            <h2 className="h2" id="agenda-h">Agenda de hoy</h2>
            {untimed.length > 0 && (
              <button className="btn btn-sm btn-soft" onClick={() => openPlan(today)}>
                <Wand2 /> Organizar mi día
              </button>
            )}
          </div>

          {nextUp && (
            <div className="banner" style={{ marginBottom: 6 }}>
              <ArrowRight /> {toMinutes(nextUp.start_time)! <= nowMin ? 'Ahora' : `A las ${shortTime(nextUp.start_time)}`}: {nextUp.title}
            </div>
          )}

          {total === 0 ? (
            <div className="empty">
              <b>Tu día está despejado</b>
              Toca «Anotar» y escribe lo que tengas pendiente, como se lo dirías a alguien.
            </div>
          ) : pending.length === 0 ? (
            <div className="empty">
              <b>¡Terminaste todo lo de hoy! 🎉</b>
              Date un respiro. Te lo ganaste.
            </div>
          ) : (
            <div className="items">
              {timed.map((a) => (
                <ActivityRow key={a.id} a={a} occurrence={today} conflict={conflicts.has(a.id)} />
              ))}
              {untimed.length > 0 && timed.length > 0 && <div className="eyebrow" style={{ marginTop: 14 }}>Sin hora</div>}
              {untimed.map((a) => (
                <ActivityRow key={a.id} a={a} occurrence={today} suggestedTime={suggested.get(a.id)} />
              ))}
            </div>
          )}

          {plan.overflow.length > 0 && untimed.length > 0 && (
            <p className="small" style={{ color: 'var(--warn)', margin: '10px 0 0' }}>
              Hoy tienes más de lo que cabe con calma ({formatDuration(untimed.reduce((s, a) => s + a.duration_minutes, 0))} sin hora y {formatDuration(free)} libres).
            </p>
          )}

          {doneToday.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <button className="link-btn row" onClick={() => setShowDone(!showDone)} aria-expanded={showDone}>
                <ChevronDown size={16} style={{ transform: showDone ? 'rotate(180deg)' : undefined, transition: 'transform .2s' }} />
                Completadas ({doneToday.length})
              </button>
              {showDone && (
                <div className="items">
                  {doneToday.map((a) => <ActivityRow key={a.id} a={a} />)}
                </div>
              )}
            </div>
          )}

          {pending.length > 0 && (
            <button className="btn btn-ghost btn-block" style={{ marginTop: 14 }} onClick={openRelax}>
              <CloudRain /> Hoy no me da
            </button>
          )}
        </section>

        <div className="stack" style={{ gap: 16 }}>
          {important.length > 0 && (
            <section className="card" aria-labelledby="imp-h">
              <h2 className="h2" id="imp-h" style={{ marginBottom: 6 }}>Lo más importante</h2>
              <div className="items">
                {important.map((a) => <ActivityRow key={a.id} a={a} occurrence={today} showTime={false} />)}
              </div>
            </section>
          )}

          <section className="card" aria-labelledby="up-h">
            <h2 className="h2" id="up-h" style={{ marginBottom: 6 }}>Próximos días</h2>
            {upcoming.length === 0 ? (
              <p className="muted small" style={{ margin: 0 }}>Nada agendado para la próxima semana.</p>
            ) : (
              <div className="items">
                {upcoming.map(({ a, date }) => (
                  <ActivityRow key={a.id + date} a={a} occurrence={date} showDate showTime={false} />
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
