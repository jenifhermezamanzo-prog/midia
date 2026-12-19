-- MI DÍA · Programador de recordatorios
-- Ejecuta este archivo en el SQL Editor de Supabase DESPUÉS de desplegar la app en Vercel.
-- Llama cada minuto al endpoint /api/cron/reminders, que envía los avisos que correspondan.
--
-- Antes de ejecutarlo, reemplaza:
--   https://TU-APP.vercel.app   → la URL pública de tu app
--   TU_CRON_SECRET              → el mismo valor que pusiste en la variable CRON_SECRET de Vercel

create extension if not exists pg_cron;
create extension if not exists pg_net;

-- Guarda la URL y el secreto en Vault (cifrados), no en texto plano dentro del job.
select vault.create_secret('https://TU-APP.vercel.app', 'mi_dia_app_url');
select vault.create_secret('TU_CRON_SECRET', 'mi_dia_cron_secret');

select cron.schedule(
  'mi-dia-recordatorios',
  '* * * * *',
  $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'mi_dia_app_url') || '/api/cron/reminders',
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'mi_dia_cron_secret')
    ),
    body := '{}'::jsonb,
    timeout_milliseconds := 20000
  );
  $$
);

-- Limpieza semanal del registro de avisos (conserva 30 días)
select cron.schedule(
  'mi-dia-limpieza-avisos',
  '15 4 * * 0',
  $$ delete from public.notification_log where sent_at < now() - interval '30 days'; $$
);

-- Para revisar:   select * from cron.job_run_details order by start_time desc limit 10;
-- Para detener:   select cron.unschedule('mi-dia-recordatorios');
