-- 42 · Avisos del podio del ranking
-- Dos reglas automáticas nuevas en Panel › Notificaciones › Automáticas:
--   "Entra al podio" (pasa al top 3 del ranking general del año) y "Sale del podio" (deja el top 3).
-- Moverse dentro del podio no avisa. Como máximo un aviso del podio por persona por día:
-- si en el mismo día vuelve a cambiar, se actualiza la fila de Novedades (sin otro push).
-- Llega a Novedades siempre, y por push a quien tiene los avisos activados.
-- Se revisa cada 15 minutos con el mismo reloj de los avisos automáticos (33).
-- Al correrlo por primera vez (y cada 1 de enero) se guarda el podio actual sin avisar a nadie.
-- Se puede correr más de una vez.

-- ===== Disparadores nuevos en las reglas =====
alter table public.push_rules drop constraint if exists push_rules_trigger_check;
alter table public.push_rules add constraint push_rules_trigger_check
  check (trigger in ('alta','inactivo','fecha','podio_sube','podio_baja'));

-- ===== Quién está hoy en el podio =====
create table if not exists public.podio_estado (
  user_id uuid primary key references public.profiles on delete cascade,
  puesto int not null,
  anio int not null,
  desde timestamptz not null default now()
);
alter table public.podio_estado enable row level security;

-- ===== Avisos que se ven en Novedades =====
create table if not exists public.avisos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  grupo text not null,
  tipo text not null,
  title text not null,
  body text not null default '',
  url text not null default '/app',
  dia date not null default (now() at time zone 'America/Buenos_Aires')::date,
  created_at timestamptz not null default now(),
  unique (user_id, grupo, dia)
);
alter table public.avisos enable row level security;
drop policy if exists "cada uno ve sus avisos" on public.avisos;
create policy "cada uno ve sus avisos" on public.avisos for select to authenticated using (user_id = auth.uid());
grant select on public.avisos to authenticated;
create index if not exists avisos_user_idx on public.avisos (user_id, created_at desc);

-- ===== Compara el podio de ahora con el anterior =====
-- Devuelve a quién mandarle push (solo avisos nuevos del día, no los que se actualizaron).
create or replace function public.podio_revisar()
returns table (rule_id uuid, user_id uuid, title text, body text, url text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  hoy date := (now() at time zone 'America/Buenos_Aires')::date;
  y int := extract(year from hoy)::int;
  primera boolean;
begin
  create temp table if not exists _podio_ahora (user_id uuid, puesto int) on commit drop;
  delete from _podio_ahora;
  insert into _podio_ahora
    select r.id, r.n::int
    from public.ranking(make_date(y, 1, 1)) with ordinality
      as r(id, username, name, emoji, color, avatar_url, books, movies, shows, total, primera_edicion, insignia_visible, n)
    where r.total > 0
    order by r.n
    limit 3;

  -- Primera vez o año nuevo: guardar el podio sin avisar
  primera := not exists (select 1 from podio_estado where anio = y)
             and not exists (select 1 from private_settings where k = 'podio_' || y);
  if primera then
    delete from podio_estado;
    insert into podio_estado (user_id, puesto, anio) select a.user_id, a.puesto, y from _podio_ahora a;
    insert into private_settings (k, v) values ('podio_' || y, 'ok') on conflict (k) do nothing;
    return;
  end if;

  create temp table if not exists _podio_cambios (user_id uuid, tipo text, puesto int) on commit drop;
  delete from _podio_cambios;
  insert into _podio_cambios
    select a.user_id, 'sube', a.puesto from _podio_ahora a
    where not exists (select 1 from podio_estado e where e.user_id = a.user_id)
    union all
    select e.user_id, 'baja', null from podio_estado e
    where not exists (select 1 from _podio_ahora a where a.user_id = e.user_id)
      -- si se sacó del ranking a propósito, no se le avisa
      and exists (select 1 from profiles p where p.id = e.user_id and p.show_in_ranking);

  -- Actualizar el estado
  delete from podio_estado e where not exists (select 1 from _podio_ahora a where a.user_id = e.user_id);
  insert into podio_estado (user_id, puesto, anio) select a.user_id, a.puesto, y from _podio_ahora a
    on conflict (user_id) do update set puesto = excluded.puesto, anio = excluded.anio;

  if not exists (select 1 from _podio_cambios) then return; end if;

  create temp table if not exists _podio_avisos (rule_id uuid, user_id uuid, title text, body text, url text, nuevo boolean) on commit drop;
  delete from _podio_avisos;
  with armado as (
    select distinct on (c.user_id) r.id as rule_id, c.user_id, c.tipo,
      replace(r.title, '{nombre}', coalesce(nullif(split_part(trim(p.name), ' ', 1), ''), p.username, '')) as title,
      replace(r.body, '{nombre}', coalesce(nullif(split_part(trim(p.name), ' ', 1), ''), p.username, '')) as body,
      r.url
    from _podio_cambios c
    join profiles p on p.id = c.user_id
    join push_rules r on r.enabled and r.nota is null and r.title <> ''
      and r.trigger = case c.tipo when 'sube' then 'podio_sube' else 'podio_baja' end
    where public.audience_ok(r.audience, c.user_id)
    order by c.user_id, r.created_at
  ), guardado as (
    insert into avisos (user_id, grupo, tipo, title, body, url, dia)
    select a.user_id, 'podio', a.tipo, a.title, a.body, a.url, hoy from armado a
    on conflict (user_id, grupo, dia) do update
      set tipo = excluded.tipo, title = excluded.title, body = excluded.body, url = excluded.url, created_at = now()
    returning avisos.user_id, (avisos.xmax = 0) as nuevo
  )
  insert into _podio_avisos
    select a.rule_id, a.user_id, a.title, a.body, a.url, g.nuevo from armado a join guardado g on g.user_id = a.user_id;

  insert into push_rule_sends (rule_id, user_id)
    select x.rule_id, x.user_id from _podio_avisos x where x.nuevo
    on conflict (rule_id, user_id) do update set sent_at = now();

  return query select x.rule_id, x.user_id, x.title, x.body, x.url from _podio_avisos x where x.nuevo;
end;
$$;
revoke execute on function public.podio_revisar() from public, anon, authenticated;

-- ===== El reloj de los avisos ahora también revisa el podio =====
create or replace function public.run_push_rules()
returns int language plpgsql security definer set search_path = public, extensions as $$
#variable_conflict use_column
declare secret text; payload jsonb; n int; np int;
begin
  -- Podio: se revisa siempre (las filas de Novedades no dependen del push)
  create temp table if not exists _podio_push (rule_id uuid, user_id uuid, title text, body text, url text) on commit drop;
  delete from _podio_push;
  insert into _podio_push select * from public.podio_revisar();

  select v into secret from private_settings where k = 'cron';
  if secret is null then return 0; end if;

  create temp table if not exists _due (rule_id uuid, user_id uuid) on commit drop;
  delete from _due;
  insert into _due select * from public.push_rules_due();
  select count(*) into n from _due;
  select count(*) into np from _podio_push;
  if n + np = 0 then return 0; end if;

  insert into push_rule_sends (rule_id, user_id) select rule_id, user_id from _due
    on conflict (rule_id, user_id) do update set sent_at = now();

  select jsonb_agg(x) into payload from (
    select jsonb_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth,
                              'title', r.title, 'body', r.body, 'url', r.url) as x
      from _due d join push_rules r on r.id = d.rule_id join push_subscriptions ps on ps.user_id = d.user_id
    union all
    select jsonb_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth,
                              'title', pp.title, 'body', pp.body, 'url', pp.url)
      from _podio_push pp join push_subscriptions ps on ps.user_id = pp.user_id
  ) t;

  if payload is null then return n + np; end if;
  perform net.http_post(
    url := 'https://appteca.com.ar/api/push-auto',
    body := jsonb_build_object('items', payload),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
    timeout_milliseconds := 30000
  );
  return n + np;
end;
$$;
revoke execute on function public.run_push_rules() from public, anon, authenticated;

-- ===== Las dos reglas, con los textos que eligió Cami =====
insert into public.push_rules (id, name, enabled, trigger, delay_minutes, audience, title, body, url)
values ('00000000-0000-0000-0000-0000000000b1', 'Entra al podio', true, 'podio_sube', 0, '{}',
        '¡Al podio, {nombre}! 🏆', 'Ahora viene lo difícil: que no te saquen. Seguí cargando.', '/app?tab=rank')
on conflict (id) do nothing;
insert into public.push_rules (id, name, enabled, trigger, delay_minutes, audience, title, body, url)
values ('00000000-0000-0000-0000-0000000000b2', 'Sale del podio', true, 'podio_baja', 0, '{}',
        'Te sacaron del podio 👀', 'Saliste del top 3. Ese lugar es tuyo, recuperalo.', '/app?tab=rank')
on conflict (id) do nothing;
