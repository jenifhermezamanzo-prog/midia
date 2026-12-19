// Contexto para la IA y asistente local de respaldo (funciona sin IA configurada).
import type { Activity, Snapshot } from './types';
import type { AssistantAction } from './sanitize';
import { WEEKDAYS, addDays, formatDuration, fromMinutes, relativeDay, shortTime, toMinutes, weekday } from './dates';
import { activitiesOn, distribute, planDay, sortByUrgency } from './planner';

export function buildContext(snap: Snapshot, today: string, nowMin: number) {
  const refToId = new Map<string, string>();
  const idToRef = new Map<string, string>();
  const horizon = addDays(today, 13);
  const relevant = snap.activities
    .filter((a) => (a.status === 'pending' && (!a.date || a.date <= horizon)) || (a.status === 'done' && a.date === today))
    .sort((x, y) => (x.date ?? '9999') .localeCompare(y.date ?? '9999') || (toMinutes(x.start_time) ?? 9999) - (toMinutes(y.start_time) ?? 9999))
    .slice(0, 150);
  const cat = (id: string | null) => snap.categories.find((c) => c.id === id)?.name ?? null;
  const actividades = relevant.map((a, i) => {
    const ref = `a${i + 1}`;
    refToId.set(ref, a.id);
    idToRef.set(a.id, ref);
    return {
      ref,
      titulo: a.title,
      fecha: a.date,
      hora: a.start_time ? shortTime(a.start_time) : null,
      fija: !!a.start_time && (a.time_fixed || a.kind === 'event'),
      duracion_min: a.duration_minutes,
      prioridad: a.priority,
      tipo: a.kind,
      estado: a.status === 'done' ? 'hecha' : a.date && a.date < today ? 'atrasada' : 'pendiente',
      categoria: cat(a.category_id),
      repite: a.recurrence,
      postergada_veces: a.postponed_count || undefined,
    };
  });
  const objetivos = snap.goals
    .filter((g) => g.status === 'active')
    .map((g) => {
      const steps = snap.goal_steps.filter((s) => s.goal_id === g.id);
      return { titulo: g.title, plazo: g.horizon, fecha_meta: g.target_date, pasos_hechos: steps.filter((s) => s.done).length, pasos_total: steps.length };
    });
  return {
    refToId,
    idToRef,
    context: {
      ahora: `${WEEKDAYS[weekday(today)]} ${today} ${fromMinutes(nowMin)}`,
      horario: { inicio: snap.profile.day_start.slice(0, 5), fin: snap.profile.day_end.slice(0, 5), margen_min: snap.profile.buffer_minutes },
      nombre: snap.profile.display_name,
      actividades,
      objetivos,
    },
  };
}

const list = (items: Activity[]) =>
  items.map((a) => `• ${a.start_time ? `${shortTime(a.start_time)} ` : ''}${a.title}${a.priority === 1 ? ' (importante)' : ''}`).join('\n');

/** Asistente sin IA: entiende las preguntas más comunes y usa el planificador. */
export function localAssistant(
  text: string,
  snap: Snapshot,
  today: string,
  nowMin: number,
  idToRef: Map<string, string>,
): { reply: string; actions: AssistantAction[] } {
  const q = text.toLowerCase();
  const acts = snap.activities;
  const ref = (id: string) => idToRef.get(id)!;
  const byTime = (x: Activity, y: Activity) => (toMinutes(x.start_time) ?? 9999) - (toMinutes(y.start_time) ?? 9999);

  const dayQuery = (date: string, label: string) => {
    const items = activitiesOn(acts, date).sort(byTime);
    if (!items.length) return { reply: `${label} no tienes nada agendado. 🙌`, actions: [] };
    const total = items.reduce((s, a) => s + a.duration_minutes, 0);
    return { reply: `${label} tienes ${items.length} actividad${items.length > 1 ? 'es' : ''} (unas ${formatDuration(total)}):\n${list(items)}`, actions: [] };
  };

  if (/(qu[eé]|cu[aá]les).*(tengo|hay|me toca).*(pasado mañana)/.test(q)) return dayQuery(addDays(today, 2), 'Pasado mañana');
  if (/(qu[eé]|cu[aá]les).*(tengo|hay|me toca).*mañana/.test(q) || /^mañana\??$/.test(q.trim())) return dayQuery(addDays(today, 1), 'Mañana');
  if (/(qu[eé]|cu[aá]les).*(tengo|hay|me toca).*semana/.test(q)) {
    const lines: string[] = [];
    for (let i = 0; i < 7; i++) {
      const d = addDays(today, i);
      const items = activitiesOn(acts, d).sort(byTime);
      if (items.length) lines.push(`${relativeDay(d, today)}:\n${list(items)}`);
    }
    return { reply: lines.length ? `Esto tienes en los próximos 7 días:\n\n${lines.join('\n\n')}` : 'Tu semana está despejada.', actions: [] };
  }
  if (/(qu[eé]|cu[aá]les).*(tengo|hay|me toca)/.test(q) && !/semana/.test(q) && !/importante/.test(q)) return dayQuery(today, 'Hoy');

  if (/(importante|prioridad|priorizar|primero|qu[eé] hago)/.test(q)) {
    const items = activitiesOn(acts, today).sort(sortByUrgency).slice(0, 3);
    if (!items.length) return { reply: 'Hoy no tienes pendientes. Buen momento para avanzar en alguna de tus metas o descansar.', actions: [] };
    const overdue = acts.filter((a) => a.status === 'pending' && a.date && a.date < today && !a.recurrence).length;
    return {
      reply: `Yo partiría por esto:\n${list(items)}${overdue ? `\n\nAdemás tienes ${overdue} pendiente${overdue > 1 ? 's' : ''} de días anteriores; puedes moverlos desde «Mi día».` : ''}`,
      actions: [],
    };
  }

  if (/(semana|distribu|repart)/.test(q)) {
    const items = acts.filter(
      (a) => a.status === 'pending' && !a.recurrence && !a.time_fixed && a.kind === 'task' && (!a.date || a.date <= today),
    );
    if (!items.length) return { reply: 'No encuentro tareas sueltas para repartir: lo que tienes ya está agendado.', actions: [] };
    const { moves, unplaced } = distribute({ items, startDate: today, days: 7, activities: acts, profile: snap.profile, today, nowMin });
    const lines = moves.map((m) => `• ${relativeDay(m.date, today)}: ${acts.find((a) => a.id === m.id)!.title}`);
    return {
      reply: `Te propongo repartir ${moves.length} tarea${moves.length > 1 ? 's' : ''} según el espacio libre de cada día:\n${lines.join('\n')}${unplaced.length ? `\n\n${unplaced.length} no caben sin sobrecargarte; quizás convenga soltarlas o dividirlas.` : ''}\n\nRevisa y aplica si te parece.`,
      actions: moves.map((m) => ({ type: 'move' as const, ref: ref(m.id), date: m.date, time: null })),
    };
  }

  if (/(organiza|reorganiza|ordena|imprevisto|demasiad|ayúdame|ayudame|no alcanzo|tarde)/.test(q)) {
    const fromMin = /tarde/.test(q) ? Math.max(nowMin, 14 * 60) : nowMin;
    const plan = planDay({ date: today, activities: acts, profile: snap.profile, today, nowMin: fromMin });
    const overflowItems = plan.overflow.map((id) => acts.find((a) => a.id === id)!);
    const spread = distribute({ items: overflowItems, startDate: addDays(today, 1), days: 4, activities: acts, profile: snap.profile, today, nowMin });
    if (!plan.placements.length && !plan.overflow.length) {
      return { reply: 'Todo lo de hoy ya tiene horario. Si surgió algo, dime qué y lo anoto, o abre una actividad para cambiarle la hora.', actions: [] };
    }
    const lines = plan.placements.map((p) => `• ${p.start_time} ${acts.find((a) => a.id === p.id)!.title}`);
    const moved = spread.moves.map((m) => `• ${acts.find((a) => a.id === m.id)!.title} → ${relativeDay(m.date, today)}`);
    return {
      reply: `Así quedaría tu día, con márgenes entre una cosa y otra:\n${lines.join('\n') || '• (nada nuevo que ubicar hoy)'}${moved.length ? `\n\nPara no sobrecargarte, movería:\n${moved.join('\n')}` : ''}\n\n¿Lo aplico?`,
      actions: [
        ...plan.placements.map((p) => ({ type: 'move' as const, ref: ref(p.id), date: today, time: p.start_time })),
        ...spread.moves.map((m) => ({ type: 'move' as const, ref: ref(m.id), date: m.date, time: null })),
      ],
    };
  }

  return {
    reply:
      'Puedo ayudarte con cosas como:\n• «¿Qué tengo mañana?»\n• «¿Qué es lo más importante hoy?»\n• «Reorganiza mi tarde, surgió un imprevisto»\n• «Ayúdame a repartir mis tareas en la semana»\n\nPara anotar algo nuevo, usa el botón «Anotar».',
    actions: [],
  };
}
