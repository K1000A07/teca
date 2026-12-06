-- 47 · Películas que todavía no se estrenaron en cines de Argentina
-- Una peli con estreno en cines AR en el futuro se puede cargar (aparece en la teca con alerta),
-- pero NO suma al ranking ni al podio hasta esa fecha. Ese día empieza a sumar sola.
-- La fecha la busca la base en TMDB (estreno en cines, país AR), igual que "en cartelera" (46).
-- Solo pelis cargadas a mano. Las importadas no se consultan (son cientos y ya fueron vistas).
-- Si no hay fecha de estreno en Argentina, la peli carga normal, sin alerta.
-- Al final: marca las pelis ya cargadas con estreno futuro y le deja un aviso en Novedades a cada persona.
-- Pegar en Supabase › SQL Editor › New query › Run. Se puede correr más de una vez.

-- ---------- 0) Lo que necesita ----------
-- Clave de TMDB: si ya la cargaste en el 46, no se pisa. Si todavía dice PEGAR_CLAVE_TMDB, reemplazala
-- por la clave de TMDB_KEY (Vercel › Settings › Environment Variables) y volvé a correr el archivo.
create extension if not exists http with schema extensions;
insert into public.private_settings (k, v) values ('tmdb', 'PEGAR_CLAVE_TMDB')
  on conflict (k) do nothing;

-- ---------- 1) Columna ----------
-- Fecha de estreno en cines en Argentina. La pone la base. Si es posterior a hoy, la peli está "pendiente".
alter table public.items add column if not exists estreno_ar date;

-- ---------- 2) Buscar la fecha en TMDB ----------
-- Devuelve la primera fecha de estreno en cines (tipo 3) de Argentina, o null si no hay o si falla la consulta.
create or replace function public.estreno_ar_fecha(p_titulo text, p_ano int)
returns date language plpgsql security definer set search_path = public, extensions as $$
declare
  clave text; res extensions.http_response; id_peli bigint;
  m jsonb; r jsonb; d jsonb; f date; primera date;
  t text := lower(trim(p_titulo));
begin
  select v into clave from private_settings where k = 'tmdb';
  if clave is null or clave = 'PEGAR_CLAVE_TMDB' then return null; end if;

  res := extensions.http_get('https://api.themoviedb.org/3/search/movie?language=es-AR&query=' || extensions.urlencode(p_titulo) || '&api_key=' || clave);
  for m in select value from jsonb_array_elements(coalesce(res.content::jsonb -> 'results', '[]'::jsonb)) loop
    if (lower(trim(m->>'title')) = t or lower(trim(m->>'original_title')) = t)
       and (p_ano is null or coalesce(left(m->>'release_date', 4), '') = '' or abs(left(m->>'release_date', 4)::int - p_ano) <= 1) then
      id_peli := (m->>'id')::bigint; exit;
    end if;
  end loop;
  if id_peli is null then return null; end if;

  res := extensions.http_get('https://api.themoviedb.org/3/movie/' || id_peli || '/release_dates?api_key=' || clave);
  for r in select value from jsonb_array_elements(coalesce(res.content::jsonb -> 'results', '[]'::jsonb)) loop
    if r->>'iso_3166_1' = 'AR' then
      for d in select value from jsonb_array_elements(coalesce(r -> 'release_dates', '[]'::jsonb)) loop
        if (d->>'type') = '3' and coalesce(d->>'release_date', '') <> '' then
          f := left(d->>'release_date', 10)::date;
          if primera is null or f < primera then primera := f; end if;
        end if;
      end loop;
    end if;
  end loop;
  return primera;
exception when others then
  return null;
end $$;
revoke execute on function public.estreno_ar_fecha(text, int) from public, anon, authenticated;

-- ---------- 3) Se calcula en cada carga (la app no puede pisarlo) ----------
create or replace function public.items_estreno_ar_fn()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  -- Corriendo la migración de abajo: respetar lo que ya calculó
  if current_setting('teca.migrando', true) = '1' then return new; end if;
  if new.kind <> 'movie' or coalesce(new.imported, false) then new.estreno_ar := null; return new; end if;
  -- Editar sin cambiar el título, el año ni el tipo: se conserva la fecha que ya tenía
  if tg_op = 'UPDATE' and old.kind = new.kind and old.year is not distinct from new.year
     and lower(trim(old.title)) = lower(trim(new.title)) then
    new.estreno_ar := old.estreno_ar; return new;
  end if;
  new.estreno_ar := public.estreno_ar_fecha(new.title, new.year);
  return new;
end $$;
drop trigger if exists items_estreno_ar on public.items;
create trigger items_estreno_ar before insert or update on public.items
  for each row execute function public.items_estreno_ar_fn();

-- ---------- 4) Ranking (y podio): no cuentan las pelis con estreno futuro en Argentina ----------
-- Mismo ranking de siempre (41) con una condición más. El podio usa esta función, así que también las excluye.
-- Cuando llega la fecha, la peli suma sola: no hay nada que correr.
drop function if exists public.ranking(date);
create function public.ranking(since date default null)
returns table (id uuid, username text, name text, emoji text, color text, avatar_url text,
               books bigint, movies bigint, shows bigint, total bigint,
               primera_edicion boolean, insignia_visible boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.name, p.emoji, p.color, p.avatar_url,
    count(*) filter (where i.kind = 'book'),
    count(*) filter (where i.kind = 'movie'),
    count(*) filter (where i.kind = 'show'),
    count(i.id),
    p.primera_edicion, p.insignia_visible
  from profiles p
  left join items i on i.user_id = p.id and not i.sin_fecha and (since is null or i.finished_at >= since)
    and (i.estreno_ar is null or i.estreno_ar <= (now() at time zone 'America/Buenos_Aires')::date)
  where p.show_in_ranking or p.id = auth.uid()
  group by p.id
  order by count(i.id) desc, p.created_at
  limit 1000;
$$;
grant execute on function public.ranking(date) to authenticated;

-- ---------- 5) Lo que ya está cargado ----------
-- Busca la fecha de las pelis de este año en adelante (o sin año) cargadas a mano y sin fecha todavía.
-- A quien tiene alguna con estreno futuro le deja UN aviso en Novedades. Si se vuelve a correr, no repite el aviso.
-- Puede tardar un poco: son dos consultas a TMDB por peli.
do $$
declare hoy date := (now() at time zone 'America/Buenos_Aires')::date;
begin
  perform set_config('teca.migrando', '1', true);
  with act as (
    update public.items
    set estreno_ar = public.estreno_ar_fecha(title, year)
    where kind = 'movie' and not coalesce(imported, false) and estreno_ar is null
      and (year is null or year >= extract(year from now())::int)
    returning user_id, title, estreno_ar
  )
  insert into public.avisos (user_id, grupo, tipo, title, body, url)
  select a.user_id, 'estreno', 'pendiente',
    case when count(*) = 1 then 'Todavía no llegó a los cines' else 'Todavía no llegaron a los cines' end,
    case when count(*) = 1
      then 'Sacamos «' || min(a.title) || '» del ranking hasta que se estrene en Argentina, el ' || to_char(min(a.estreno_ar), 'DD/MM') || '. Ese día suma sola.'
      else 'Sacamos ' || count(*) || ' películas del ranking hasta que se estrenen en Argentina. Ese día suman solas.' end,
    '/app'
  from act a
  where a.estreno_ar > hoy
  group by a.user_id
  on conflict (user_id, grupo, dia) do nothing;
end $$;

-- Resultado: quiénes y qué películas quedaron pendientes
select p.username, i.title, i.year, i.estreno_ar
from public.items i join public.profiles p on p.id = i.user_id
where i.kind = 'movie' and i.estreno_ar > (now() at time zone 'America/Buenos_Aires')::date
order by i.estreno_ar, p.username;
