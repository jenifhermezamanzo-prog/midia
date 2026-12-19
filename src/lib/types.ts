export type Kind = 'task' | 'event' | 'deadline' | 'birthday';
export type Status = 'pending' | 'done';
export type Recurrence = 'daily' | 'weekdays' | 'weekly' | 'monthly' | 'yearly';
export type Priority = 1 | 2 | 3;
export type Horizon = 'short' | 'medium' | 'long';

export interface Profile {
  id: string;
  display_name: string | null;
  timezone: string;
  day_start: string; // HH:MM[:SS]
  day_end: string;
  buffer_minutes: number;
  default_reminder_minutes: number;
  morning_summary: boolean;
  morning_summary_time: string;
  ai_consent: boolean;
  onboarded: boolean;
}

export interface Category {
  id: string;
  user_id?: string;
  name: string;
  color: string;
  icon: string;
  position: number;
}

export interface Activity {
  id: string;
  user_id?: string;
  title: string;
  notes: string | null;
  category_id: string | null;
  kind: Kind;
  date: string | null; // YYYY-MM-DD
  start_time: string | null; // HH:MM[:SS]
  time_fixed: boolean;
  duration_minutes: number;
  priority: Priority;
  status: Status;
  completed_at: string | null;
  recurrence: Recurrence | null;
  recurrence_until: string | null;
  reminder_offsets: number[];
  postponed_count: number;
  created_at?: string;
  updated_at?: string;
}

export interface List {
  id: string;
  user_id?: string;
  name: string;
  icon: string;
  color: string;
  position: number;
}

export interface ListItem {
  id: string;
  user_id?: string;
  list_id: string;
  text: string;
  done: boolean;
  position: number;
}

export interface Goal {
  id: string;
  user_id?: string;
  title: string;
  description: string | null;
  horizon: Horizon;
  target_date: string | null;
  status: 'active' | 'achieved' | 'archived';
  created_at?: string;
}

export interface GoalStep {
  id: string;
  user_id?: string;
  goal_id: string;
  title: string;
  done: boolean;
  activity_id: string | null;
  position: number;
}

export interface Snapshot {
  profile: Profile;
  categories: Category[];
  activities: Activity[];
  lists: List[];
  list_items: ListItem[];
  goals: Goal[];
  goal_steps: GoalStep[];
}

export type TableName =
  | 'profiles'
  | 'categories'
  | 'activities'
  | 'lists'
  | 'list_items'
  | 'goals'
  | 'goal_steps'
  | 'push_subscriptions';

/** Actividad propuesta por el intérprete de texto (antes de guardarse). */
export interface Draft {
  title: string;
  date: string | null;
  start_time: string | null;
  duration_minutes: number;
  kind: Kind;
  priority: Priority;
  recurrence: Recurrence | null;
  category: string | null; // nombre de categoría
  needs_time: boolean; // compromiso que requiere hora y no la tiene
  part_of_day: 'mañana' | 'tarde' | 'noche' | null;
}

export const DEFAULT_PROFILE: Omit<Profile, 'id'> = {
  display_name: null,
  timezone: 'America/Santiago',
  day_start: '08:00',
  day_end: '21:00',
  buffer_minutes: 10,
  default_reminder_minutes: 15,
  morning_summary: true,
  morning_summary_time: '07:30',
  ai_consent: false,
  onboarded: false,
};

export const PRIORITY_LABEL: Record<Priority, string> = { 1: 'Alta', 2: 'Media', 3: 'Baja' };
export const KIND_LABEL: Record<Kind, string> = {
  task: 'Tarea',
  event: 'Compromiso',
  deadline: 'Vencimiento',
  birthday: 'Cumpleaños',
};
export const RECURRENCE_LABEL: Record<Recurrence, string> = {
  daily: 'Todos los días',
  weekdays: 'Lunes a viernes',
  weekly: 'Cada semana',
  monthly: 'Cada mes',
  yearly: 'Cada año',
};
