'use client';

import { Bell, Cake, Check, Clock, Repeat, AlertTriangle } from 'lucide-react';
import type { Activity } from '@/lib/types';
import { formatDuration, relativeDay, shortTime } from '@/lib/dates';
import { useData } from './DataProvider';
import { useUI } from './UIProvider';

export function ActivityRow({
  a,
  occurrence,
  showDate,
  showTime = true,
  conflict,
  suggestedTime,
}: {
  a: Activity;
  occurrence?: string;
  showDate?: boolean;
  showTime?: boolean;
  conflict?: boolean;
  suggestedTime?: string;
}) {
  const { category, toggleDone, today } = useData();
  const { openEditor } = useUI();
  const cat = category(a.category_id);
  const done = a.status === 'done';
  const date = occurrence ?? a.date;

  return (
    <div className={`item${done ? ' done' : ''}`}>
      {a.priority === 1 && !done && <span className="pbar" style={{ background: 'var(--p1)' }} />}
      <button
        className={`check${done ? ' on' : ''}${a.priority === 1 && !done ? ' p1' : ''}`}
        onClick={() => toggleDone(a.id, occurrence)}
        aria-label={done ? `Marcar «${a.title}» como pendiente` : `Marcar «${a.title}» como hecha`}
        aria-pressed={done}
      >
        <Check strokeWidth={3} />
      </button>
      {showTime && (
        <span className="item-time">
          {a.start_time ? shortTime(a.start_time) : suggestedTime ? <span className="muted">~{suggestedTime}</span> : <span className="muted">—</span>}
        </span>
      )}
      <button className="item-main" onClick={() => openEditor(a)}>
        <div className="item-title">{a.title}</div>
        <div className="item-meta">
          {showDate && date && <span>{relativeDay(date, today)}{!showTime && a.start_time ? ` · ${shortTime(a.start_time)}` : ''}</span>}
          {cat && (
            <span className="row" style={{ gap: 5 }}>
              <span className="dot" style={{ background: cat.color }} />
              {cat.name}
            </span>
          )}
          {a.kind !== 'birthday' && (
            <span className="row" style={{ gap: 4 }}>
              <Clock size={13} /> {formatDuration(a.duration_minutes)}
            </span>
          )}
          {a.kind === 'deadline' && <span className="tag warn">Vence</span>}
          {a.kind === 'birthday' && (
            <span className="tag ok">
              <Cake size={12} /> Cumpleaños
            </span>
          )}
          {a.priority === 1 && !done && <span className="tag p1">Importante</span>}
          {a.recurrence && <Repeat size={13} aria-label="Se repite" />}
          {a.reminder_offsets.length > 0 && !done && <Bell size={13} aria-label="Con aviso" />}
          {conflict && (
            <span className="tag p1">
              <AlertTriangle size={12} /> Se cruza
            </span>
          )}
          {a.postponed_count >= 3 && !done && <span className="tag">Movida {a.postponed_count} veces</span>}
        </div>
      </button>
    </div>
  );
}
