-- Pruebas de aislamiento entre cuentas. Debe terminar con "TODAS LAS PRUEBAS OK".
\set ON_ERROR_STOP on
insert into auth.users (id, email, raw_user_meta_data) values
  ('11111111-1111-1111-1111-111111111111', 'ana@example.com', '{"name":"Ana María"}'),
  ('22222222-2222-2222-2222-222222222222', 'luis@example.com', '{}');

do $$
declare n int; cat uuid; other_list uuid; c int;
begin
  -- datos iniciales creados por el trigger
  select count(*) into n from public.categories where user_id = '11111111-1111-1111-1111-111111111111';
  assert n = 10, 'se esperaban 10 categorías iniciales, hay ' || n;
  select count(*) into n from public.lists where user_id = '11111111-1111-1111-1111-111111111111';
  assert n = 2, 'se esperaban 2 listas iniciales';
  assert (select display_name from public.profiles where id = '11111111-1111-1111-1111-111111111111') = 'Ana',
    'nombre de perfil';
end $$;

-- Actuar como Ana
set role authenticated;
select set_config('request.jwt.claim.sub', '11111111-1111-1111-1111-111111111111', false);

insert into public.activities (title, date, start_time, reminder_offsets)
values ('Llevar a Tomás al colegio', '2026-12-18', '08:00', '{15}');

do $$
declare n int; luis_list uuid; luis_cat uuid; ok boolean := false;
begin
  select count(*) into n from public.activities;
  assert n = 1, 'Ana ve su actividad';
  select count(*) into n from public.categories;
  assert n = 10, 'Ana solo ve sus 10 categorías';
  select count(*) into n from public.profiles;
  assert n = 1, 'Ana solo ve su perfil';

  -- Intentar escribir con user_id de otra persona
  begin
    insert into public.activities (user_id, title) values ('22222222-2222-2222-2222-222222222222', 'intruso');
  exception when insufficient_privilege or check_violation then ok := true;
  end;
  assert ok, 'no debe poder crear actividades para otra cuenta';

  -- Intentar agregar ítems a una lista ajena (conociendo su id)
  reset role;
  select id into luis_list from public.lists where user_id = '22222222-2222-2222-2222-222222222222' limit 1;
  select id into luis_cat from public.categories where user_id = '22222222-2222-2222-2222-222222222222' limit 1;
  set role authenticated;
  ok := false;
  begin
    insert into public.list_items (list_id, text) values (luis_list, 'intruso');
  exception when insufficient_privilege or check_violation then ok := true;
  end;
  assert ok, 'no debe poder agregar ítems a una lista ajena';

  ok := false;
  begin
    insert into public.activities (title, category_id) values ('x', luis_cat);
  exception when insufficient_privilege or check_violation then ok := true;
  end;
  assert ok, 'no debe poder usar una categoría ajena';

  -- Contador de IA
  assert public.bump_ai_usage() = 1, 'primer uso';
  assert public.bump_ai_usage() = 2, 'segundo uso';
end $$;

-- Actuar como Luis: no ve nada de Ana
select set_config('request.jwt.claim.sub', '22222222-2222-2222-2222-222222222222', false);
do $$
declare n int;
begin
  select count(*) into n from public.activities;
  assert n = 0, 'Luis no ve actividades de Ana';
  update public.activities set title = 'hackeado';
  reset role;
  assert (select title from public.activities limit 1) = 'Llevar a Tomás al colegio', 'Luis no puede modificar';
  set role authenticated;
  select count(*) into n from public.notification_log;
  assert n = 0;
end $$;

reset role;
-- Borrar la cuenta elimina todo en cascada
delete from auth.users where id = '11111111-1111-1111-1111-111111111111';
do $$ begin
  assert (select count(*) from public.activities) = 0, 'cascada actividades';
  assert (select count(*) from public.categories where user_id = '11111111-1111-1111-1111-111111111111') = 0, 'cascada categorías';
end $$;

select 'TODAS LAS PRUEBAS OK' as resultado;
