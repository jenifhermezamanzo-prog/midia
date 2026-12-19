// Intérprete de texto libre en español (sin IA).
// Convierte "Mañana tengo que llevar a mi hijo al colegio a las 8:00, comprar alimentos y hacer ejercicio"
// en actividades separadas, con fecha, hora, duración, categoría y prioridad estimadas.
// La IA, cuando está configurada, mejora este resultado; esto es el respaldo que siempre funciona.

import type { Draft, Kind, Priority, Recurrence } from './types';
import { addDays, addMonths, daysInMonth, parts, toISODate, weekday } from './dates';

const DAY_NAMES: Record<string, number> = {
  domingo: 0, lunes: 1, martes: 2, miercoles: 3, 'miércoles': 3, jueves: 4, viernes: 5, sabado: 6, 'sábado': 6,
};
const MONTH_NAMES: Record<string, number> = {
  enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8,
  septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12,
};
const NUM_WORDS: Record<string, number> = {
  un: 1, una: 1, uno: 1, dos: 2, tres: 3, cuatro: 4, cinco: 5, seis: 6, siete: 7, ocho: 8, nueve: 9, diez: 10,
};

const DAY_RE = '(lunes|martes|mi[ée]rcoles|jueves|viernes|s[áa]bado|domingo)';
const MONTH_RE = `(${Object.keys(MONTH_NAMES).join('|')})`;

const NOT_VERBS = new Set([
  'lugar', 'mar', 'bar', 'hogar', 'azúcar', 'azucar', 'altar', 'collar', 'pilar', 'militar', 'familiar',
  'particular', 'dólar', 'dolar', 'solar', 'celular', 'lunar', 'titular', 'polar', 'escolar', 'regular',
  'popular', 'auxiliar', 'similar', 'par', 'alfiler', 'taller', 'mujer', 'ayer', 'placer', 'cráter',
  'carácter', 'caracter', 'suéter', 'master', 'poder', 'deber', 'ser', 'cualquier', 'elixir', 'faquir',
]);
const ITEM_NOUNS =
  /^(reuni[oó]n|cita|cumplea[ñn]os|cumple|clase|m[eé]dico|dentista|partido|entrega|examen|prueba|certamen|vencimiento|pago|control|hora|junta|almuerzo|cena|once|vuelo|entrevista|matrimonio|turno|taller|gimnasio|misa|terapia|kine)\b/;

const FILLERS =
  /^(?:y|e|tambi[eé]n|adem[aá]s|luego|despu[eé]s|y luego|y despu[eé]s|tengo que|tengo q|tenemos que|hay que|debo|debemos|necesito|quiero|me toca|no olvidar(?: de)?|no olvides(?: de)?|no me puedo olvidar de|recordar|recu[eé]rdame(?: que)?|acordarme de|ac[uú]erdate de|ojo|que|para|a|de)\s+/i;

const PRIORITY_RE = /\b(urgente|important[ei]s?|muy importante|s[ií] o s[ií]|sin falta|prioridad|no olvidar|no olvides|no me puedo olvidar)\b/i;

const CATEGORY_RULES: [string, RegExp][] = [
  ['Salud', /\b(m[eé]dic|doctor|doctora|dentista|kine|psic[oó]log|control m|ex[aá]menes|examen de sangre|remedio|farmacia|vacuna|terapia|hora al|matrona|oftalm|pediatra)/],
  ['Ejercicio y ocio', /\b(ejercicio|gimnasio|gym|correr|trotar|caminar|nadar|yoga|pilates|entrenar|bici|f[uú]tbol|partido|pasear|cine|paseo|bailar|meditar)/],
  ['Familia', /\b(hij[oa]s?|mam[aá]|pap[aá]|abuel[oa]s?|familia|niñ[oa]s|colegio|jard[ií]n infantil|sobrin|herman|esposa|esposo|pareja|suegr|nieto|nieta)/],
  ['Trabajo', /\b(reuni[oó]n|informe|cliente|oficina|trabajo|correos?|mail|presentaci[oó]n|propuesta|cotizaci[oó]n|jefe|jefa|equipo|turno)/],
  ['Estudios', /\b(estudiar|prueba|examen|certamen|tareas?|clase|curso|universidad|tesis|ensayo|disertaci[oó]n|leer)/],
  ['Finanzas', /\b(pagar|pago|cuenta de|cuentas|banco|transferir|transferencia|deuda|cr[eé]dito|ahorro|presupuesto|impuesto|contribuciones|dividendo|arriendo|tarjeta|electricidad|luz|agua|gas)\b/],
  ['Compras y trámites', /\b(comprar|compras|supermercado|s[uú]per|feria|tr[aá]mite|notar[ií]a|registro civil|carnet|pasaporte|licencia|retirar|devolver|correo|encargar)/],
  ['Hogar', /\b(limpiar|lavar|ordenar|cocinar|aspirar|planchar|regar|reparar|arreglar|basura|ropa|casa|ampolleta|gasfiter|jard[ií]n)/],
  ['Proyectos', /\b(proyecto|emprendimiento|negocio|blog|portafolio)/],
];

const DURATION_RULES: [number, RegExp][] = [
  [60, /\b(reuni[oó]n|junta|m[eé]dico|dentista|doctor|clase|estudiar|examen|prueba|almuerzo|cena|terapia|kine|entrevista|curso)/],
  [45, /\b(ejercicio|gimnasio|gym|correr|trotar|nadar|yoga|pilates|entrenar|comprar|supermercado|feria|limpiar|cocinar|ordenar|caminar)/],
  [10, /\b(pagar|llamar|escribir|enviar|mandar|responder|transferir|agendar|reservar)/],
  [30, /\b(llevar|buscar|recoger|dejar|ir a)/],
];

const EVENT_RE =
  /\b(reuni[oó]n|cita|clase|hora (al|con|en|m[eé]dica)|m[eé]dico|dentista|entrevista|partido|vuelo|matrimonio|junta|almuerzo con|cena con|once con|llevar|buscar a|recoger|dejar a|control|terapia|kine|misa|turno)/;
const DEADLINE_RE = /\b(vence|vencimiento|plazo|fecha l[ií]mite|entregar|entrega de|[uú]ltimo d[ií]a)/;
const BIRTHDAY_RE = /\b(cumplea[ñn]os|cumple)\b/;

interface Temporal {
  date: string | null;
  time: string | null;
  partOfDay: Draft['part_of_day'];
  recurrence: Recurrence | null;
  duration: number | null;
}

function nextWeekday(today: string, target: number, allowToday: boolean): string {
  const wd = weekday(today);
  let diff = (target - wd + 7) % 7;
  if (diff === 0 && !allowToday) diff = 7;
  return addDays(today, diff);
}

function futureDate(today: string, month: number, day: number, year?: number): string {
  const [ty] = parts(today);
  let y = year ?? ty;
  if (y < 100) y += 2000;
  let d = toISODate(y, month, day);
  if (!year && d < today) d = toISODate(y + 1, month, day);
  return d;
}

function to24(h: number, min: number, suffix: string | undefined, pod: Draft['part_of_day']): string | null {
  if (h > 23 || min > 59) return null;
  const s = (suffix || '').toLowerCase();
  const pm = /pm|p\.m\.|tarde|noche/.test(s) || (!s && (pod === 'tarde' || pod === 'noche'));
  const am = /am|a\.m\.|mañana/.test(s);
  if (pm && h < 12) h += 12;
  else if (am && h === 12) h = 0;
  else if (!am && !pm && h >= 1 && h <= 6) h += 12; // "a las 3" casi siempre es de la tarde
  return `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
}

/** Extrae y elimina del texto las expresiones de tiempo. */
function extractTemporal(input: string, today: string): { rest: string; t: Temporal } {
  let s = ` ${input} `;
  const t: Temporal = { date: null, time: null, partOfDay: null, recurrence: null, duration: null };
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => void) => {
    const m = s.match(re);
    if (m) {
      fn(m);
      s = s.replace(m[0], ' ');
    }
    return !!m;
  };

  // Recurrencia
  take(/\b(?:todos los d[ií]as h[aá]biles|de lunes a viernes|d[ií]as h[aá]biles)\b/i, () => (t.recurrence = 'weekdays'));
  take(/\b(?:todos los d[ií]as|cada d[ií]a|diariamente|todas las (?:mañanas|tardes|noches))\b/i, () => (t.recurrence = 'daily'));
  take(new RegExp(`\\b(?:todos los|cada)\\s+${DAY_RE}\\b`, 'i'), (m) => {
    t.recurrence = 'weekly';
    t.date = nextWeekday(today, DAY_NAMES[norm(m[1])], true);
  });
  take(/\b(?:todos los|cada)\s+(\d{1,2})(?:\s+de cada mes)?\b/i, (m) => {
    t.recurrence = 'monthly';
    const [y, mo] = parts(today);
    const day = Number(m[1]);
    let d = toISODate(y, mo, Math.min(day, daysInMonth(today)));
    if (d < today) d = addMonths(d, 1);
    t.date = d;
  });
  take(/\b(?:cada semana|semanalmente|todas las semanas)\b/i, () => (t.recurrence = 'weekly'));
  take(/\b(?:cada mes|todos los meses|mensualmente|mensual)\b/i, () => (t.recurrence = 'monthly'));
  take(/\b(?:cada año|todos los años|anualmente|anual)\b/i, () => (t.recurrence = 'yearly'));

  // Parte del día
  take(/\besta (mañana|tarde|noche)\b/i, (m) => {
    t.partOfDay = m[1].toLowerCase() as Draft['part_of_day'];
    t.date = today;
  });
  take(/\b(?:en|por|de|durante) la (mañana|tarde|noche)\b/i, (m) => (t.partOfDay = m[1].toLowerCase() as Draft['part_of_day']));

  // Duración
  take(/\b(?:por|durante)\s+(una hora y media|hora y media|media hora)\b/i, (m) => (t.duration = /media hora/i.test(m[1]) && !/y media/i.test(m[1]) ? 30 : 90));
  take(/\b(?:por|durante)\s+(\d+|una?|dos|tres|cuatro)\s*(horas?|hrs?|minutos?|mins?)\b/i, (m) => {
    const n = NUM_WORDS[m[1].toLowerCase()] ?? Number(m[1]);
    t.duration = /^h/i.test(m[2]) ? n * 60 : n;
  });

  // Fechas
  if (!t.date) {
    take(/\bpasado mañana\b/i, () => (t.date = addDays(today, 2))) ||
      take(/\bhoy\b/i, () => (t.date = today)) ||
      take(/\bmañana\b/i, () => (t.date = addDays(today, 1))) ||
      take(new RegExp(`\\b(?:el\\s+)?(\\d{1,2})\\s+de\\s+${MONTH_RE}(?:\\s+(?:de|del)\\s+(\\d{4}))?\\b`, 'i'), (m) => {
        t.date = futureDate(today, MONTH_NAMES[m[2].toLowerCase()], Number(m[1]), m[3] ? Number(m[3]) : undefined);
      }) ||
      take(/\b(?:el\s+)?(\d{1,2})[\/-](\d{1,2})(?:[\/-](\d{2,4}))?\b/, (m) => {
        const mo = Number(m[2]);
        const d = Number(m[1]);
        if (mo >= 1 && mo <= 12 && d >= 1 && d <= 31) t.date = futureDate(today, mo, d, m[3] ? Number(m[3]) : undefined);
      }) ||
      take(new RegExp(`\\b(?:el\\s+|este\\s+|el\\s+pr[oó]ximo\\s+|pr[oó]ximo\\s+)?${DAY_RE}(\\s+que viene|\\s+pr[oó]ximo)?\\b`, 'i'), (m) => {
        const nextWeek = /pr[oó]ximo|que viene/i.test(m[0]);
        let d = nextWeekday(today, DAY_NAMES[norm(m[1])], /este/i.test(m[0]));
        if (nextWeek && d === today) d = addDays(d, 7);
        t.date = d;
      }) ||
      take(/\ben\s+(\d+|una?|dos|tres|cuatro|cinco|seis|siete|ocho|nueve|diez)\s+(d[ií]as?|semanas?)\b/i, (m) => {
        const n = NUM_WORDS[m[1].toLowerCase()] ?? Number(m[1]);
        t.date = addDays(today, /semana/i.test(m[2]) ? n * 7 : n);
      }) ||
      take(/\b(?:la pr[oó]xima semana|la semana que viene)\b/i, () => (t.date = nextWeekday(today, 1, false))) ||
      take(/\b(?:este |el )?(?:fin de semana|finde)\b/i, () => (t.date = weekday(today) === 6 ? today : nextWeekday(today, 6, true))) ||
      take(/\b(?:a |para )?fin de mes\b/i, () => {
        const [y, mo] = parts(today);
        t.date = toISODate(y, mo, daysInMonth(today));
      }) ||
      take(/\bel\s+(\d{1,2})\b(?!\s*(?::|hrs?|horas|am|pm))/i, (m) => {
        const day = Number(m[1]);
        if (day >= 1 && day <= 31) {
          const [y, mo] = parts(today);
          let d = toISODate(y, mo, Math.min(day, daysInMonth(today)));
          if (d < today) {
            const nm = addMonths(toISODate(y, mo, 1), 1);
            const [ny, nmo] = parts(nm);
            d = toISODate(ny, nmo, Math.min(day, daysInMonth(nm)));
          }
          t.date = d;
        }
      });
  }

  // Hora
  const SUFFIX = '(am|pm|a\\.m\\.|p\\.m\\.|de la mañana|de la tarde|de la noche)?';
  take(/\b(?:al |a )?mediod[ií]a\b/i, () => (t.time = '12:00')) ||
    take(new RegExp(`\\b(?:a las?|desde las?|tipo|como a las?|antes de las?|para las?|a eso de las?)\\s+(\\d{1,2})(?:[:.](\\d{2}))?\\s*(?:hrs?\\.?|horas)?\\s*${SUFFIX}`, 'i'), (m) => {
      t.time = to24(Number(m[1]), Number(m[2] || 0), m[3], t.partOfDay);
    }) ||
    take(new RegExp(`\\b(\\d{1,2}):(\\d{2})\\s*(?:hrs?\\.?|horas)?\\s*${SUFFIX}`, 'i'), (m) => {
      t.time = to24(Number(m[1]), Number(m[2]), m[3], t.partOfDay);
    }) ||
    take(/\b(\d{1,2})\s*(hrs?\.?|horas|am|pm)(?=\s|$|[,.])/i, (m) => {
      t.time = to24(Number(m[1]), 0, /am|pm/i.test(m[2]) ? m[2] : undefined, t.partOfDay);
    });

  return { rest: s.replace(/\s+/g, ' ').trim(), t };
}

function norm(w: string): string {
  return w.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
}

function cleanTitle(s: string): string {
  let out = s.replace(PRIORITY_RE, ' ').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
  let prev = '';
  while (prev !== out) {
    prev = out;
    out = out.replace(FILLERS, '').trim();
  }
  out = out
    .replace(/(?:\s|^)(?:el|la|los|las|a|al|de|del|para|por|en|y|e|que|con)$/i, '')
    .replace(/^[,.;:\-–\s]+|[,.;:\-–\s]+$/g, '')
    .trim();
  return out ? out[0].toUpperCase() + out.slice(1) : '';
}

function isActionable(s: string): boolean {
  const first = norm(s.split(/\s+/)[0] || '').replace(/[^a-zñ]/g, '');
  if (!first) return false;
  if (ITEM_NOUNS.test(s.toLowerCase())) return true;
  if (NOT_VERBS.has(first)) return false;
  return /(ar|er|ir)(me|te|se|lo|la|le|los|las|nos|les)?$/.test(first) && first.length > 2;
}

function classify(title: string, t: Temporal, hadPriorityWord: boolean): Omit<Draft, 'title' | 'date' | 'start_time' | 'part_of_day'> {
  const low = title.toLowerCase();
  let kind: Kind = 'task';
  if (BIRTHDAY_RE.test(low)) kind = 'birthday';
  else if (DEADLINE_RE.test(low)) kind = 'deadline';
  else if (EVENT_RE.test(low)) kind = 'event';

  let duration = t.duration ?? 30;
  if (!t.duration) for (const [min, re] of DURATION_RULES) if (re.test(low)) { duration = min; break; }

  let category: string | null = null;
  for (const [name, re] of CATEGORY_RULES) if (re.test(low)) { category = name; break; }
  if (!category && kind === 'birthday') category = 'Familia';

  const priority: Priority = hadPriorityWord ? 1 : kind === 'deadline' ? 1 : 2;
  const recurrence = kind === 'birthday' ? 'yearly' : t.recurrence;
  const needs_time = kind === 'event' && !t.time;
  return { kind, duration_minutes: kind === 'birthday' ? 30 : duration, category, priority, recurrence, needs_time };
}

/** Divide el texto en posibles actividades. */
function splitSegments(text: string): { seg: string; sep: string }[] {
  const out: { seg: string; sep: string }[] = [];
  const re = /(\n+|;|\.\s+|,\s*|\s+y\s+|\s+e\s+(?=[ií])|\s+(?:luego|despu[eé]s|adem[aá]s|tambi[eé]n)\s+)/gi;
  let last = 0;
  let sep = '';
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    out.push({ seg: text.slice(last, m.index), sep });
    sep = m[0];
    last = m.index + m[0].length;
  }
  out.push({ seg: text.slice(last), sep });
  return out.filter((x) => x.seg.trim());
}

export function parseText(text: string, today: string): Draft[] {
  const clean = text
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .replace(/ *([,;]) */g, '$1 ')
    .replace(/ *\n+ */g, '\n')
    .trim();
  if (!clean) return [];
  const drafts: (Draft & { _t: Temporal })[] = [];
  let ctxDate: string | null = null;
  let ctxPod: Draft['part_of_day'] = null;

  for (const { seg, sep } of splitSegments(clean)) {
    const hadPriority = PRIORITY_RE.test(seg);
    const { rest, t } = extractTemporal(seg, today);
    const stripped = cleanTitle(rest);
    if (t.date) { ctxDate = t.date; ctxPod = t.partOfDay; }
    else if (t.partOfDay) ctxPod = t.partOfDay;

    const prev = drafts[drafts.length - 1];
    if (prev && (!stripped || !isActionable(stripped))) {
      // Continuación de la actividad anterior: "comprar pan, leche y huevos"
      const extra = rest
        .replace(PRIORITY_RE, ' ')
        .replace(/(?:\s|^)(?:el|la|los|las|a|al|de|del|para|por|en|y|e|que|con)$/i, '')
        .replace(/^[,.;:\-–\s]+|[,.;:\-–\s]+$/g, '')
        .trim();
      if (extra) {
        const joiner = /,|;/.test(sep) ? ', ' : ' y ';
        prev.title = `${prev.title}${joiner}${extra}`.slice(0, 200);
      }
      if (!prev.start_time && t.time) { prev.start_time = t.time; prev.needs_time = false; }
      if (t.date && !prev._t.date) prev.date = t.date;
      if (t.recurrence && !prev.recurrence) prev.recurrence = t.recurrence;
      if (hadPriority) prev.priority = 1;
      continue;
    }
    if (!stripped) continue;

    const date = t.date ?? ctxDate;
    const pod = t.partOfDay ?? (t.date ? null : ctxPod);
    const time = t.time ?? null;
    const c = classify(stripped, { ...t, time }, hadPriority);
    drafts.push({
      title: stripped.slice(0, 200),
      date: date ?? (c.recurrence === 'daily' || c.recurrence === 'weekdays' ? today : null),
      start_time: time,
      part_of_day: time ? null : pod,
      ...c,
      _t: t,
    });
  }

  // Si nada tiene fecha, se asume hoy (lo más común al anotar rápido).
  const anyDate = drafts.some((d) => d.date);
  return drafts.map(({ _t, ...d }) => ({ ...d, date: d.date ?? (anyDate ? null : today) }));
}

/** Hora sugerida según la parte del día mencionada. */
export function suggestedTime(pod: Draft['part_of_day']): string | null {
  return pod === 'mañana' ? '09:00' : pod === 'tarde' ? '15:00' : pod === 'noche' ? '20:00' : null;
}
