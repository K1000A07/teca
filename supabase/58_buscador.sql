-- 58 · Buscador de teca: catálogo comunitario, reseñas ordenadas por afinidad y tope anti-abuso IA
-- Respeta estrictamente is_friend() e is_public() (bloqueos, suspendidas y perfiles privados nunca aparecen).
-- Pegar en Supabase › SQL Editor › New query › Run. Se puede correr más de una vez.

-- ---------- 1) Afinidad puntual entre el usuario actual y otro perfil ----------
create or replace function public.afinidad_par(p_me uuid, p_other uuid)
returns table (en_comun int, afinidad int)
language sql stable security definer set search_path = public as $$
  with mine as (
    select kind, lower(trim(title)) as t, max(stars) as s
    from items where user_id = p_me group by kind, lower(trim(title))
  ),
  theirs as (
    select kind, lower(trim(title)) as t, max(stars) as s
    from items where user_id = p_other group by kind, lower(trim(title))
  ),
  shared as (
    select m.s as s1, th.s as s2
    from mine m join theirs th on th.kind = m.kind and th.t = m.t
  ),
  rated as (
    select s1, s2 from shared where coalesce(s1, 0) > 0 and coalesce(s2, 0) > 0
  )
  select
    (select count(*)::int from shared) as en_comun,
    case
      when (select count(*) from rated) >= 3 then
        greatest(15, least(99, round(
          100.0
          * (select avg(1.0 - abs(s1 - s2) / 4.0) from rated)
          * ((select count(*)::numeric from rated) / ((select count(*)::numeric from rated) + 2.0))
        )::int))
      else null
    end as afinidad;
$$;
revoke all on function public.afinidad_par(uuid, uuid) from public, anon, authenticated;

-- ---------- 2) Catálogo visible en teca (amigos + perfiles públicos) para explorar y filtrar ----------
drop function if exists public.buscar_catalogo_teca(text, text, numeric, boolean, text, int);
create function public.buscar_catalogo_teca(
  p_kind text default null,
  p_genre text default null,
  p_min_stars numeric default null,
  p_only_friends boolean default false,
  p_sort text default 'popular',
  p_limit int default 40
)
returns table (
  kind text,
  title text,
  creator text,
  year int,
  cover_url text,
  pages int,
  seasons int,
  genre text,
  estreno_ar date,
  avg_stars numeric,
  teca_count int,
  friends_count int,
  last_added_at timestamptz,
  friend_sample jsonb
)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as uid),
  vis as (
    select
      i.kind,
      lower(trim(i.title)) as tkey,
      i.title,
      i.creator,
      i.year,
      i.cover_url,
      i.pages,
      i.seasons,
      i.genre,
      i.estreno_ar,
      i.stars,
      i.user_id,
      i.created_at,
      public.is_friend(me.uid, i.user_id) as es_amigo,
      p.name as p_name,
      p.username as p_username,
      p.color as p_color,
      p.emoji as p_emoji,
      p.avatar_url as p_avatar_url
    from items i
    cross join me
    join profiles p on p.id = i.user_id
    where i.user_id <> me.uid
      and not coalesce(p.suspendida, false)
      and (public.is_friend(me.uid, i.user_id) or public.is_public(i.user_id))
      and (p_kind is null or p_kind = 'all' or i.kind = p_kind)
      and (p_genre is null or p_genre = '' or (',' || coalesce(i.genre, '') || ',') like '%,' || p_genre || ',%')
  ),
  agg as (
    select
      v.kind,
      (array_agg(v.title order by (v.cover_url is not null) desc, v.created_at desc))[1] as title,
      coalesce((array_agg(nullif(trim(v.creator), '') order by (nullif(trim(v.creator), '') is not null) desc, v.created_at desc))[1], '') as creator,
      max(v.year) as year,
      (array_agg(v.cover_url order by (v.cover_url is not null) desc, v.created_at desc))[1] as cover_url,
      max(v.pages) as pages,
      max(v.seasons) as seasons,
      (array_agg(v.genre order by (nullif(trim(v.genre), '') is not null) desc, v.created_at desc))[1] as genre,
      max(v.estreno_ar) as estreno_ar,
      round(avg(v.stars) filter (where coalesce(v.stars, 0) > 0), 1) as avg_stars,
      count(distinct v.user_id)::int as teca_count,
      count(distinct v.user_id) filter (where v.es_amigo)::int as friends_count,
      max(v.created_at) as last_added_at,
      (array_agg(
        jsonb_build_object(
          'name', v.p_name,
          'username', v.p_username,
          'color', v.p_color,
          'emoji', v.p_emoji,
          'avatar_url', v.p_avatar_url,
          'stars', v.stars
        ) order by v.created_at desc
      ) filter (where v.es_amigo))[1] as friend_sample
    from vis v
    group by v.kind, v.tkey
  )
  select
    a.kind, a.title, a.creator, a.year, a.cover_url, a.pages, a.seasons, a.genre, a.estreno_ar,
    a.avg_stars, a.teca_count, a.friends_count, a.last_added_at, a.friend_sample
  from agg a
  where (not coalesce(p_only_friends, false) or a.friends_count > 0)
    and (p_min_stars is null or coalesce(a.avg_stars, 0) >= p_min_stars)
  order by
    case when p_sort = 'rating' then ((coalesce(a.avg_stars, 0) * a.teca_count) + (3.8 * 2)) / (a.teca_count + 2) else 0 end desc,
    case when p_sort = 'recent_teca' then extract(epoch from a.last_added_at) else 0 end desc,
    case when p_sort = 'newest_release' then coalesce(a.year, 0) else 0 end desc,
    a.teca_count desc,
    coalesce(a.avg_stars, 0) desc,
    a.last_added_at desc
  limit greatest(1, least(coalesce(p_limit, 40), 80));
$$;
grant execute on function public.buscar_catalogo_teca(text, text, numeric, boolean, text, int) to authenticated;

-- ---------- 3) Reseñas de un título: tus amigos primero, luego comunidad pública por afinidad ----------
drop function if exists public.resenas_titulo(text, text);
create function public.resenas_titulo(p_kind text, p_title text)
returns table (
  item_id uuid,
  user_id uuid,
  username text,
  name text,
  emoji text,
  color text,
  avatar_url text,
  marco text,
  primera_edicion boolean,
  insignia_visible boolean,
  teca_public boolean,
  stars numeric,
  review text,
  seen_where text,
  platform text,
  format text,
  created_at timestamptz,
  es_mio boolean,
  es_amigo boolean,
  en_comun int,
  afinidad int
)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as uid),
  base as (
    select
      i.id as item_id,
      i.user_id,
      p.username, p.name, p.emoji, p.color, p.avatar_url, p.marco,
      p.primera_edicion, p.insignia_visible, coalesce(p.teca_public, false) as teca_public,
      i.stars, i.review, i.seen_where, i.platform, i.format, i.created_at,
      (i.user_id = me.uid) as es_mio,
      public.is_friend(me.uid, i.user_id) as es_amigo
    from items i
    cross join me
    join profiles p on p.id = i.user_id
    where i.kind = p_kind
      and lower(trim(i.title)) = lower(trim(p_title))
      and not coalesce(p.suspendida, false)
      and (i.user_id = me.uid or public.is_friend(me.uid, i.user_id) or public.is_public(i.user_id))
  )
  select
    b.item_id, b.user_id, b.username, b.name, b.emoji, b.color, b.avatar_url, b.marco,
    b.primera_edicion, b.insignia_visible, b.teca_public,
    b.stars, b.review, b.seen_where, b.platform, b.format, b.created_at,
    b.es_mio, b.es_amigo,
    case when b.es_mio then 0 else af.en_comun end as en_comun,
    case when b.es_mio then null else af.afinidad end as afinidad
  from base b
  cross join me
  left join lateral public.afinidad_par(me.uid, b.user_id) af on not b.es_mio
  order by
    b.es_mio desc,
    b.es_amigo desc,
    af.afinidad desc nulls last,
    af.en_comun desc nulls last,
    (coalesce(trim(b.review), '') <> '') desc,
    b.created_at desc
  limit 40;
$$;
grant execute on function public.resenas_titulo(text, text) to authenticated;

-- ---------- 4) Búsqueda de personas con afinidad (solo perfiles no bloqueados/no suspendidos) ----------
drop function if exists public.buscar_personas_afinidad(text, int);
create function public.buscar_personas_afinidad(p_q text default '', p_limit int default 20)
returns table (
  id uuid,
  username text,
  name text,
  emoji text,
  color text,
  avatar_url text,
  marco text,
  primera_edicion boolean,
  insignia_visible boolean,
  teca_public boolean,
  es_amigo boolean,
  en_comun int,
  afinidad int
)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as uid),
  term as (select lower(regexp_replace(trim(coalesce(p_q, '')), '^@', '')) as t),
  cand as (
    select
      p.id, p.username, p.name, p.emoji, p.color, p.avatar_url, p.marco,
      p.primera_edicion, p.insignia_visible, coalesce(p.teca_public, false) as teca_public,
      public.is_friend(me.uid, p.id) as es_amigo
    from profiles p
    cross join me
    cross join term
    where p.id <> me.uid
      and not coalesce(p.suspendida, false)
      and not public.is_blocked(me.uid, p.id)
      and (
        (term.t <> '' and (lower(p.username) like '%' || term.t || '%' or lower(p.name) like '%' || term.t || '%'))
        or (term.t = '' and (public.is_friend(me.uid, p.id) or coalesce(p.teca_public, false)))
      )
    limit 60
  )
  select
    c.id, c.username, c.name, c.emoji, c.color, c.avatar_url, c.marco,
    c.primera_edicion, c.insignia_visible, c.teca_public, c.es_amigo,
    case when c.es_amigo or c.teca_public then af.en_comun else 0 end as en_comun,
    case when c.es_amigo or c.teca_public then af.afinidad else null end as afinidad
  from cand c
  cross join me
  left join lateral public.afinidad_par(me.uid, c.id) af on (c.es_amigo or c.teca_public)
  order by c.es_amigo desc, af.afinidad desc nulls last, af.en_comun desc nulls last, c.name
  limit greatest(1, least(coalesce(p_limit, 20), 40));
$$;
grant execute on function public.buscar_personas_afinidad(text, int) to authenticated;

-- ---------- 5) Control anti-abuso invisible para Preguntale a teca (máx 30 consultas/hora por cuenta) ----------
create table if not exists public.ia_busquedas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists ia_busquedas_user_idx on public.ia_busquedas (user_id, created_at desc);
alter table public.ia_busquedas enable row level security;

create or replace function public.registrar_busqueda_ia()
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then return false; end if;
  select count(*)::int into n from ia_busquedas
    where user_id = auth.uid() and created_at > now() - interval '1 hour';
  if n >= 30 then return false; end if;
  insert into ia_busquedas (user_id) values (auth.uid());
  delete from ia_busquedas where created_at < now() - interval '7 days';
  return true;
end;
$$;
grant execute on function public.registrar_busqueda_ia() to authenticated;

notify pgrst, 'reload schema';
