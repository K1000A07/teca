-- 44 · Arreglo de Publicidad + el desafío medido como un aviso pautado + reporte por mail al terminar
-- Corré este archivo entero en el SQL Editor de Supabase. Se puede correr más de una vez.

-- ===== Arreglo: al guardar un aviso daba "permission denied for sequence ad_code_seq" =====
grant usage, select on sequence public.ad_code_seq to authenticated;
create or replace function public.ads_set_code()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.code is null then
    new.code := (case new.format when 'apertura' then 'AP' when 'banner_chico' then 'BN' when 'banner_grande' then 'BG'
                 when 'promo' then 'PR' when 'evento' then 'EV' when 'beneficio' then 'BE' when 'desafio' then 'DS' else 'CO' end)
                || '-' || lpad(nextval('public.ad_code_seq')::text, 4, '0');
  end if;
  return new;
end;
$$;

-- ===== El desafío como aviso propio (formato 'desafio'): se ve en Publicidad › Avisos y Estadísticas =====
alter table public.ads drop constraint if exists ads_format_check;
alter table public.ads add constraint ads_format_check
  check (format in ('apertura','banner_chico','banner_grande','promo','evento','beneficio','conseguilo','desafio'));
alter table public.desafios add column if not exists reporte_enviado timestamptz;

-- Cada desafío tiene su aviso (se crea y se actualiza solo)
create or replace function public.desafio_ad_sync()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from ads where format = 'desafio' and data->>'desafio_id' = new.id) then
    update ads set campaign = new.titulo, starts_at = new.abre, ends_at = new.termina
    where format = 'desafio' and data->>'desafio_id' = new.id;
  else
    insert into ads (format, brand, campaign, placements, starts_at, ends_at, data)
    values ('desafio', 'teca', new.titulo, '{desafio_ventana,desafio_tarjeta,desafio_pantalla}', new.abre, new.termina,
            jsonb_build_object('desafio_id', new.id));
  end if;
  return new;
end;
$$;
drop trigger if exists desafios_ad on public.desafios;
create trigger desafios_ad after insert or update of titulo, abre, termina on public.desafios
  for each row execute function public.desafio_ad_sync();
-- Para los desafíos que ya existen
update public.desafios set titulo = titulo;

-- La app pregunta qué aviso medir para un desafío
create or replace function public.desafio_ad_id(p_desafio text)
returns uuid language sql stable security definer set search_path = public as $$
  select id from ads where format = 'desafio' and data->>'desafio_id' = p_desafio limit 1;
$$;
grant execute on function public.desafio_ad_id(text) to authenticated;

-- ===== Los números del desafío (para el panel y el reporte) =====
create or replace function public.desafio_stats_core(p_desafio text)
returns jsonb language sql stable security definer set search_path = public as $$
  with d as (select * from desafios where id = p_desafio),
  ad as (select a.id from ads a where a.format = 'desafio' and a.data->>'desafio_id' = p_desafio limit 1),
  ev as (select e.* from ad_events e where e.ad_id = (select id from ad)),
  pa as (select q.* from desafio_participantes q where q.desafio_id = p_desafio),
  per as (select d.empieza ini, d.termina fin, d.termina - d.empieza dur from d),
  -- Actividad = cargar al menos un título (sin contar importados)
  act_now as (select distinct i.user_id from items i, per where not i.imported and i.created_at >= per.ini and i.created_at < per.fin),
  act_prev as (select distinct i.user_id from items i, per where not i.imported and i.created_at >= per.ini - per.dur and i.created_at < per.ini),
  dias as (select generate_series((select (empieza at time zone 'America/Argentina/Buenos_Aires')::date from d),
                                  (select (termina at time zone 'America/Argentina/Buenos_Aires')::date - 1 from d), interval '1 day')::date dia)
  select jsonb_build_object(
    'id', (select id from d), 'titulo', (select titulo from d), 'abre', (select abre from d),
    'empieza', (select empieza from d), 'termina', (select termina from d), 'quien_lo_ve', (select quien_lo_ve from d),
    -- Embudo
    'vio_ventana', (select count(distinct user_id) from ev where kind = 'view' and place = 'desafio_ventana'),
    'vio_tarjeta', (select count(distinct user_id) from ev where kind = 'view' and place = 'desafio_tarjeta'),
    'vio_algo', (select count(distinct user_id) from ev where kind = 'view'),
    'vistas', (select count(*) from ev where kind = 'view'),
    'toco_tarjeta', (select count(distinct user_id) from ev where kind = 'click' and place = 'desafio_tarjeta'),
    'toco_participar', (select count(distinct user_id) from ev where kind = 'click' and place in ('desafio_ventana', 'desafio_pantalla')),
    'anotados', (select count(*) from pa),
    'completaron', (select count(*) from pa where completado_at is not null),
    'anotados_por_dia', coalesce((select jsonb_agg(jsonb_build_object('d', x.dia, 'n', x.n) order by x.dia) from (
        select (anotado_at at time zone 'America/Argentina/Buenos_Aires')::date dia, count(*) n from pa group by 1) x), '[]'),
    -- Retención
    'entraron_por_dia', coalesce((select jsonb_agg(jsonb_build_object('d', dias.dia, 'n', (select count(*) from pa where dias.dia = any(pa.dias))) order by dias.dia) from dias), '[]'),
    'dias_dist', jsonb_build_object(
      '0', (select count(*) from pa where coalesce(array_length(dias, 1), 0) = 0),
      '1', (select count(*) from pa where array_length(dias, 1) = 1),
      '2', (select count(*) from pa where array_length(dias, 1) = 2),
      '3', (select count(*) from pa where array_length(dias, 1) = 3),
      '4', (select count(*) from pa where array_length(dias, 1) >= 4)),
    'activos_periodo', (select count(*) from act_now),
    'activos_antes', (select count(*) from act_prev),
    'participantes_activos', (select count(*) from pa where pa.user_id in (select user_id from act_now)),
    'recuperados', (select count(*) from pa where pa.user_id in (select user_id from act_now) and pa.user_id not in (select user_id from act_prev)),
    -- Atracción
    'invitaron', (select count(*) from pa where invitado is not null),
    'cuentas_nuevas', (select count(*) from auth.users u, per where u.created_at >= per.ini and u.created_at < per.fin),
    'cuentas_nuevas_antes', (select count(*) from auth.users u, per where u.created_at >= per.ini - per.dur and u.created_at < per.ini),
    'nuevas_por_participantes', (select count(*) from referrals r join auth.users u on u.id = r.new_user, per
                                 where r.inviter in (select user_id from pa) and u.created_at >= per.ini and u.created_at < per.fin),
    -- Títulos y tecoins
    'titulos_participantes', (select count(*) from items i, per where not i.imported and i.user_id in (select user_id from pa) and i.created_at >= per.ini and i.created_at < per.fin),
    'titulos_total', (select count(*) from items i, per where not i.imported and i.created_at >= per.ini and i.created_at < per.fin),
    'titulos_antes', (select count(*) from items i, per where not i.imported and i.created_at >= per.ini - per.dur and i.created_at < per.ini),
    'tecoins', (select coalesce(sum(coins_dados), 0) from pa)
  );
$$;
revoke execute on function public.desafio_stats_core(text) from public, anon, authenticated;

create or replace function public.admin_desafio_stats(p_desafio text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when public.has_perm('impresiones') then public.desafio_stats_core(p_desafio) end;
$$;
grant execute on function public.admin_desafio_stats(text) to authenticated;

-- ===== Reporte por mail al terminar el desafío =====
-- A quién le llega. Para cambiarlo, corré aparte:
--   insert into public.private_settings (k, v) values ('reporte_mail', 'tu@mail.com') on conflict (k) do update set v = excluded.v;
insert into public.private_settings (k, v) values ('reporte_mail', 'contactoappteca@gmail.com') on conflict (k) do nothing;

-- Usa la misma clave del reloj que los avisos automáticos (private_settings 'cron' y CRON_SECRET en Vercel)
create or replace function public.run_desafio_reportes()
returns int language plpgsql security definer set search_path = public, extensions as $$
declare secret text; para text; r record; n int := 0;
begin
  select v into secret from private_settings where k = 'cron';
  select v into para from private_settings where k = 'reporte_mail';
  if secret is null then return 0; end if;
  for r in select id from desafios where termina <= now() and termina > now() - interval '7 days' and reporte_enviado is null loop
    perform net.http_post(
      url := 'https://appteca.com.ar/api/desafio-reporte',
      body := jsonb_build_object('to', coalesce(para, 'contactoappteca@gmail.com'), 'stats', public.desafio_stats_core(r.id)),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
      timeout_milliseconds := 30000);
    update desafios set reporte_enviado = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.run_desafio_reportes() from public, anon, authenticated;

-- Todos los días a las 10:07 (hora de Buenos Aires) se fija si terminó algún desafío
select cron.unschedule('teca-desafio-reportes') where exists (select 1 from cron.job where jobname = 'teca-desafio-reportes');
select cron.schedule('teca-desafio-reportes', '7 13 * * *', 'select public.run_desafio_reportes()');
