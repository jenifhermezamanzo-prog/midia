'use client';

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Mic, MicOff, Sparkles, Star, X, PencilLine } from 'lucide-react';
import type { Draft } from '@/lib/types';
import { parseText, suggestedTime } from '@/lib/parser';
import { Sheet } from './Sheet';
import { useData } from './DataProvider';

const EXAMPLES = [
  'Mañana llevar a los niños al colegio a las 8, comprar pan y pagar la luz',
  'El viernes dentista a las 4 de la tarde',
  'Cumpleaños de mi mamá el 3 de marzo',
  'Tomar la pastilla todos los días a las 9',
];

type SpeechRec = {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
};

function getRecognition(): SpeechRec | null {
  if (typeof window === 'undefined') return null;
  const W = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
  const C = W.SpeechRecognition ?? W.webkitSpeechRecognition;
  return C ? new C() : null;
}

export function CaptureSheet({ initialText = '', onClose, onManual }: { initialText?: string; onClose: () => void; onManual: () => void }) {
  const { snap, today, addActivities, toast } = useData();
  const [text, setText] = useState(initialText);
  const [drafts, setDrafts] = useState<Draft[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [source, setSource] = useState<'ai' | 'rules'>('rules');
  const [listening, setListening] = useState(false);
  const [canSpeak, setCanSpeak] = useState(false);
  const recRef = useRef<SpeechRec | null>(null);

  useEffect(() => {
    setCanSpeak(!!getRecognition());
    return () => recRef.current?.stop();
  }, []);

  useEffect(() => {
    if (initialText) void analyze(initialText);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function toggleMic() {
    if (listening) {
      recRef.current?.stop();
      return;
    }
    const rec = getRecognition();
    if (!rec) return;
    const base = text ? `${text.trim()} ` : '';
    rec.lang = 'es-CL';
    rec.interimResults = true;
    rec.continuous = true;
    let finalText = '';
    rec.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalText += r[0].transcript;
        else interim += r[0].transcript;
      }
      setText(base + finalText + interim);
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  }

  async function analyze(input = text) {
    const value = input.trim();
    if (!value) return;
    recRef.current?.stop();
    setBusy(true);
    let result: Draft[] | null = null;
    try {
      const res = await fetch('/api/parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: value, today, timezone: snap.profile.timezone, categories: snap.categories.map((c) => c.name) }),
      });
      if (res.ok) {
        const data = (await res.json()) as { drafts: Draft[]; source: 'ai' | 'rules' };
        result = data.drafts;
        setSource(data.source);
      }
    } catch {
      /* sin conexión: se usa el intérprete local */
    }
    if (!result) {
      result = parseText(value, today);
      setSource('rules');
    }
    setBusy(false);
    if (!result.length) {
      toast('No encontré actividades en ese texto. Prueba con algo como "mañana comprar pan".');
      return;
    }
    setDrafts(result);
  }

  function update(i: number, p: Partial<Draft>) {
    setDrafts((d) => d && d.map((x, j) => (j === i ? { ...x, ...p, needs_time: p.start_time !== undefined ? x.needs_time && !p.start_time : x.needs_time } : x)));
  }

  function saveAll() {
    if (!drafts?.length) return;
    const catId = (name: string | null) => snap.categories.find((c) => c.name.toLowerCase() === name?.toLowerCase())?.id ?? null;
    addActivities(
      drafts.map((d) => ({
        title: d.title.trim() || 'Actividad',
        date: d.date,
        start_time: d.start_time,
        time_fixed: !!d.start_time,
        duration_minutes: d.duration_minutes,
        kind: d.kind,
        priority: d.priority,
        recurrence: d.recurrence,
        category_id: catId(d.category),
        reminder_offsets: d.kind === 'deadline' || d.kind === 'birthday' ? [1440, 0] : d.start_time ? [snap.profile.default_reminder_minutes] : [],
      })),
    );
    toast(drafts.length === 1 ? 'Actividad guardada' : `${drafts.length} actividades guardadas`);
    onClose();
  }

  const missing = drafts?.filter((d) => d.needs_time && !d.start_time).length ?? 0;

  if (drafts) {
    return (
      <Sheet
        title={`Encontré ${drafts.length} ${drafts.length === 1 ? 'actividad' : 'actividades'}`}
        onClose={onClose}
        wide
        footer={
          <>
            <button className="btn btn-ghost" onClick={() => setDrafts(null)}>
              <ArrowLeft /> Volver
            </button>
            <button className="btn btn-primary grow" onClick={saveAll} disabled={!drafts.length}>
              Guardar {drafts.length > 1 ? `las ${drafts.length}` : ''}
            </button>
          </>
        }
      >
        <p className="muted small" style={{ marginTop: -6 }}>
          Revisa y completa lo que falte. Lo que quede sin hora, el planificador lo ubica en tu día.
          {source === 'ai' && <span className="tag" style={{ marginLeft: 6 }}><Sparkles size={12} /> IA</span>}
        </p>
        {missing > 0 && (
          <div className="banner warn">
            {missing === 1 ? 'Un compromiso necesita hora.' : `${missing} compromisos necesitan hora.`} ¿A qué hora son?
          </div>
        )}
        <div className="stack">
          {drafts.map((d, i) => {
            const need = d.needs_time && !d.start_time;
            return (
              <div key={i} className="card soft" style={{ padding: 14 }}>
                <div className="row" style={{ alignItems: 'flex-start' }}>
                  <input
                    className="input grow"
                    value={d.title}
                    onChange={(e) => update(i, { title: e.target.value })}
                    aria-label="Título"
                    style={{ fontWeight: 650 }}
                  />
                  <button
                    className="icon-btn"
                    aria-pressed={d.priority === 1}
                    aria-label="Marcar como importante"
                    title="Importante"
                    onClick={() => update(i, { priority: d.priority === 1 ? 2 : 1 })}
                    style={d.priority === 1 ? { color: 'var(--p1)' } : undefined}
                  >
                    <Star fill={d.priority === 1 ? 'currentColor' : 'none'} />
                  </button>
                  <button className="icon-btn" aria-label="Quitar" onClick={() => setDrafts(drafts.filter((_, j) => j !== i))}>
                    <X />
                  </button>
                </div>
                <div className="row wrap" style={{ marginTop: 10, gap: 8 }}>
                  <input type="date" className="input" style={{ width: 'auto', flex: '1 1 140px' }} value={d.date ?? ''} onChange={(e) => update(i, { date: e.target.value || null })} aria-label="Día" />
                  <input
                    type="time"
                    className={`input${need ? ' need' : ''}`}
                    style={{ width: 'auto', flex: '1 1 110px' }}
                    value={d.start_time ?? ''}
                    onChange={(e) => update(i, { start_time: e.target.value || null })}
                    aria-label={need ? 'Hora (falta)' : 'Hora'}
                  />
                  <select className="select" style={{ width: 'auto', flex: '1 1 110px' }} value={d.duration_minutes} onChange={(e) => update(i, { duration_minutes: Number(e.target.value) })} aria-label="Duración">
                    {[5, 10, 15, 30, 45, 60, 90, 120, 180].map((m) => (
                      <option key={m} value={m}>{m < 60 ? `${m} min` : `${m / 60} h`}</option>
                    ))}
                  </select>
                  <select className="select" style={{ width: 'auto', flex: '2 1 160px' }} value={d.category ?? ''} onChange={(e) => update(i, { category: e.target.value || null })} aria-label="Categoría">
                    <option value="">Sin categoría</option>
                    {snap.categories.map((c) => (
                      <option key={c.id} value={c.name}>{c.icon} {c.name}</option>
                    ))}
                  </select>
                </div>
                {need && d.part_of_day && suggestedTime(d.part_of_day) && (
                  <button className="link-btn small" style={{ marginTop: 6 }} onClick={() => update(i, { start_time: suggestedTime(d.part_of_day) })}>
                    Usar {suggestedTime(d.part_of_day)} ({d.part_of_day})
                  </button>
                )}
                {(d.recurrence || d.kind !== 'task') && (
                  <div className="row wrap tiny muted" style={{ marginTop: 8 }}>
                    {d.kind === 'event' && <span className="tag">Compromiso</span>}
                    {d.kind === 'deadline' && <span className="tag warn">Vencimiento</span>}
                    {d.kind === 'birthday' && <span className="tag ok">Cumpleaños</span>}
                    {d.recurrence && <span className="tag">Se repite</span>}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet
      title="¿Qué tienes que hacer?"
      onClose={onClose}
      footer={
        <>
          <button className="btn btn-ghost" onClick={onManual}>
            <PencilLine /> A mano
          </button>
          <button className="btn btn-primary grow" onClick={() => analyze()} disabled={!text.trim() || busy}>
            {busy ? <span className="spinner" style={{ width: 18, height: 18, borderTopColor: 'currentColor' }} /> : <Sparkles />}
            Organizar
          </button>
        </>
      }
    >
      <p className="muted small" style={{ marginTop: -6 }}>
        Escríbelo como se lo dirías a alguien. Separo las actividades y te pregunto lo que falte.
      </p>
      <div style={{ position: 'relative' }}>
        <textarea
          className="textarea"
          style={{ minHeight: 140, paddingRight: 56, fontSize: '1.05rem' }}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) void analyze();
          }}
          placeholder="Mañana tengo que llevar a mi hijo al colegio a las 8, comprar alimentos y pagar la luz…"
          aria-label="Escribe lo que tienes que hacer"
          autoFocus
        />
        {canSpeak && (
          <button
            className="icon-btn"
            onClick={toggleMic}
            aria-label={listening ? 'Detener dictado' : 'Dictar por voz'}
            aria-pressed={listening}
            style={{ position: 'absolute', right: 8, top: 8, background: listening ? 'var(--accent)' : 'var(--primary-soft)', color: listening ? '#3b1a0b' : 'var(--primary)' }}
          >
            {listening ? <MicOff /> : <Mic />}
          </button>
        )}
      </div>
      {listening && <p className="small" style={{ color: 'var(--accent-ink)', fontWeight: 600 }}>Escuchando… habla con calma.</p>}
      {!text && (
        <div style={{ marginTop: 14 }}>
          <span className="tiny muted" style={{ fontWeight: 700 }}>PRUEBA CON</span>
          <div className="stack" style={{ marginTop: 8, gap: 6 }}>
            {EXAMPLES.map((ex) => (
              <button key={ex} className="chip" style={{ height: 'auto', padding: '8px 12px', whiteSpace: 'normal', textAlign: 'left', justifyContent: 'flex-start' }} onClick={() => setText(ex)}>
                {ex}
              </button>
            ))}
          </div>
        </div>
      )}
    </Sheet>
  );
}
