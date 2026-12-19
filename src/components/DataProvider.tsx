'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { Activity, Category, Goal, GoalStep, List, ListItem, Profile, Snapshot, TableName } from '@/lib/types';
import { IS_CLOUD } from '@/lib/config';
import { cacheSnapshot, createCloudStore, createDemoStore, type DataStore, type Op, type Row } from '@/lib/store';
import { blankActivity, uid } from '@/lib/store/seed';
import { minutesNowIn, todayIn } from '@/lib/dates';
import { nextOccurrence } from '@/lib/recurrence';

export interface Toast {
  id: string;
  text: string;
  action?: { label: string; run: () => void };
}

type Move = { id: string; date: string | null; start_time?: string | null };

interface DataCtx {
  ready: boolean;
  error: string | null;
  mode: 'cloud' | 'demo';
  email: string | null;
  snap: Snapshot;
  today: string;
  nowMin: number;
  online: boolean;
  pendingSync: number;
  toasts: Toast[];
  toast: (text: string, action?: Toast['action']) => void;
  dismissToast: (id: string) => void;
  reload: () => Promise<void>;
  category: (id: string | null) => Category | undefined;
  addActivities: (items: Partial<Activity>[]) => Activity[];
  saveActivity: (a: Activity) => void;
  patchActivity: (id: string, patch: Partial<Activity>) => void;
  deleteActivity: (id: string) => void;
  toggleDone: (id: string, occurrence?: string) => void;
  applyMoves: (moves: Move[], countAsPostponed?: boolean) => void;
  saveCategory: (c: Category) => void;
  deleteCategory: (id: string) => void;
  saveList: (l: List) => void;
  deleteList: (id: string) => void;
  saveItem: (i: ListItem) => void;
  deleteItem: (id: string) => void;
  saveGoal: (g: Goal) => void;
  deleteGoal: (id: string) => void;
  saveStep: (s: GoalStep) => void;
  deleteStep: (id: string) => void;
  scheduleStep: (stepId: string, date: string) => void;
  updateProfile: (patch: Partial<Profile>) => void;
}

const EMPTY: Snapshot = {
  profile: {
    id: '', display_name: null, timezone: 'America/Santiago', day_start: '08:00', day_end: '21:00',
    buffer_minutes: 10, default_reminder_minutes: 15, morning_summary: true, morning_summary_time: '07:30',
    ai_consent: false, onboarded: true,
  },
  categories: [], activities: [], lists: [], list_items: [], goals: [], goal_steps: [],
};

const Ctx = createContext<DataCtx | null>(null);

export function useData() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useData fuera de DataProvider');
  return c;
}

const KEY: Record<TableName, keyof Snapshot> = {
  profiles: 'profile', categories: 'categories', activities: 'activities', lists: 'lists',
  list_items: 'list_items', goals: 'goals', goal_steps: 'goal_steps', push_subscriptions: 'profile',
};

function applyLocal(s: Snapshot, op: Op): Snapshot {
  const k = KEY[op.table];
  if (k === 'profile') {
    if (op.type === 'update') return { ...s, profile: { ...s.profile, ...op.patch } };
    if (op.type === 'upsert') return { ...s, profile: op.row as unknown as Profile };
    return s;
  }
  const arr = s[k] as unknown as Row[];
  let next: Row[];
  if (op.type === 'upsert') {
    const i = arr.findIndex((r) => r.id === op.row.id);
    next = i >= 0 ? arr.map((r, j) => (j === i ? { ...r, ...op.row } : r)) : [...arr, op.row];
  } else if (op.type === 'update') next = arr.map((r) => (r.id === op.id ? { ...r, ...op.patch } : r));
  else next = arr.filter((r) => r.id !== op.id);
  const out = { ...s, [k]: next } as Snapshot;
  if (op.type === 'remove') {
    if (op.table === 'lists') out.list_items = out.list_items.filter((i) => i.list_id !== op.id);
    if (op.table === 'goals') out.goal_steps = out.goal_steps.filter((i) => i.goal_id !== op.id);
    if (op.table === 'categories') out.activities = out.activities.map((a) => (a.category_id === op.id ? { ...a, category_id: null } : a));
    if (op.table === 'activities') out.goal_steps = out.goal_steps.map((g) => (g.activity_id === op.id ? { ...g, activity_id: null } : g));
  }
  return out;
}

export function DataProvider({ children }: { children: React.ReactNode }) {
  const storeRef = useRef<DataStore | null>(null);
  const snapRef = useRef<Snapshot>(EMPTY);
  const [snap, setSnap] = useState<Snapshot>(EMPTY);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [online, setOnline] = useState(true);
  const [pendingSync, setPendingSync] = useState(0);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [tick, setTick] = useState(() => Date.now());

  const tz = snap.profile.timezone || 'America/Santiago';
  const today = useMemo(() => todayIn(tz, new Date(tick)), [tz, tick]);
  const nowMin = useMemo(() => minutesNowIn(tz, new Date(tick)), [tz, tick]);

  const setBoth = useCallback((s: Snapshot) => {
    snapRef.current = s;
    setSnap(s);
  }, []);

  const toast = useCallback((text: string, action?: Toast['action']) => {
    const id = uid();
    setToasts((t) => [...t.slice(-2), { id, text, action }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), action ? 6500 : 3500);
  }, []);
  const dismissToast = useCallback((id: string) => setToasts((t) => t.filter((x) => x.id !== id)), []);

  const reload = useCallback(async () => {
    try {
      let store = storeRef.current;
      if (!store) {
        store = IS_CLOUD ? await createCloudStore() : createDemoStore();
        if (!store) {
          window.location.href = '/login';
          return;
        }
        storeRef.current = store;
      }
      const s = await store.load();
      setBoth(s);
      setPendingSync(store.pending());
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar tus datos');
    } finally {
      setReady(true);
    }
  }, [setBoth]);

  useEffect(() => {
    void reload();
    const i = setInterval(() => setTick(Date.now()), 30000);
    const goOnline = async () => {
      setOnline(true);
      await storeRef.current?.flush();
      setPendingSync(storeRef.current?.pending() ?? 0);
    };
    const goOffline = () => setOnline(false);
    const onVisible = () => {
      if (document.visibilityState === 'visible') {
        setTick(Date.now());
        if (navigator.onLine) void reload();
      }
    };
    setOnline(navigator.onLine);
    window.addEventListener('online', goOnline);
    window.addEventListener('offline', goOffline);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearInterval(i);
      window.removeEventListener('online', goOnline);
      window.removeEventListener('offline', goOffline);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [reload]);

  /** Aplica cambios en pantalla al instante y los guarda en segundo plano. */
  const commit = useCallback(
    (ops: Op[]) => {
      let s = snapRef.current;
      for (const op of ops) s = applyLocal(s, op);
      setBoth(s);
      const store = storeRef.current;
      if (!store) return;
      (async () => {
        for (const op of ops) {
          try {
            await store.apply(op);
          } catch (e) {
            toast('No se pudo guardar un cambio. Revisa tu conexión e inténtalo otra vez.');
            console.error(e);
            void reload();
            return;
          }
        }
        setPendingSync(store.pending());
        if (store.mode === 'cloud') cacheSnapshot(snapRef.current);
      })();
    },
    [reload, setBoth, toast],
  );

  const find = (id: string) => snapRef.current.activities.find((a) => a.id === id);

  const addActivities = useCallback(
    (items: Partial<Activity>[]) => {
      const created = items.map((p) => blankActivity({ ...p, id: p.id ?? uid() }));
      commit(created.map((a) => ({ type: 'upsert', table: 'activities', row: a as unknown as Row })));
      return created;
    },
    [commit],
  );

  const saveActivity = useCallback((a: Activity) => commit([{ type: 'upsert', table: 'activities', row: a as unknown as Row }]), [commit]);
  const patchActivity = useCallback(
    (id: string, patch: Partial<Activity>) => commit([{ type: 'update', table: 'activities', id, patch }]),
    [commit],
  );

  const deleteActivity = useCallback(
    (id: string) => {
      const a = find(id);
      if (!a) return;
      commit([{ type: 'remove', table: 'activities', id }]);
      toast('Actividad eliminada', {
        label: 'Deshacer',
        run: () => commit([{ type: 'upsert', table: 'activities', row: a as unknown as Row }]),
      });
    },
    [commit, toast],
  );

  const toggleDone = useCallback(
    (id: string, occurrence?: string) => {
      const a = find(id);
      if (!a) return;
      const now = new Date().toISOString();
      const ops: Op[] = [];
      const undo: Op[] = [];
      if (a.status === 'done') {
        ops.push({ type: 'update', table: 'activities', id, patch: { status: 'pending', completed_at: null } });
      } else if (a.recurrence && a.date) {
        const occ = occurrence ?? a.date;
        const copy = blankActivity({
          ...a, id: uid(), recurrence: null, recurrence_until: null, status: 'done', completed_at: now,
          date: occ, reminder_offsets: [], postponed_count: 0,
        });
        const next = nextOccurrence(occ < a.date ? a.date : occ, a.recurrence);
        ops.push({ type: 'upsert', table: 'activities', row: copy as unknown as Row });
        if (a.recurrence_until && next > a.recurrence_until) {
          ops.push({ type: 'remove', table: 'activities', id });
          undo.push({ type: 'upsert', table: 'activities', row: a as unknown as Row });
        } else {
          ops.push({ type: 'update', table: 'activities', id, patch: { date: next } });
          undo.push({ type: 'update', table: 'activities', id, patch: { date: a.date } });
        }
        undo.push({ type: 'remove', table: 'activities', id: copy.id });
      } else {
        ops.push({ type: 'update', table: 'activities', id, patch: { status: 'done', completed_at: now } });
        undo.push({ type: 'update', table: 'activities', id, patch: { status: 'pending', completed_at: null } });
      }
      const step = snapRef.current.goal_steps.find((g) => g.activity_id === id);
      if (step && a.status === 'pending' && !step.done) {
        ops.push({ type: 'update', table: 'goal_steps', id: step.id, patch: { done: true } });
        undo.push({ type: 'update', table: 'goal_steps', id: step.id, patch: { done: false } });
      }
      commit(ops);
      if (a.status === 'pending') toast(`¡Listo! «${a.title}»`, { label: 'Deshacer', run: () => commit(undo) });
    },
    [commit, toast],
  );

  const applyMoves = useCallback(
    (moves: Move[], countAsPostponed = true) => {
      const ops: Op[] = moves.flatMap((m) => {
        const a = find(m.id);
        if (!a) return [];
        const patch: Partial<Activity> = { date: m.date };
        if (m.start_time !== undefined) {
          patch.start_time = m.start_time;
          patch.time_fixed = m.start_time ? a.time_fixed && a.start_time === m.start_time : false;
        } else if (!a.time_fixed && a.kind !== 'event') patch.start_time = null;
        if (countAsPostponed && a.date && m.date && m.date > a.date) patch.postponed_count = Math.min(99, a.postponed_count + 1);
        return [{ type: 'update', table: 'activities', id: m.id, patch } as Op];
      });
      commit(ops);
    },
    [commit],
  );

  const simple = <T extends { id: string }>(table: TableName) => ({
    save: (row: T) => commit([{ type: 'upsert', table, row: row as unknown as Row }]),
    remove: (id: string) => commit([{ type: 'remove', table, id }]),
  });

  const cats = simple<Category>('categories');
  const lists = simple<List>('lists');
  const items = simple<ListItem>('list_items');
  const goals = simple<Goal>('goals');
  const steps = simple<GoalStep>('goal_steps');

  const scheduleStep = useCallback(
    (stepId: string, date: string) => {
      const step = snapRef.current.goal_steps.find((s) => s.id === stepId);
      if (!step) return;
      const act = blankActivity({ title: step.title, date, category_id: snapRef.current.categories.find((c) => c.name === 'Proyectos')?.id ?? null });
      commit([
        { type: 'upsert', table: 'activities', row: act as unknown as Row },
        { type: 'update', table: 'goal_steps', id: stepId, patch: { activity_id: act.id } },
      ]);
      toast('Paso agendado');
    },
    [commit, toast],
  );

  const updateProfile = useCallback(
    (patch: Partial<Profile>) => commit([{ type: 'update', table: 'profiles', id: snapRef.current.profile.id, patch }]),
    [commit],
  );

  const category = useCallback((id: string | null) => (id ? snap.categories.find((c) => c.id === id) : undefined), [snap.categories]);

  const value: DataCtx = {
    ready, error,
    mode: storeRef.current?.mode ?? (IS_CLOUD ? 'cloud' : 'demo'),
    email: storeRef.current?.email ?? null,
    snap, today, nowMin, online, pendingSync, toasts, toast, dismissToast, reload, category,
    addActivities, saveActivity, patchActivity, deleteActivity, toggleDone, applyMoves,
    saveCategory: cats.save, deleteCategory: cats.remove,
    saveList: lists.save, deleteList: lists.remove,
    saveItem: items.save, deleteItem: items.remove,
    saveGoal: goals.save, deleteGoal: goals.remove,
    saveStep: steps.save, deleteStep: steps.remove,
    scheduleStep, updateProfile,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
