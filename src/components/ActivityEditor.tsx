'use client';

import { useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import type { Activity, Kind, Priority, Recurrence } from '@/lib/types';
import { KIND_LABEL, RECURRENCE_LABEL } from '@/lib/types';
import { addDays } from '@/lib/dates';
import { REMINDER_PRESETS } from '@/lib/reminders';
import { Sheet } from './Sheet';
import { useData } from './DataProvider';

const DURATIONS = [5, 10, 15, 30, 45, 60, 90, 120, 180, 240];

export function ActivityEditor({ initial, isNew, onClose }: { initial: Activity; isNew: boolean; onClose: () => void }) {
  const { snap, today, addActivities, saveActivity, deleteActivity, toggleDone } = useData();
  const [a, setA] = useState<Activity>({ ...initial, start_time: initial.start_time?.slice(0, 5) ?? null });
  const [remindersTouched, setRemindersTouched] = useState(!isNew);
  const set = (p: Partial<Activity>) => setA((x) => ({ ...x, ...p }));

  function setTime(v: string) {
    const time = v || null;
    const patch: Partial<Activity> = { start_time: time, time_fixed: !!time };
    if (time && !a.start_time && !remindersTouched && a.reminder_offsets.length === 0) {
      patch.reminder_offsets = [snap.profile.default_reminder_minutes];
    }
    set(patch);
  }

  function setKind(kind: Kind) {
    const patch: Partial<Activity> = { kind };
    if (kind === 'birthday') {
      patch.recurrence = 'yearly';
      if (!remindersTouched) patch.reminder_offsets = [1440, 0];
    }
    if (kind === 'deadline' && !remindersTouched) {
      patch.priority = 1;
      patch.reminder_offsets = [1440, 0];
    }
    set(patch);
  }

  function toggleReminder(v: number) {
    setRemindersTouched(true);
    const has = a.reminder_offsets.includes(v);
    set({ reminder_offsets: has ? a.reminder_offsets.filter((x) => x !== v) : [...a.reminder_offsets, v].sort((x, y) => x - y) });
  }

  function save(e?: React.FormEvent) {
    e?.preventDefault();
    const title = a.title.trim();
    if (!title) return;
    const clean: Activity = { ...a, title, notes: a.notes?.trim() || null };
    if (isNew) addActivities([clean]);
    else saveActivity(clean);
    onClose();
  }

  const quickDates: [string, string | null][] = [
    ['Hoy', today],
    ['Mañana', addDays(today, 1)],
    ['Sin fecha', null],
  ];

  return (
    <Sheet
      title={isNew ? 'Nueva actividad' : 'Editar actividad'}
      onClose={onClose}
      footer={
        <>
          {!isNew && (
            <button
              className="icon-btn"
              style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}
              onClick={() => {
                deleteActivity(a.id);
                onClose();
              }}
              aria-label="Eliminar actividad"
            >
              <Trash2 />
            </button>
          )}
          {!isNew && a.status === 'pending' && (
            <button
              className="btn btn-soft"
              onClick={() => {
                toggleDone(a.id);
                onClose();
              }}
            >
              <Check /> Hecha
            </button>
          )}
          <button className="btn btn-primary grow" onClick={() => save()} disabled={!a.title.trim()}>
            Guardar
          </button>
        </>
      }
    >
      <form onSubmit={save} className="form-grid">
        <div className="field full">
          <label className="label" htmlFor="ae-title">¿Qué tienes que hacer?</label>
          <input
            id="ae-title"
            className="input"
            value={a.title}
            onChange={(e) => set({ title: e.target.value })}
            placeholder="Ej: Pagar la cuenta del agua"
            maxLength={200}
            autoFocus={isNew}
            required
          />
        </div>

        <div className="field full">
          <span className="label">Tipo</span>
          <div className="chips">
            {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
              <button type="button" key={k} className="chip" aria-pressed={a.kind === k} onClick={() => setKind(k)}>
                {KIND_LABEL[k]}
              </button>
            ))}
          </div>
        </div>

        <div className="field full">
          <label className="label" htmlFor="ae-date">Día</label>
          <div className="row wrap">
            {quickDates.map(([label, value]) => (
              <button type="button" key={label} className="chip" aria-pressed={a.date === value} onClick={() => set({ date: value })}>
                {label}
              </button>
            ))}
            <input
              id="ae-date"
              type="date"
              className="input"
              style={{ width: 'auto', flex: 1, minWidth: 150 }}
              value={a.date ?? ''}
              onChange={(e) => set({ date: e.target.value || null })}
            />
          </div>
        </div>

        <div className="field">
          <label className="label" htmlFor="ae-time">Hora (opcional)</label>
          <input id="ae-time" type="time" className="input" value={a.start_time ?? ''} onChange={(e) => setTime(e.target.value)} />
        </div>
        <div className="field">
          <label className="label" htmlFor="ae-dur">Duración</label>
          <select id="ae-dur" className="select" value={a.duration_minutes} onChange={(e) => set({ duration_minutes: Number(e.target.value) })}>
            {DURATIONS.map((d) => (
              <option key={d} value={d}>
                {d < 60 ? `${d} min` : `${d / 60} h`.replace('.5', ' ½')}
              </option>
            ))}
          </select>
        </div>

        <div className="field full">
          <span className="label">Importancia</span>
          <div className="seg" role="group" aria-label="Importancia">
            {([1, 2, 3] as Priority[]).map((p) => (
              <button type="button" key={p} aria-pressed={a.priority === p} onClick={() => set({ priority: p })}>
                {p === 1 ? 'Alta' : p === 2 ? 'Normal' : 'Baja'}
              </button>
            ))}
          </div>
        </div>

        <div className="field full">
          <span className="label">Categoría</span>
          <div className="chips">
            {snap.categories.map((c) => (
              <button
                type="button"
                key={c.id}
                className="chip"
                aria-pressed={a.category_id === c.id}
                onClick={() => set({ category_id: a.category_id === c.id ? null : c.id })}
              >
                <span aria-hidden>{c.icon}</span> {c.name}
              </button>
            ))}
          </div>
        </div>

        <div className="field">
          <label className="label" htmlFor="ae-rep">Repetir</label>
          <select
            id="ae-rep"
            className="select"
            value={a.recurrence ?? ''}
            onChange={(e) => set({ recurrence: (e.target.value || null) as Recurrence | null, date: a.date ?? today })}
          >
            <option value="">No se repite</option>
            {(Object.keys(RECURRENCE_LABEL) as Recurrence[]).map((r) => (
              <option key={r} value={r}>{RECURRENCE_LABEL[r]}</option>
            ))}
          </select>
        </div>
        <div className="field">
          <label className="label" htmlFor="ae-until">Hasta (opcional)</label>
          <input
            id="ae-until"
            type="date"
            className="input"
            disabled={!a.recurrence}
            value={a.recurrence_until ?? ''}
            onChange={(e) => set({ recurrence_until: e.target.value || null })}
          />
        </div>

        <div className="field full">
          <span className="label">Avisarme</span>
          <div className="chips">
            {REMINDER_PRESETS.map((p) => (
              <button type="button" key={p.value} className="chip" aria-pressed={a.reminder_offsets.includes(p.value)} onClick={() => toggleReminder(p.value)}>
                {p.label}
              </button>
            ))}
          </div>
          {!a.start_time && a.reminder_offsets.length > 0 && (
            <span className="tiny muted">Sin hora definida, los avisos se calculan desde las 09:00 de ese día.</span>
          )}
          {!a.date && a.reminder_offsets.length > 0 && <span className="tiny muted">Ponle un día para que el aviso pueda llegar.</span>}
        </div>

        <div className="field full">
          <label className="label" htmlFor="ae-notes">Notas</label>
          <textarea id="ae-notes" className="textarea" value={a.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} maxLength={2000} placeholder="Dirección, número de teléfono, qué llevar…" />
        </div>
        <button type="submit" hidden />
      </form>
    </Sheet>
  );
}
