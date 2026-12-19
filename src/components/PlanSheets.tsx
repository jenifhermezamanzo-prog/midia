'use client';

import { useMemo, useState } from 'react';
import { AlertTriangle, ArrowRight, Lock, Sparkles } from 'lucide-react';
import type { Activity } from '@/lib/types';
import { distribute, isFixed, planDay, activitiesOn } from '@/lib/planner';
import { addDays, capitalize, formatDuration, formatLong, fromMinutes, relativeDay, shortTime, toMinutes } from '@/lib/dates';
import { Sheet } from './Sheet';
import { useData } from './DataProvider';

function LoadBar({ pct }: { pct: number }) {
  return (
    <div className={`load${pct > 95 ? ' over' : pct > 80 ? ' high' : ''}`} role="meter" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Carga del día">
      <i style={{ width: `${Math.min(100, pct)}%` }} />
    </div>
  );
}

/** Planificador automático de un día. */
export function PlanSheet({ date, onClose }: { date: string; onClose: () => void }) {
  const { snap, today, nowMin, applyMoves, toast } = useData();
  const [spread, setSpread] = useState(true);
  const byId = (id: string) => snap.activities.find((a) => a.id === id)!;

  const plan = useMemo(
    () => planDay({ date, activities: snap.activities, profile: snap.profile, today, nowMin }),
    [date, snap.activities, snap.profile, today, nowMin],
  );
  const spreadPlan = useMemo(
    () =>
      distribute({
        items: plan.overflow.map(byId),
        startDate: addDays(date, 1),
        days: 5,
        activities: snap.activities,
        profile: snap.profile,
        today,
        nowMin,
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [plan, snap.activities],
  );

  const timeline = [
    ...plan.fixed.map((f) => ({ id: f.id, start: f.start, fixed: true })),
    ...plan.placements.map((p) => ({ id: p.id, start: toMinutes(p.start_time)!, fixed: false })),
  ].sort((a, b) => a.start - b.start);

  function apply() {
    applyMoves(plan.placements.map((p) => ({ id: p.id, date, start_time: p.start_time })), false);
    if (spread && spreadPlan.moves.length) applyMoves(spreadPlan.moves);
    toast(plan.placements.length ? 'Tu día quedó organizado' : 'Listo');
    onClose();
  }

  const nothing = !plan.placements.length && !plan.overflow.length;

  return (
    <Sheet
      title={`Organizar ${date === today ? 'mi día' : capitalize(formatLong(date))}`}
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn btn-primary grow" onClick={apply} disabled={nothing}>
            <Sparkles /> Aplicar propuesta
          </button>
        </>
      }
    >
      <div className="stack">
        <div>
          <div className="row between small" style={{ marginBottom: 6 }}>
            <span style={{ fontWeight: 700 }}>Ocupación del día: {plan.loadPct}%</span>
            <span className="muted">Libre: {formatDuration(plan.freeMinutes)}</span>
          </div>
          <LoadBar pct={plan.loadPct} />
          <p className="tiny muted" style={{ marginTop: 6 }}>
            Dejo {snap.profile.buffer_minutes} min entre actividades y no lleno más del 85 % de tu tiempo libre.
          </p>
        </div>

        {plan.overlaps.length > 0 && (
          <div className="card warn" style={{ padding: 14 }}>
            <div className="row" style={{ fontWeight: 700, color: 'var(--warn)' }}>
              <AlertTriangle size={18} /> Hay actividades que se cruzan
            </div>
            <ul className="small" style={{ margin: '8px 0 0', paddingLeft: 18 }}>
              {plan.overlaps.map(([a, b]) => (
                <li key={a + b}>
                  {shortTime(byId(a).start_time)} {byId(a).title} y {shortTime(byId(b).start_time)} {byId(b).title}
                </li>
              ))}
            </ul>
            <p className="tiny muted" style={{ margin: '6px 0 0' }}>Toca una de ellas en tu agenda para cambiarle la hora.</p>
          </div>
        )}
        {plan.tight.length > 0 && !plan.overlaps.length && (
          <p className="small" style={{ color: 'var(--warn)', margin: 0 }}>
            Ojo: {plan.tight.length === 1 ? 'hay dos actividades' : 'hay actividades'} con menos de {snap.profile.buffer_minutes} min entre una y otra.
          </p>
        )}

        {nothing ? (
          <div className="empty">
            <b>No hay nada sin hora que ordenar</b>
            Todo lo de este día ya tiene su horario.
          </div>
        ) : (
          <div>
            <h3 className="h3" style={{ marginBottom: 6 }}>Propuesta</h3>
            <div className="items">
              {timeline.map((t) => {
                const a = byId(t.id);
                return (
                  <div key={t.id} className="item" style={{ opacity: t.fixed ? 0.6 : 1 }}>
                    <span className="item-time">{fromMinutes(t.start)}</span>
                    <div className="grow">
                      <div className="item-title">{a.title}</div>
                      <div className="item-meta">
                        {formatDuration(a.duration_minutes)}
                        {t.fixed ? (
                          <span className="row" style={{ gap: 4 }}><Lock size={12} /> ya tenía hora</span>
                        ) : (
                          <span className="tag ok">Nuevo horario</span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {plan.overflow.length > 0 && (
          <div className="card soft" style={{ padding: 14 }}>
            <h3 className="h3">No cabe sin sobrecargar el día</h3>
            <ul className="small" style={{ margin: '8px 0', paddingLeft: 18 }}>
              {plan.overflow.map((id) => {
                const mv = spreadPlan.moves.find((m) => m.id === id);
                return (
                  <li key={id}>
                    {byId(id).title}
                    {spread && mv && <span className="muted"> → {relativeDay(mv.date, today)}</span>}
                  </li>
                );
              })}
            </ul>
            <label className="row small" style={{ fontWeight: 600 }}>
              <span className="switch">
                <input type="checkbox" checked={spread} onChange={(e) => setSpread(e.target.checked)} />
                <span />
              </span>
              Repartir en los próximos días
            </label>
          </div>
        )}
      </div>
    </Sheet>
  );
}

/** "Hoy no me da": deja solo lo esencial y reparte el resto. */
export function RelaxSheet({ onClose }: { onClose: () => void }) {
  const { snap, today, nowMin, applyMoves, toast } = useData();
  const todays = useMemo(
    () => activitiesOn(snap.activities, today).filter((a) => !a.recurrence),
    [snap.activities, today],
  );
  const [keep, setKeep] = useState<Record<string, boolean>>(() =>
    Object.fromEntries(todays.map((a) => [a.id, a.priority === 1 || (isFixed(a) && a.kind === 'event')])),
  );
  const moving = todays.filter((a) => !keep[a.id]);
  const result = useMemo(
    () =>
      distribute({ items: moving, startDate: addDays(today, 1), days: 5, activities: snap.activities, profile: snap.profile, today, nowMin }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [moving.map((m) => m.id).join(), snap.activities],
  );
  const target = (a: Activity) => result.moves.find((m) => m.id === a.id)?.date;

  function apply() {
    const moves = [
      ...result.moves,
      ...result.unplaced.map((id) => ({ id, date: addDays(today, 6) })),
    ];
    applyMoves(moves);
    const left = todays.length - moving.length;
    toast(left ? `Listo. Hoy te quedan ${left} ${left === 1 ? 'cosa' : 'cosas'}.` : 'Listo. Hoy descansa.');
    onClose();
  }

  return (
    <Sheet
      title="Hoy no me da"
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onClose}>Cancelar</button>
          <button className="btn btn-primary grow" onClick={apply} disabled={!moving.length}>
            Mover {moving.length || ''} a otros días
          </button>
        </>
      }
    >
      <p className="muted" style={{ marginTop: -4 }}>
        Está bien tener días así. Deja solo lo esencial; el resto lo reparto en los próximos días según el espacio que tengas.
      </p>
      {!todays.length ? (
        <div className="empty"><b>Hoy no tienes pendientes</b>Aprovecha para descansar.</div>
      ) : (
        <div className="items">
          {todays.map((a) => (
            <label key={a.id} className="item" style={{ alignItems: 'center', cursor: 'pointer' }}>
              <span className="switch">
                <input type="checkbox" checked={!!keep[a.id]} onChange={(e) => setKeep({ ...keep, [a.id]: e.target.checked })} aria-label={`Mantener «${a.title}» hoy`} />
                <span />
              </span>
              <div className="grow">
                <div className="item-title">{a.title}</div>
                <div className="item-meta">
                  {a.start_time && <span>{shortTime(a.start_time)}</span>}
                  {a.priority === 1 && <span className="tag p1">Importante</span>}
                  {keep[a.id] ? (
                    <span>Se queda hoy</span>
                  ) : (
                    <span className="row" style={{ gap: 4, color: 'var(--primary)', fontWeight: 700 }}>
                      <ArrowRight size={13} /> {target(a) ? relativeDay(target(a)!, today) : 'Próxima semana'}
                    </span>
                  )}
                </div>
              </div>
            </label>
          ))}
        </div>
      )}
    </Sheet>
  );
}
