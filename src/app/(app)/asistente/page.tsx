'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Send, ShieldCheck, Sparkles, Trash2 } from 'lucide-react';
import { PageHeader } from '@/components/AppShell';
import { useData } from '@/components/DataProvider';
import { buildContext, localAssistant } from '@/lib/assistant';
import type { AssistantAction } from '@/lib/sanitize';
import { relativeDay } from '@/lib/dates';

interface Msg {
  role: 'user' | 'assistant';
  content: string;
  actions?: AssistantAction[];
  applied?: boolean;
  refs?: [string, string][];
}

const SUGGESTIONS = [
  '¿Qué es lo más importante que debo hacer hoy?',
  'Tengo demasiadas cosas pendientes, ayúdame a organizarlas',
  'Reorganiza mi tarde porque surgió un imprevisto',
  '¿Qué actividades tengo mañana?',
  'Ayúdame a distribuir mis tareas durante la semana',
];

const STORE_KEY = 'midia:chat';

export default function AssistantPage() {
  const { snap, today, nowMin, updateProfile, applyMoves, addActivities, toggleDone, patchActivity, toast } = useData();
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [aiProvider, setAiProvider] = useState<string | null>(null);
  const [localOnly, setLocalOnly] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);
  const consent = snap.profile.ai_consent;

  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(STORE_KEY);
      if (saved) setMsgs(JSON.parse(saved));
    } catch {}
    fetch('/api/config').then((r) => r.json()).then((c) => setAiProvider(c.ai)).catch(() => setAiProvider(null));
  }, []);
  useEffect(() => {
    try {
      sessionStorage.setItem(STORE_KEY, JSON.stringify(msgs.slice(-30)));
    } catch {}
    endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
  }, [msgs]);

  const useAI = !!aiProvider && consent && !localOnly;

  async function send(content: string) {
    const q = content.trim();
    if (!q || busy) return;
    setText('');
    const next: Msg[] = [...msgs, { role: 'user', content: q }];
    setMsgs(next);
    setBusy(true);
    const { context, refToId, idToRef } = buildContext(snap, today, nowMin);
    let reply: { reply: string; actions: AssistantAction[] } | null = null;
    if (useAI) {
      try {
        const res = await fetch('/api/assistant', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ messages: next.map(({ role, content }) => ({ role, content })), context }),
        });
        const data = await res.json();
        if (!data.fallback && typeof data.reply === 'string') reply = { reply: data.reply, actions: data.actions ?? [] };
        else if (data.reason === 'limit') toast('Llegaste al límite diario del asistente con IA. Sigo ayudándote en modo básico.');
      } catch {
        /* sin conexión: asistente local */
      }
    }
    if (!reply) reply = localAssistant(q, snap, today, nowMin, idToRef);
    setMsgs([...next, { role: 'assistant', content: reply.reply, actions: reply.actions, refs: [...refToId.entries()] }]);
    setBusy(false);
  }

  function describe(a: AssistantAction, refs: Map<string, string>) {
    const act = 'ref' in a ? snap.activities.find((x) => x.id === refs.get(a.ref)) : null;
    const t = act ? `«${act.title}»` : '';
    switch (a.type) {
      case 'move':
        return `Mover ${t} a ${relativeDay(a.date, today).toLowerCase()}${a.time ? ` a las ${a.time}` : ''}`;
      case 'create':
        return `Crear «${a.title}»${a.date ? ` para ${relativeDay(a.date, today).toLowerCase()}` : ''}${a.time ? ` a las ${a.time}` : ''}`;
      case 'done':
        return `Marcar ${t} como hecha`;
      case 'priority':
        return `Cambiar la importancia de ${t} a ${a.priority === 1 ? 'alta' : a.priority === 2 ? 'normal' : 'baja'}`;
    }
  }

  function apply(i: number) {
    const m = msgs[i];
    if (!m.actions?.length) return;
    const refs = new Map(m.refs ?? []);
    const moves: { id: string; date: string; start_time?: string | null }[] = [];
    for (const a of m.actions) {
      const id = 'ref' in a ? refs.get(a.ref) : undefined;
      if ('ref' in a && (!id || !snap.activities.some((x) => x.id === id))) continue;
      if (a.type === 'move') moves.push({ id: id!, date: a.date, ...(a.time ? { start_time: a.time } : {}) });
      if (a.type === 'done') toggleDone(id!);
      if (a.type === 'priority') patchActivity(id!, { priority: a.priority });
      if (a.type === 'create')
        addActivities([{ title: a.title, date: a.date ?? today, start_time: a.time, time_fixed: !!a.time, duration_minutes: a.duration, priority: a.priority, reminder_offsets: a.time ? [snap.profile.default_reminder_minutes] : [] }]);
    }
    if (moves.length) applyMoves(moves);
    setMsgs(msgs.map((x, j) => (j === i ? { ...x, applied: true } : x)));
    toast('Cambios aplicados');
  }

  const refsCache = useMemo(() => msgs.map((m) => new Map(m.refs ?? [])), [msgs]);

  return (
    <>
      <PageHeader
        title="Asistente"
        actions={
          msgs.length > 0 && (
            <button className="icon-btn" aria-label="Borrar conversación" onClick={() => setMsgs([])}>
              <Trash2 />
            </button>
          )
        }
      />

      {aiProvider && !consent && !localOnly && (
        <section className="card accent" style={{ marginBottom: 16 }}>
          <div className="row" style={{ alignItems: 'flex-start' }}>
            <ShieldCheck style={{ flex: 'none', color: 'var(--accent-ink)' }} />
            <div>
              <h2 className="h3">Antes de empezar</h2>
              <p className="small" style={{ margin: '6px 0 12px' }}>
                Para responder con tu agenda real, el asistente envía al servicio de IA tus actividades de las próximas dos semanas y tus objetivos (títulos, fechas y horas), solo cuando le escribes. No guardamos las conversaciones. Puedes retirar el permiso cuando quieras en Ajustes.
              </p>
              <div className="row wrap">
                <button className="btn btn-primary btn-sm" onClick={() => updateProfile({ ai_consent: true })}>Autorizar</button>
                <button className="btn btn-ghost btn-sm" onClick={() => setLocalOnly(true)}>Usar sin IA</button>
              </div>
            </div>
          </div>
        </section>
      )}

      <div className="chat" aria-live="polite">
        {msgs.length === 0 && (
          <div className="msg bot">
            Hola{snap.profile.display_name ? `, ${snap.profile.display_name}` : ''} 👋 Soy tu asistente. Conozco tu agenda y puedo ayudarte a priorizar, reorganizar el día o repartir tareas en la semana. Siempre te muestro los cambios antes de aplicarlos.
          </div>
        )}
        {msgs.map((m, i) => (
          <div key={i} className={`msg ${m.role === 'user' ? 'user' : 'bot'}`}>
            {m.content}
            {m.role === 'assistant' && m.actions && m.actions.length > 0 && (
              <div className="card soft" style={{ marginTop: 12, padding: 12, whiteSpace: 'normal' }}>
                <div className="tiny muted" style={{ fontWeight: 800, marginBottom: 6 }}>CAMBIOS PROPUESTOS</div>
                <ul className="small" style={{ margin: 0, paddingLeft: 18 }}>
                  {m.actions.map((a, k) => <li key={k}>{describe(a, refsCache[i])}</li>)}
                </ul>
                {m.applied ? (
                  <div className="row small" style={{ marginTop: 10, color: 'var(--ok)', fontWeight: 700 }}><Check size={16} /> Aplicados</div>
                ) : (
                  <button className="btn btn-primary btn-sm" style={{ marginTop: 10 }} onClick={() => apply(i)}>
                    <Check /> Aplicar {m.actions.length} cambio{m.actions.length > 1 ? 's' : ''}
                  </button>
                )}
              </div>
            )}
          </div>
        ))}
        {busy && (
          <div className="msg bot" aria-label="Escribiendo"><span className="typing"><i /><i /><i /></span></div>
        )}
        <div ref={endRef} />
      </div>

      {msgs.length < 2 && (
        <div className="chips" style={{ marginTop: 16 }}>
          {SUGGESTIONS.map((s) => (
            <button key={s} className="chip" style={{ height: 'auto', padding: '8px 12px', whiteSpace: 'normal', textAlign: 'left' }} onClick={() => send(s)}>
              {s}
            </button>
          ))}
        </div>
      )}

      <form className="quick chat-input" onSubmit={(e) => { e.preventDefault(); void send(text); }}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Escribe tu pregunta…" aria-label="Mensaje para el asistente" maxLength={2000} />
        <button className="btn btn-primary btn-sm" disabled={!text.trim() || busy} aria-label="Enviar"><Send /></button>
      </form>
      <p className="tiny muted" style={{ textAlign: 'center', marginTop: 8 }}>
        {useAI ? <><Sparkles size={12} style={{ verticalAlign: -2 }} /> Con IA · revisa siempre los cambios antes de aplicarlos</> : 'Modo básico, sin IA: respondo preguntas frecuentes usando tu agenda'}
      </p>
    </>
  );
}
