-- MI DÍA · Esquema inicial
-- Cada tabla pertenece a un usuario (user_id) y está protegida con Row Level Security:
-- una persona solo puede leer y modificar sus propios datos.

create extension if not exists pgcrypto;

-- ─────────────────────────────────────────────────────────────
-- Perfiles y preferencias
-- ─────────────────────────────────────────────────────────────
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  user_id uuid generated always as (id) stored,
  display_name text check (char_length(display_name) <= 60),
  timezone text not null default 'America/Santiago',
  day_start time not null default '08:00',
  day_end time not null default '21:00',
  buffer_minutes smallint not null default 10 check (buffer_minutes between 0 and 60),
  default_reminder_minutes smallint not null default 15 check (default_reminder_minutes between 0 and 10080),
  morning_summary boolean not null default true,
  morning_summary_time time not null default '07:30',
  ai_consent boolean not null default false,
  onboarded boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- ─────────────────────────────────────────────────────────────
-- Categorías de actividades (editables por el usuario)
-- ─────────────────────────────────────────────────────────────
create table public.categories (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 40),
  color text not null default '#2F6F6A' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  icon text not null default '•' check (char_length(icon) <= 8),
  position smallint not null default 0,
  created_at timestamptz not null default now(),
  unique (user_id, name)
);

-- ─────────────────────────────────────────────────────────────
-- Actividades (tareas, compromisos, vencimientos, cumpleaños)
-- ─────────────────────────────────────────────────────────────
create table public.activities (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  notes text check (char_length(notes) <= 2000),
  category_id uuid references public.categories (id) on delete set null,
  kind text not null default 'task' check (kind in ('task', 'event', 'deadline', 'birthday')),
  date date,                          -- día en la zona horaria del usuario (null = sin fecha)
  start_time time,                    -- hora local (null = sin hora)
  time_fixed boolean not null default false, -- true: hora puesta por la persona; false: la puso el planificador
  duration_minutes smallint not null default 30 check (duration_minutes between 5 and 1440),
  priority smallint not null default 2 check (priority between 1 and 3), -- 1 alta · 2 media · 3 baja
  status text not null default 'pending' check (status in ('pending', 'done')),
  completed_at timestamptz,
  recurrence text check (recurrence in ('daily', 'weekdays', 'weekly', 'monthly', 'yearly')),
  recurrence_until date,
  reminder_offsets integer[] not null default '{}', -- minutos de anticipación de cada aviso
  postponed_count smallint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index activities_user_date_idx on public.activities (user_id, date);
create index activities_pending_date_idx on public.activities (date) where status = 'pending';

-- ─────────────────────────────────────────────────────────────
-- Listas personalizadas (compras, casa, estudios…)
-- ─────────────────────────────────────────────────────────────
create table public.lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 60),
  icon text not null default '📝' check (char_length(icon) <= 8),
  color text not null default '#2F6F6A' check (color ~ '^#[0-9A-Fa-f]{6}$'),
  position smallint not null default 0,
  created_at timestamptz not null default now()
);

create table public.list_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  list_id uuid not null references public.lists (id) on delete cascade,
  text text not null check (char_length(text) between 1 and 300),
  done boolean not null default false,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index list_items_list_idx on public.list_items (list_id);

-- ─────────────────────────────────────────────────────────────
-- Objetivos personales y sus pasos
-- ─────────────────────────────────────────────────────────────
create table public.goals (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 150),
  description text check (char_length(description) <= 2000),
  horizon text not null default 'short' check (horizon in ('short', 'medium', 'long')),
  target_date date,
  status text not null default 'active' check (status in ('active', 'achieved', 'archived')),
  created_at timestamptz not null default now()
);

create table public.goal_steps (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  goal_id uuid not null references public.goals (id) on delete cascade,
  title text not null check (char_length(title) between 1 and 200),
  done boolean not null default false,
  activity_id uuid references public.activities (id) on delete set null,
  position integer not null default 0,
  created_at timestamptz not null default now()
);
create index goal_steps_goal_idx on public.goal_steps (goal_id);

-- ─────────────────────────────────────────────────────────────
-- Notificaciones push
-- ─────────────────────────────────────────────────────────────
create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

-- Registro de avisos enviados (evita duplicados). Solo lo escribe el servidor.
create table public.notification_log (
  user_id uuid not null references auth.users (id) on delete cascade,
  key text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, key)
);

-- Uso diario del asistente IA (control de costos en modo SaaS)
create table public.ai_usage (
  user_id uuid not null references auth.users (id) on delete cascade,
  day date not null,
  count integer not null default 0,
  primary key (user_id, day)
);

-- ─────────────────────────────────────────────────────────────
-- updated_at automático
-- ─────────────────────────────────────────────────────────────
create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

create trigger activities_touch before update on public.activities
  for each row execute function public.touch_updated_at();
create trigger profiles_touch before update on public.profiles
  for each row execute function public.touch_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Seguridad por fila
-- ─────────────────────────────────────────────────────────────
alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.activities enable row level security;
alter table public.lists enable row level security;
alter table public.list_items enable row level security;
alter table public.goals enable row level security;
alter table public.goal_steps enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.notification_log enable row level security;
alter table public.ai_usage enable row level security;

create policy "perfil propio" on public.profiles
  for all to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

create policy "categorías propias" on public.categories
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "actividades propias" on public.activities
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and (category_id is null or exists (
      select 1 from public.categories c where c.id = category_id and c.user_id = (select auth.uid())))
  );

create policy "listas propias" on public.lists
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "ítems propios" on public.list_items
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.lists l where l.id = list_id and l.user_id = (select auth.uid()))
  );

create policy "objetivos propios" on public.goals
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

create policy "pasos propios" on public.goal_steps
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (
    user_id = (select auth.uid())
    and exists (select 1 from public.goals g where g.id = goal_id and g.user_id = (select auth.uid()))
    and (activity_id is null or exists (
      select 1 from public.activities a where a.id = activity_id and a.user_id = (select auth.uid())))
  );

create policy "suscripciones propias" on public.push_subscriptions
  for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- notification_log y ai_usage: sin políticas para usuarios (solo service role / funciones).

-- ─────────────────────────────────────────────────────────────
-- Contador de uso del asistente (lo llama la API con la sesión del usuario)
-- ─────────────────────────────────────────────────────────────
create or replace function public.bump_ai_usage()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
  tz text;
  today date;
  n integer;
begin
  if uid is null then
    raise exception 'not authenticated';
  end if;
  select timezone into tz from public.profiles where id = uid;
  today := (now() at time zone coalesce(tz, 'UTC'))::date;
  insert into public.ai_usage (user_id, day, count) values (uid, today, 1)
  on conflict (user_id, day) do update set count = public.ai_usage.count + 1
  returning count into n;
  return n;
end $$;

revoke all on function public.bump_ai_usage() from public, anon;
grant execute on function public.bump_ai_usage() to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Datos iniciales para cada cuenta nueva
-- ─────────────────────────────────────────────────────────────
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, nullif(split_part(coalesce(new.raw_user_meta_data ->> 'name', new.raw_user_meta_data ->> 'full_name', ''), ' ', 1), ''));

  insert into public.categories (user_id, name, color, icon, position) values
    (new.id, 'Personal',          '#2F6F6A', '🌿', 0),
    (new.id, 'Trabajo',           '#4A6FA5', '💼', 1),
    (new.id, 'Estudios',          '#7A5BA8', '📚', 2),
    (new.id, 'Familia',           '#D97B66', '🏡', 3),
    (new.id, 'Hogar',             '#B08A4E', '🧺', 4),
    (new.id, 'Compras y trámites','#C9853C', '🛒', 5),
    (new.id, 'Salud',             '#3E9A86', '🩺', 6),
    (new.id, 'Finanzas',          '#5B7F4F', '💳', 7),
    (new.id, 'Ejercicio y ocio',  '#E0735A', '🏃', 8),
    (new.id, 'Proyectos',         '#6B6FA8', '🚀', 9);

  insert into public.lists (user_id, name, icon, color, position) values
    (new.id, 'Compras',               '🛒', '#C9853C', 0),
    (new.id, 'Pendientes de la casa', '🧺', '#B08A4E', 1);

  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
