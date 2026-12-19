'use client';

import { useState } from 'react';
import { CalendarPlus, Check, MoreHorizontal, Plus, Trash2, Trophy, CalendarCheck } from 'lucide-react';
import { PageHeader } from '@/components/AppShell';
import { useData } from '@/components/DataProvider';
import { Sheet } from '@/components/Sheet';
import { uid } from '@/lib/store/seed';
import type { Goal, Horizon } from '@/lib/types';
import { addDays, diffDays, relativeDay, formatShort, capitalize } from '@/lib/dates';

const HORIZONS: { key: Horizon; label: string; hint: string }[] = [
  { key: 'short', label: 'Corto plazo', hint: 'Semanas' },
  { key: 'medium', label: 'Mediano plazo', hint: 'Meses' },
  { key: 'long', label: 'Largo plazo', hint: 'Un año o más' },
];

export default function GoalsPage() {
  const { snap } = useData();
  const [tab, setTab] = useState<Horizon | 'achieved'>('short');
  const [editing, setEditing] = useState<Goal | null>(null);
  const goals = snap.goals.filter((g) => (tab === 'achieved' ? g.status === 'achieved' : g.status === 'active' && g.horizon === tab));

  return (
    <>
      <PageHeader
        title="Objetivos"
        actions={
          <button className="btn btn-sm btn-primary" onClick={() => setEditing({ id: uid(), title: '', description: null, horizon: tab === 'achieved' ? 'short' : tab, target_date: null, status: 'active' })}>
            <Plus /> Nuevo
          </button>
        }
      />
      <p className="muted" style={{ marginTop: -8 }}>Divide cada meta en pasos pequeños y agéndalos cuando puedas.</p>
      <div className="chips scroll" style={{ margin: '14px -18px 18px' }}>
        {HORIZONS.map((h) => (
          <button key={h.key} className="chip" aria-pressed={tab === h.key} onClick={() => setTab(h.key)}>
            {h.label}
            <span className="tiny" style={{ opacity: 0.7 }}>{snap.goals.filter((g) => g.status === 'active' && g.horizon === h.key).length || ''}</span>
          </button>
        ))}
        <button className="chip" aria-pressed={tab === 'achieved'} onClick={() => setTab('achieved')}><Trophy size={15} /> Logrados</button>
      </div>

      {goals.length === 0 ? (
        <div className="card empty">
          {tab === 'achieved' ? (
            <><b>Aún no hay metas logradas</b>Cuando completes una, aparecerá aquí.</>
          ) : (
            <><b>Sin objetivos de {HORIZONS.find((h) => h.key === tab)?.label.toLowerCase()}</b>¿Qué te gustaría lograr? Ej: «Ahorrar para las vacaciones», «Aprender inglés».</>
          )}
        </div>
      ) : (
        <div className="stack" style={{ gap: 16 }}>
          {goals.map((g) => <GoalCard key={g.id} goal={g} onEdit={() => setEditing(g)} />)}
        </div>
      )}

      {editing && <GoalEditor goal={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function GoalCard({ goal, onEdit }: { goal: Goal; onEdit: () => void }) {
  const { snap, today, saveStep, deleteStep, scheduleStep, saveGoal, toast } = useData();
  const [text, setText] = useState('');
  const [picking, setPicking] = useState<string | null>(null);
  const steps = snap.goal_steps.filter((s) => s.goal_id === goal.id).sort((a, b) => a.position - b.position);
  const done = steps.filter((s) => s.done).length;
  const pct = steps.length ? Math.round((done / steps.length) * 100) : 0;
  const days = goal.target_date ? diffDays(goal.target_date, today) : null;

  function add(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    saveStep({ id: uid(), goal_id: goal.id, title: text.trim().slice(0, 200), done: false, activity_id: null, position: steps.length });
    setText('');
  }

  function toggle(id: string) {
    const s = steps.find((x) => x.id === id)!;
    saveStep({ ...s, done: !s.done });
    if (!s.done && done + 1 === steps.length && goal.status === 'active') {
      toast('¡Completaste todos los pasos!', { label: 'Marcar logrado', run: () => saveGoal({ ...goal, status: 'achieved' }) });
    }
  }

  return (
    <section className="card" aria-label={goal.title}>
      <div className="row" style={{ alignItems: 'flex-start' }}>
        <div className="grow">
          <h2 className="h2">{goal.status === 'achieved' && '🏆 '}{goal.title}</h2>
          {goal.description && <p className="small muted" style={{ margin: '4px 0 0' }}>{goal.description}</p>}
          <div className="item-meta" style={{ marginTop: 6 }}>
            {goal.target_date && (
              <span className={days !== null && days < 0 && goal.status === 'active' ? 'tag p1' : 'tag'}>
                <CalendarCheck size={12} /> {capitalize(formatShort(goal.target_date))}
                {goal.status === 'active' && days !== null && (days >= 0 ? ` · faltan ${days} días` : ' · fecha pasada')}
              </span>
            )}
            <span>{done} de {steps.length} pasos</span>
          </div>
        </div>
        <button className="icon-btn sm" aria-label="Opciones del objetivo" onClick={onEdit}><MoreHorizontal /></button>
      </div>
      <div className="row" style={{ marginTop: 12 }}>
        <div className="progress grow" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progreso"><i style={{ width: `${pct}%` }} /></div>
        <b className="small" style={{ minWidth: 38, textAlign: 'right' }}>{pct}%</b>
      </div>

      <div className="items" style={{ marginTop: 8 }}>
        {steps.map((s) => {
          const act = s.activity_id ? snap.activities.find((a) => a.id === s.activity_id) : null;
          return (
            <div key={s.id} className={`item${s.done ? ' done' : ''}`} style={{ alignItems: 'center' }}>
              <button className={`check${s.done ? ' on' : ''}`} aria-pressed={s.done} aria-label={s.done ? `Desmarcar ${s.title}` : `Completar ${s.title}`} onClick={() => toggle(s.id)}>
                <Check strokeWidth={3} />
              </button>
              <div className="grow">
                <div className="item-title" style={{ fontWeight: 550 }}>{s.title}</div>
                {act?.date && !s.done && <div className="item-meta">Agendado: {relativeDay(act.date, today)}</div>}
              </div>
              {!s.done && !act && (
                picking === s.id ? (
                  <div className="row" style={{ gap: 4 }}>
                    <button className="btn btn-sm btn-soft" onClick={() => { scheduleStep(s.id, today); setPicking(null); }}>Hoy</button>
                    <button className="btn btn-sm btn-ghost" onClick={() => { scheduleStep(s.id, addDays(today, 1)); setPicking(null); }}>Mañana</button>
                    <input type="date" className="input" min={today} style={{ width: 150, minHeight: 36 }} aria-label="Elegir día" onChange={(e) => { if (e.target.value) { scheduleStep(s.id, e.target.value); setPicking(null); } }} />
                  </div>
                ) : (
                  <button className="icon-btn sm" aria-label={`Agendar ${s.title}`} title="Agendar" onClick={() => setPicking(s.id)}><CalendarPlus /></button>
                )
              )}
              <button className="icon-btn sm" aria-label={`Eliminar paso ${s.title}`} onClick={() => deleteStep(s.id)}><Trash2 /></button>
            </div>
          );
        })}
      </div>
      {goal.status === 'active' && (
        <form className="row" onSubmit={add} style={{ marginTop: 10 }}>
          <input className="input grow" value={text} onChange={(e) => setText(e.target.value)} placeholder="Agregar un paso pequeño…" aria-label="Nuevo paso" maxLength={200} />
          <button className="btn btn-soft" disabled={!text.trim()} aria-label="Agregar paso"><Plus /></button>
        </form>
      )}
    </section>
  );
}

function GoalEditor({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const { snap, saveGoal, deleteGoal } = useData();
  const [g, setG] = useState(goal);
  const isNew = !snap.goals.some((x) => x.id === goal.id);
  const [confirm, setConfirm] = useState(false);
  const save = () => {
    saveGoal({ ...g, title: g.title.trim(), description: g.description?.trim() || null });
    onClose();
  };
  return (
    <Sheet
      title={isNew ? 'Nuevo objetivo' : 'Editar objetivo'}
      onClose={onClose}
      footer={
        <>
          {!isNew && (
            <button className="btn btn-danger" onClick={() => (confirm ? (deleteGoal(g.id), onClose()) : setConfirm(true))}>
              <Trash2 /> {confirm ? '¿Seguro?' : ''}
            </button>
          )}
          {!isNew && g.status === 'active' && (
            <button className="btn btn-soft" onClick={() => { saveGoal({ ...g, status: 'achieved' }); onClose(); }}><Trophy /> Logrado</button>
          )}
          {!isNew && g.status !== 'active' && (
            <button className="btn btn-soft" onClick={() => { saveGoal({ ...g, status: 'active' }); onClose(); }}>Reactivar</button>
          )}
          <button className="btn btn-primary grow" disabled={!g.title.trim()} onClick={save}>Guardar</button>
        </>
      }
    >
      <div className="form-grid">
        <div className="field full">
          <label className="label" htmlFor="ge-title">¿Qué quieres lograr?</label>
          <input id="ge-title" className="input" value={g.title} onChange={(e) => setG({ ...g, title: e.target.value })} placeholder="Ej: Ahorrar $500.000 para las vacaciones" maxLength={150} autoFocus />
        </div>
        <div className="field full">
          <span className="label">Plazo</span>
          <div className="seg" role="group" aria-label="Plazo">
            {HORIZONS.map((h) => (
              <button key={h.key} type="button" aria-pressed={g.horizon === h.key} onClick={() => setG({ ...g, horizon: h.key })}>{h.label.replace(' plazo', '')}</button>
            ))}
          </div>
        </div>
        <div className="field full">
          <label className="label" htmlFor="ge-date">Fecha meta (opcional)</label>
          <input id="ge-date" type="date" className="input" value={g.target_date ?? ''} onChange={(e) => setG({ ...g, target_date: e.target.value || null })} />
        </div>
        <div className="field full">
          <label className="label" htmlFor="ge-desc">¿Por qué es importante para ti? (opcional)</label>
          <textarea id="ge-desc" className="textarea" value={g.description ?? ''} onChange={(e) => setG({ ...g, description: e.target.value })} maxLength={2000} placeholder="Recordarlo ayuda en los días difíciles." />
        </div>
        {confirm && <p className="small full" style={{ color: 'var(--danger)', margin: 0 }}>Se eliminará el objetivo con todos sus pasos. Las actividades agendadas se mantienen.</p>}
      </div>
    </Sheet>
  );
}
