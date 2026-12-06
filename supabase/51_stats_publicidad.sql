-- 51 · Números de publicidad para la planilla de precios (Google Sheets "teca — Precios de espacios publicitarios").
-- Se puede correr más de una vez.
-- Devuelve solo números agregados (personas activas, impresiones por pantalla, personas registradas): ningún dato personal.
-- Para llamarla hace falta una clave propia, guardada en private_settings con k = 'stats'. No es la clave de la base.
-- No cuenta a las cuentas de administración (igual que el panel › Impresiones por defecto).

-- La pantalla de apertura también se cuenta (cada vez que se abre la app).
alter table public.ad_impressions drop constraint if exists ad_impressions_space_check;
alter table public.ad_impressions add constraint ad_impressions_space_check
  check (space in ('apertura', 'conecta', 'sumaste', 'tecoins', 'buscador', 'detalle', 'eventos'));

create or replace function public.stats_publicidad(p_clave text, p_days int default 28)
returns json
language plpgsql stable security definer set search_path = public as $$
declare
  d int := greatest(least(coalesce(p_days, 28), 90), 1);
  activos bigint;
  total bigint;
  esp json;
begin
  if p_clave is null or p_clave <> coalesce((select v from private_settings where k = 'stats'), '') then
    raise exception 'clave incorrecta';
  end if;

  select count(distinct i.user_id), count(*) into activos, total
  from ad_impressions i join profiles p on p.id = i.user_id
  where not coalesce(p.is_admin, false) and i.created_at >= now() - make_interval(days => d);

  select coalesce(json_object_agg(space, json_build_object(
           'impresiones', imp,
           'personas', ppl,
           'por_persona_mes', case when activos > 0 then round(imp::numeric / activos * 30 / d, 1) else 0 end
         )), '{}'::json)
    into esp
  from (
    select i.space, count(*) as imp, count(distinct i.user_id) as ppl
    from ad_impressions i join profiles p on p.id = i.user_id
    where not coalesce(p.is_admin, false) and i.created_at >= now() - make_interval(days => d)
    group by i.space
  ) t;

  return json_build_object(
    'dias', d,
    'fecha', to_char(now() at time zone 'America/Argentina/Buenos_Aires', 'DD/MM/YYYY'),
    'registradas', (select count(*) from profiles),
    'activos', activos,
    'impresiones_total', total,
    'espacios', esp
  );
end $$;

revoke all on function public.stats_publicidad(text, int) from public;
grant execute on function public.stats_publicidad(text, int) to anon, authenticated;

-- La clave: se crea sola la primera vez (si ya existe, no se toca).
insert into public.private_settings (k, v)
values ('stats', replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
on conflict (k) do nothing;

-- Para ver la clave y pegarla en la planilla (menú teca › Configurar clave del panel):
--   select v from public.private_settings where k = 'stats';
-- Para cambiarla (si alguna vez se filtra):
--   update public.private_settings set v = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '') where k = 'stats';
