import { NextResponse } from 'next/server';
import { aiComplete, extractJSON } from '@/lib/ai';
import { guardAI } from '@/lib/apiGuard';
import { parseText } from '@/lib/parser';
import { isDate, sanitizeDraft } from '@/lib/sanitize';
import { WEEKDAYS, addDays } from '@/lib/dates';
import { weekday } from '@/lib/dates';
import type { Draft } from '@/lib/types';

export const dynamic = 'force-dynamic';

function system(today: string, categories: string[]) {
  const week = Array.from({ length: 8 }, (_, i) => {
    const d = addDays(today, i);
    return `${WEEKDAYS[weekday(d)]} ${d}`;
  }).join(', ');
  return `Eres el intérprete de una agenda personal en español de Chile. Conviertes texto libre en actividades.
Hoy es ${WEEKDAYS[weekday(today)]} ${today}. Próximos días: ${week}.
Categorías disponibles: ${categories.join(', ') || '(ninguna)'}.

Responde SOLO un objeto JSON: {"items":[{"title":string,"date":"YYYY-MM-DD"|null,"start_time":"HH:MM"|null,"duration_minutes":number,"kind":"task"|"event"|"deadline"|"birthday","priority":1|2|3,"recurrence":null|"daily"|"weekdays"|"weekly"|"monthly"|"yearly","category":string|null,"part_of_day":null|"mañana"|"tarde"|"noche"}]}

Reglas:
- Una actividad por cada cosa distinta que hacer. "comprar pan, leche y huevos" es UNA actividad.
- title: breve, empieza con verbo o sustantivo, sin fecha ni hora, primera letra mayúscula. Conserva nombres propios.
- Una fecha mencionada ("mañana", "el lunes") se aplica también a las actividades siguientes hasta que se mencione otra.
- Si nada tiene fecha, usa hoy. "mañana" sola es el día siguiente; "en la mañana" es parte del día.
- Horas sin am/pm entre 1 y 6 son de la tarde. No inventes horas: si no se dice, start_time null.
- kind: "event" para reuniones, citas, clases, trasladar a alguien; "deadline" para pagos o trámites con fecha límite; "birthday" para cumpleaños (recurrence "yearly").
- priority 1 si dice urgente, importante, sin falta o sí o sí; si no, 2.
- duration_minutes realista (pagar en línea 10, compras 45, reunión 60, ejercicio 45, por defecto 30).
- category: una de las disponibles o null.
- No incluyas texto fuera del JSON.`;
}

export async function POST(req: Request) {
  let body: { text?: unknown; today?: unknown; categories?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'bad_request' }, { status: 400 });
  }
  const text = typeof body.text === 'string' ? body.text.slice(0, 2000) : '';
  const today = isDate(body.today) ? body.today : new Date().toISOString().slice(0, 10);
  const categories = Array.isArray(body.categories) ? body.categories.filter((c): c is string => typeof c === 'string').slice(0, 40) : [];
  if (!text.trim()) return NextResponse.json({ drafts: [], source: 'rules' });

  const guard = await guardAI();
  if (guard.allowed) {
    try {
      const out = await aiComplete({ system: system(today, categories), messages: [{ role: 'user', content: text }], maxTokens: 1500, json: true });
      const parsed = extractJSON<{ items?: unknown[] }>(out);
      const drafts = (parsed?.items ?? []).map((i) => sanitizeDraft(i, categories)).filter((d): d is Draft => !!d).slice(0, 30);
      if (drafts.length) return NextResponse.json({ drafts, source: 'ai' });
    } catch (e) {
      console.error('parse IA', e);
    }
  } else if (guard.response) {
    return guard.response;
  }
  return NextResponse.json({ drafts: parseText(text, today), source: 'rules' });
}
