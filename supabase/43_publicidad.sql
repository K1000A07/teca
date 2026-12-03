-- 43 · Publicidad: avisos de marcas programables desde el panel (Publicidad › Avisos) y sus estadísticas
-- Corré este archivo entero en el SQL Editor de Supabase. Se puede correr más de una vez.
-- Formatos (ver el documento "teca — Espacios publicitarios"):
--   apertura (01), banner_chico (02 hoja de carga · 03 Tecoins), banner_grande (04 buscador): se ven en la app
--   promo (05), evento (06), beneficio (07), conseguilo (08): se cargan y programan, se verán cuando el espacio esté listo

create sequence if not exists public.ad_code_seq;

create table if not exists public.ads (
  id uuid primary key default gen_random_uuid(),
  code text unique,
  format text not null check (format in ('apertura','banner_chico','banner_grande','promo','evento','beneficio','conseguilo')),
  brand text not null default '',
  campaign text not null default '',
  image_url text,
  link text,
  placements text[] not null default '{}',
  starts_at timestamptz,
  ends_at timestamptz,
  weight int not null default 1 check (weight between 1 and 3),
  cap_per_day int check (cap_per_day is null or cap_per_day > 0),
  paused boolean not null default false,
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- ID legible: AP-0001, BN-0002, BG-0003, PR-, EV-, BE-, CO-
create or replace function public.ads_set_code()
returns trigger language plpgsql as $$
begin
  if new.code is null then
    new.code := (case new.format when 'apertura' then 'AP' when 'banner_chico' then 'BN' when 'banner_grande' then 'BG'
                 when 'promo' then 'PR' when 'evento' then 'EV' when 'beneficio' then 'BE' else 'CO' end)
                || '-' || lpad(nextval('public.ad_code_seq')::text, 4, '0');
  end if;
  return new;
end;
$$;
drop trigger if exists ads_code on public.ads;
create trigger ads_code before insert on public.ads for each row execute function public.ads_set_code();

alter table public.ads enable row level security;
drop policy if exists "equipo maneja avisos" on public.ads;
create policy "equipo maneja avisos" on public.ads for all to authenticated
  using (public.has_perm('impresiones')) with check (public.has_perm('impresiones'));
grant select, insert, update, delete on public.ads to authenticated;

-- Lo que pasa con cada aviso: vista (estuvo al menos 1 segundo en pantalla) o toque
create table if not exists public.ad_events (
  id bigint generated always as identity primary key,
  ad_id uuid not null references public.ads on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  kind text not null check (kind in ('view','click')),
  place text,
  ms int,
  created_at timestamptz not null default now()
);
create index if not exists ad_events_ad_time on public.ad_events (ad_id, created_at);
create index if not exists ad_events_user_day on public.ad_events (user_id, ad_id, created_at);
alter table public.ad_events enable row level security;

-- La app pide los avisos que tocan en un espacio, para quien está mirando
create or replace function public.ads_for(p_place text)
returns table (id uuid, code text, format text, image_url text, link text, weight int, data jsonb)
language sql stable security definer set search_path = public as $$
  select a.id, a.code, a.format, a.image_url, a.link, a.weight, a.data
  from ads a
  where auth.uid() is not null
    and not a.paused
    and a.format in ('apertura','banner_chico','banner_grande')
    and a.image_url is not null
    and p_place = any(a.placements)
    and (a.starts_at is null or a.starts_at <= now())
    and (a.ends_at is null or a.ends_at > now())
    and (a.cap_per_day is null or (
      select count(*) from ad_events e
      where e.ad_id = a.id and e.user_id = auth.uid() and e.kind = 'view'
        and e.created_at >= (date_trunc('day', now() at time zone 'America/Argentina/Buenos_Aires') at time zone 'America/Argentina/Buenos_Aires')
    ) < a.cap_per_day);
$$;
grant execute on function public.ads_for(text) to authenticated;

create or replace function public.ad_log(p_ad uuid, p_kind text, p_place text, p_ms int default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare new_id bigint;
begin
  if auth.uid() is null or p_kind not in ('view','click') then return null; end if;
  insert into ad_events (ad_id, user_id, kind, place, ms) values (p_ad, auth.uid(), p_kind, left(p_place, 20), p_ms)
  returning id into new_id;
  return new_id;
end;
$$;
grant execute on function public.ad_log(uuid, text, text, int) to authenticated;

-- Cuánto tiempo estuvo en pantalla (se actualiza al salir)
create or replace function public.ad_dwell(p_id bigint, p_ms int)
returns void language sql security definer set search_path = public as $$
  update ad_events set ms = greatest(coalesce(ms, 0), least(p_ms, 600000))
  where id = p_id and user_id = auth.uid() and kind = 'view';
$$;
grant execute on function public.ad_dwell(bigint, int) to authenticated;

-- Panel: totales por aviso
create or replace function public.admin_ads_summary()
returns table (ad_id uuid, views bigint, people bigint, clicks bigint)
language sql stable security definer set search_path = public as $$
  select e.ad_id, count(*) filter (where e.kind = 'view'), count(distinct e.user_id) filter (where e.kind = 'view'),
         count(*) filter (where e.kind = 'click')
  from ad_events e where public.has_perm('impresiones') group by e.ad_id;
$$;
grant execute on function public.admin_ads_summary() to authenticated;

-- Panel: estadísticas de un aviso entre dos fechas (siempre en totales, nunca por persona)
create or replace function public.admin_ad_stats(p_ad uuid, p_from timestamptz, p_to timestamptz)
returns jsonb language sql stable security definer set search_path = public as $$
  with ev as (
    select e.* from ad_events e
    where public.has_perm('impresiones') and e.ad_id = p_ad and e.created_at >= p_from and e.created_at < p_to
  ),
  viewers as (select distinct user_id from ev where kind = 'view')
  select jsonb_build_object(
    'views', (select count(*) from ev where kind = 'view'),
    'people', (select count(*) from viewers),
    'clicks', (select count(*) from ev where kind = 'click'),
    'avg_ms', (select coalesce(round(avg(ms)), 0) from ev where kind = 'view' and ms is not null),
    'by_day', coalesce((select jsonb_agg(jsonb_build_object('d', d, 'views', v, 'clicks', c) order by d) from (
        select to_char(created_at at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD') d,
          count(*) filter (where kind = 'view') v, count(*) filter (where kind = 'click') c
        from ev group by 1) t), '[]'),
    'by_place', coalesce((select jsonb_agg(jsonb_build_object('place', place, 'views', v, 'clicks', c)) from (
        select place, count(*) filter (where kind = 'view') v, count(*) filter (where kind = 'click') c from ev group by place) t), '[]'),
    'by_age', coalesce((select jsonb_object_agg(k, n) from (
        select coalesce(pp.age_range, 'sin dato') k, count(*) n from viewers v left join profile_private pp on pp.user_id = v.user_id group by 1) t), '{}'),
    'by_zone', coalesce((select jsonb_object_agg(k, n) from (
        select coalesce(nullif(pp.province, ''), 'sin dato') k, count(*) n from viewers v left join profile_private pp on pp.user_id = v.user_id group by 1) t), '{}'),
    'by_device', coalesce((select jsonb_object_agg(k, n) from (
        select coalesce(p.device, 'sin dato') k, count(*) n from viewers v left join profiles p on p.id = v.user_id group by 1) t), '{}')
  );
$$;
grant execute on function public.admin_ad_stats(uuid, timestamptz, timestamptz) to authenticated;

-- Imágenes de los avisos (las sube el equipo desde el panel; se ven públicas en la app)
insert into storage.buckets (id, name, public) values ('ads', 'ads', true) on conflict (id) do update set public = true;
drop policy if exists "ver avisos" on storage.objects;
create policy "ver avisos" on storage.objects for select using (bucket_id = 'ads');
drop policy if exists "equipo sube avisos" on storage.objects;
create policy "equipo sube avisos" on storage.objects for insert to authenticated with check (bucket_id = 'ads' and public.has_perm('impresiones'));
drop policy if exists "equipo cambia avisos" on storage.objects;
create policy "equipo cambia avisos" on storage.objects for update to authenticated using (bucket_id = 'ads' and public.has_perm('impresiones'));
drop policy if exists "equipo borra avisos" on storage.objects;
create policy "equipo borra avisos" on storage.objects for delete to authenticated using (bucket_id = 'ads' and public.has_perm('impresiones'));
