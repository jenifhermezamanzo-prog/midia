import { NextResponse } from 'next/server';
import { aiComplete, extractJSON, type ChatMsg } from '@/lib/ai';
import { guardAI } from '@/lib/apiGuard';
import { sanitizeActions } from '@/lib/sanitize';

export const dynamic = 'force-dynamic';

const SYSTEM = `Eres el asistente de "Mi Día", una app de organización personal. Hablas en español de Chile, cálido, claro y breve (máximo 120 palabras salvo que pidan detalle). Tratas de "tú".
Ayudas a ordenar el día, priorizar, reorganizar ante imprevistos y repartir tareas en la semana.

Trabajas SOLO con los datos del CONTEXTO (actividades reales de la persona). No inventes actividades que no existen.
Cada actividad tiene un "ref" (ej. "a3") para referirte a ella.

Principios:
- Realismo: no llenes más del 85% del tiempo libre; deja márgenes entre actividades.
- Lo importante (prioridad 1) y los vencimientos primero. Las actividades con hora fija ("fija": true) no se mueven salvo que lo pidan.
- Sin culpa: si algo se ha postergado mucho, sugiérelo con amabilidad y propone dividirlo o soltarlo.
- Respeta el horario del día de la persona (inicio y fin).

Responde SIEMPRE con un objeto JSON:
{"reply": "texto para la persona (puede usar saltos de línea y viñetas con •)",
 "actions": [ cambios propuestos, o [] si solo respondes ]}
Tipos de acción:
 {"type":"move","ref":"a3","date":"YYYY-MM-DD","time":"HH:MM"|null}
 {"type":"create","title":"...","date":"YYYY-MM-DD"|null,"time":"HH:MM"|null,"duration":30,"priority":1|2|3}
 {"type":"done","ref":"a3"}
 {"type":"priority","ref":"a3","priority":1|2|3}
Propón acciones solo si la persona pide organizar, mover, reorganizar o crear. La persona las revisa y confirma antes de aplicarlas; menciónalo en tu respuesta cuando propongas cambios.`;

export async function POST(req: Request) {
  let body: { messages?: unknown; context?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }
  const messages: ChatMsg[] = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m): m is ChatMsg => !!m && typeof m === 'object' && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string')
    .slice(-16)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 2000) }));
  if (!messages.length || messages[messages.length - 1].role !== 'user') {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }
  const context = JSON.stringify(body.context ?? {}).slice(0, 40000);
  const refs = new Set<string>(
    ((body.context as { actividades?: { ref?: string }[] })?.actividades ?? []).map((a) => a.ref).filter((r): r is string => typeof r === 'string'),
  );

  const guard = await guardAI();
  if (!guard.allowed) {
    if (guard.response) return guard.response;
    return NextResponse.json({ fallback: true, reason: guard.reason });
  }

  try {
    const out = await aiComplete({ system: `${SYSTEM}\n\nCONTEXTO:\n${context}`, messages, maxTokens: 1400, json: true });
    const parsed = extractJSON<{ reply?: unknown; actions?: unknown }>(out);
    if (!parsed) return NextResponse.json({ reply: out.trim().slice(0, 4000), actions: [], source: 'ai' });
    return NextResponse.json({
      reply: typeof parsed.reply === 'string' ? parsed.reply.slice(0, 4000) : '',
      actions: sanitizeActions(parsed.actions, refs),
      source: 'ai',
    });
  } catch (e) {
    console.error('assistant IA', e);
    return NextResponse.json({ fallback: true, reason: 'error' });
  }
}
