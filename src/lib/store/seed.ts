import type { Activity, Category, Snapshot } from '../types';
import { DEFAULT_PROFILE } from '../types';
import { addDays, browserTimeZone, todayIn } from '../dates';

export const DEFAULT_CATEGORIES: Omit<Category, 'id'>[] = [
  { name: 'Personal', color: '#2F6F6A', icon: '🌿', position: 0 },
  { name: 'Trabajo', color: '#4A6FA5', icon: '💼', position: 1 },
  { name: 'Estudios', color: '#7A5BA8', icon: '📚', position: 2 },
  { name: 'Familia', color: '#D97B66', icon: '🏡', position: 3 },
  { name: 'Hogar', color: '#B08A4E', icon: '🧺', position: 4 },
  { name: 'Compras y trámites', color: '#C9853C', icon: '🛒', position: 5 },
  { name: 'Salud', color: '#3E9A86', icon: '🩺', position: 6 },
  { name: 'Finanzas', color: '#5B7F4F', icon: '💳', position: 7 },
  { name: 'Ejercicio y ocio', color: '#E0735A', icon: '🏃', position: 8 },
  { name: 'Proyectos', color: '#6B6FA8', icon: '🚀', position: 9 },
];

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
      });

export function blankActivity(p: Partial<Activity> = {}): Activity {
  return {
    id: uid(),
    title: '',
    notes: null,
    category_id: null,
    kind: 'task',
    date: null,
    start_time: null,
    time_fixed: false,
    duration_minutes: 30,
    priority: 2,
    status: 'pending',
    completed_at: null,
    recurrence: null,
    recurrence_until: null,
    reminder_offsets: [],
    postponed_count: 0,
    ...p,
  };
}

/** Datos de ejemplo para el modo demostración. */
export function demoSeed(): Snapshot {
  const tz = browserTimeZone();
  const today = todayIn(tz);
  const categories: Category[] = DEFAULT_CATEGORIES.map((c) => ({ ...c, id: uid() }));
  const cat = (name: string) => categories.find((c) => c.name === name)!.id;
  const a = (p: Partial<Activity>) => blankActivity(p);

  const activities: Activity[] = [
    a({ title: 'Llevar a Tomás al colegio', date: today, start_time: '08:00', time_fixed: true, kind: 'event', category_id: cat('Familia'), reminder_offsets: [15], recurrence: 'weekdays' }),
    a({ title: 'Tomar vitamina D', date: today, start_time: '09:00', time_fixed: true, duration_minutes: 5, category_id: cat('Salud'), reminder_offsets: [0], recurrence: 'daily' }),
    a({ title: 'Reunión de equipo', date: today, start_time: '15:00', time_fixed: true, kind: 'event', duration_minutes: 60, category_id: cat('Trabajo'), reminder_offsets: [15] }),
    a({ title: 'Pagar la electricidad', date: today, kind: 'deadline', priority: 1, duration_minutes: 10, category_id: cat('Finanzas'), reminder_offsets: [1440, 0] }),
    a({ title: 'Comprar alimentos', date: today, duration_minutes: 45, category_id: cat('Compras y trámites') }),
    a({ title: 'Hacer ejercicio', date: today, duration_minutes: 45, priority: 3, category_id: cat('Ejercicio y ocio') }),
    a({ title: 'Llamar al banco por la tarjeta', date: addDays(today, -1), duration_minutes: 15, category_id: cat('Finanzas') }),
    a({ title: 'Dentista', date: addDays(today, 1), start_time: '10:30', time_fixed: true, kind: 'event', duration_minutes: 60, category_id: cat('Salud'), reminder_offsets: [60, 1440] }),
    a({ title: 'Renovar permiso de circulación', date: addDays(today, 6), kind: 'deadline', priority: 1, category_id: cat('Compras y trámites'), reminder_offsets: [1440, 0] }),
    a({ title: 'Cumpleaños de la abuela Rosa', date: addDays(today, 4), kind: 'birthday', recurrence: 'yearly', category_id: cat('Familia'), reminder_offsets: [1440, 0] }),
  ];

  const listCompras = uid();
  const listCasa = uid();
  const goalId = uid();
  return {
    profile: { id: 'demo', ...DEFAULT_PROFILE, timezone: tz, display_name: null, onboarded: false },
    categories,
    activities,
    lists: [
      { id: listCompras, name: 'Compras', icon: '🛒', color: '#C9853C', position: 0 },
      { id: listCasa, name: 'Pendientes de la casa', icon: '🧺', color: '#B08A4E', position: 1 },
    ],
    list_items: [
      { id: uid(), list_id: listCompras, text: 'Pan', done: false, position: 0 },
      { id: uid(), list_id: listCompras, text: 'Leche', done: true, position: 1 },
      { id: uid(), list_id: listCompras, text: 'Fruta para la semana', done: false, position: 2 },
      { id: uid(), list_id: listCasa, text: 'Cambiar ampolleta del pasillo', done: false, position: 0 },
    ],
    goals: [
      { id: goalId, title: 'Correr 5 km sin parar', description: null, horizon: 'medium', target_date: addDays(today, 60), status: 'active' },
    ],
    goal_steps: [
      { id: uid(), goal_id: goalId, title: 'Comprar zapatillas adecuadas', done: true, activity_id: null, position: 0 },
      { id: uid(), goal_id: goalId, title: 'Trotar 20 minutos 3 veces por semana', done: false, activity_id: null, position: 1 },
      { id: uid(), goal_id: goalId, title: 'Correr 3 km', done: false, activity_id: null, position: 2 },
    ],
  };
}
