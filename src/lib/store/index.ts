'use client';
// Capa de datos. Dos implementaciones con la misma interfaz:
//  · cloud: Supabase (cuentas reales, RLS) + cola de cambios sin conexión
//  · demo: localStorage (cuando Supabase no está configurado)

import type { Snapshot, TableName } from '../types';
import { DEFAULT_PROFILE } from '../types';
import { supabaseBrowser } from '../supabase/client';
import { demoSeed } from './seed';

export type Row = Record<string, unknown> & { id: string };
export type Op =
  | { type: 'upsert'; table: TableName; row: Row }
  | { type: 'update'; table: TableName; id: string; patch: Record<string, unknown> }
  | { type: 'remove'; table: TableName; id: string };

export interface DataStore {
  mode: 'cloud' | 'demo';
  userId: string;
  email: string | null;
  load(): Promise<Snapshot>;
  apply(op: Op): Promise<void>;
  pending(): number;
  flush(): Promise<void>;
}

const CACHE_KEY = 'midia:snapshot';
const QUEUE_KEY = 'midia:queue';
const DEMO_KEY = 'midia:demo';

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function writeJSON(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* almacenamiento lleno o bloqueado: se ignora */
  }
}

export function cacheSnapshot(s: Snapshot) {
  writeJSON(`${CACHE_KEY}:${s.profile.id}`, s);
}

const isNetworkError = (e: unknown) =>
  (typeof navigator !== 'undefined' && !navigator.onLine) ||
  (e instanceof TypeError && /fetch|network|load failed/i.test(e.message));

// ─────────────────────────────────────────────────────────────
// Supabase
// ─────────────────────────────────────────────────────────────
export async function createCloudStore(): Promise<DataStore | null> {
  const sb = supabaseBrowser();
  const { data } = await sb.auth.getSession();
  const user = data.session?.user;
  if (!user) return null;
  const userId = user.id;
  const queueKey = `${QUEUE_KEY}:${userId}`;
  let flushing = false;

  async function run(op: Op) {
    let res;
    if (op.type === 'upsert') {
      const row = op.table === 'profiles' ? withoutUserId(op.row) : { ...op.row, user_id: userId };
      res = await sb.from(op.table).upsert(row);
    } else if (op.type === 'update') {
      res = await sb.from(op.table).update(withoutUserId(op.patch)).eq('id', op.id);
    } else {
      res = await sb.from(op.table).delete().eq('id', op.id);
    }
    if (res.error) throw Object.assign(new Error(res.error.message), { code: res.error.code });
  }

  const store: DataStore = {
    mode: 'cloud',
    userId,
    email: user.email ?? null,
    async load() {
      try {
        await store.flush();
        const [profile, categories, activities, lists, items, goals, steps] = await Promise.all([
          sb.from('profiles').select('*').eq('id', userId).maybeSingle(),
          sb.from('categories').select('*').order('position'),
          sb.from('activities').select('*').order('date', { ascending: true, nullsFirst: false }),
          sb.from('lists').select('*').order('position'),
          sb.from('list_items').select('*').order('position'),
          sb.from('goals').select('*').order('created_at'),
          sb.from('goal_steps').select('*').order('position'),
        ]);
        const err = [profile, categories, activities, lists, items, goals, steps].find((r) => r.error)?.error;
        if (err) throw new Error(err.message);
        const snap: Snapshot = {
          profile: profile.data ?? { id: userId, ...DEFAULT_PROFILE },
          categories: categories.data ?? [],
          activities: (activities.data ?? []).map(normalizeActivity),
          lists: lists.data ?? [],
          list_items: items.data ?? [],
          goals: goals.data ?? [],
          goal_steps: steps.data ?? [],
        };
        cacheSnapshot(snap);
        return snap;
      } catch (e) {
        const cached = readJSON<Snapshot | null>(`${CACHE_KEY}:${userId}`, null);
        if (cached && isNetworkError(e)) return cached;
        throw e;
      }
    },
    async apply(op) {
      const queue = readJSON<Op[]>(queueKey, []);
      if (queue.length) {
        writeJSON(queueKey, [...queue, op]);
        void store.flush();
        return;
      }
      try {
        await run(op);
      } catch (e) {
        if (isNetworkError(e)) writeJSON(queueKey, [...queue, op]);
        else throw e;
      }
    },
    pending: () => readJSON<Op[]>(queueKey, []).length,
    async flush() {
      if (flushing) return;
      flushing = true;
      try {
        let queue = readJSON<Op[]>(queueKey, []);
        while (queue.length) {
          try {
            await run(queue[0]);
          } catch (e) {
            if (isNetworkError(e)) break;
            console.warn('Cambio descartado al sincronizar', queue[0], e);
          }
          queue = queue.slice(1);
          writeJSON(queueKey, queue);
        }
      } finally {
        flushing = false;
      }
    },
  };
  return store;
}

function withoutUserId(row: Record<string, unknown>) {
  const { user_id: _omit, ...rest } = row;
  return rest;
}

function normalizeActivity<T extends { start_time?: string | null; reminder_offsets?: number[] | null }>(a: T): T {
  return { ...a, start_time: a.start_time ? a.start_time.slice(0, 5) : null, reminder_offsets: a.reminder_offsets ?? [] };
}

// ─────────────────────────────────────────────────────────────
// Demostración (localStorage)
// ─────────────────────────────────────────────────────────────
export function createDemoStore(): DataStore {
  const tableKey: Record<TableName, keyof Snapshot | null> = {
    profiles: 'profile',
    categories: 'categories',
    activities: 'activities',
    lists: 'lists',
    list_items: 'list_items',
    goals: 'goals',
    goal_steps: 'goal_steps',
    push_subscriptions: null,
  };
  const read = () => readJSON<Snapshot | null>(DEMO_KEY, null);
  return {
    mode: 'demo',
    userId: 'demo',
    email: null,
    async load() {
      let s = read();
      if (!s) {
        s = demoSeed();
        writeJSON(DEMO_KEY, s);
      }
      return s;
    },
    async apply(op) {
      const s = read() ?? demoSeed();
      const k = tableKey[op.table];
      if (!k) return;
      if (k === 'profile') {
        if (op.type === 'upsert') s.profile = op.row as unknown as Snapshot['profile'];
        if (op.type === 'update') s.profile = { ...s.profile, ...op.patch };
      } else {
        const arr = s[k] as unknown as Row[];
        let next: Row[];
        if (op.type === 'upsert') {
          const i = arr.findIndex((r) => r.id === op.row.id);
          next = i >= 0 ? arr.map((r, j) => (j === i ? { ...r, ...op.row } : r)) : [...arr, op.row];
        } else if (op.type === 'update') {
          next = arr.map((r) => (r.id === op.id ? { ...r, ...op.patch } : r));
        } else {
          next = arr.filter((r) => r.id !== op.id);
          // cascadas básicas
          if (op.table === 'lists') s.list_items = s.list_items.filter((i) => i.list_id !== op.id);
          if (op.table === 'goals') s.goal_steps = s.goal_steps.filter((i) => i.goal_id !== op.id);
          if (op.table === 'categories') s.activities = s.activities.map((a) => (a.category_id === op.id ? { ...a, category_id: null } : a));
          if (op.table === 'activities') s.goal_steps = s.goal_steps.map((g) => (g.activity_id === op.id ? { ...g, activity_id: null } : g));
        }
        (s as unknown as Record<string, Row[]>)[k] = next;
      }
      writeJSON(DEMO_KEY, s);
    },
    pending: () => 0,
    async flush() {},
  };
}

export function resetDemo() {
  try {
    localStorage.removeItem(DEMO_KEY);
  } catch {
    /* nada */
  }
}
