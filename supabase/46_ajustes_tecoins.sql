-- 46: ajustes de tecoins y administración
--  1) La fundadora puede borrar cuentas desde el panel (admin_borrar_cuenta).
--  2) 200 tecoins de bienvenida para toda cuenta nueva, venga de donde venga (reclamar_bienvenida).
--     Si entró con un link de regalo, ese regalo ya es sus 200 y no se duplican.
--  3) Los tecoins de cada título los calcula la base, no la app. Las pelis "en cartelera" se
--     verifican contra TMDB desde la base. Un título ya cargado una vez (aunque se borre) no vuelve a dar tecoins.
-- Pegar en Supabase › SQL Editor › New query › Run. Se puede correr más de una vez.

-- ---------- 1) Borrar cuentas (solo la fundadora) ----------
create or replace function public.admin_borrar_cuenta(p_user uuid)
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.is_founder() then raise exception 'Solo la fundadora puede borrar cuentas'; end if;
  if p_user = auth.uid() then raise exception 'Esa es tu cuenta: no se puede borrar desde acá'; end if;
  if exists (select 1 from profiles where id = p_user and is_founder) then raise exception 'No se puede borrar a la fundadora'; end if;
  delete from auth.users where id = p_user;
end $$;
revoke all on function public.admin_borrar_cuenta(uuid) from public;
grant execute on function public.admin_borrar_cuenta(uuid) to authenticated;

-- ---------- 2) Bienvenida: 200 tecoins una sola vez ----------
alter table public.profiles add column if not exists welcome_granted boolean not null default false;

create or replace function public.reclamar_bienvenida()
returns int language plpgsql security definer set search_path = public as $$
declare prof profiles; n constant int := 200;
begin
  select * into prof from profiles where id = auth.uid();
  if prof.id is null or prof.welcome_granted or prof.created_at < now() - interval '1 day' then return 0; end if;
  update profiles set welcome_granted = true where id = auth.uid();
  -- Si ya canjeó un link de regalo, ese regalo es su bienvenida
  if exists (select 1 from redemptions where user_id = auth.uid()) then return 0; end if;
  update profiles set bonus_coins = bonus_coins + n where id = auth.uid();
  return n;
end $$;
revoke all on function public.reclamar_bienvenida() from public;
grant execute on function public.reclamar_bienvenida() to authenticated;

-- ---------- 3) Tecoins por título, calculados en la base ----------
-- Clave de TMDB para ver qué pelis están en cartelera. Se guarda acá, no en el código.
-- Reemplazar PEGAR_CLAVE_TMDB por la clave de TMDB_KEY (Vercel › Settings › Environment Variables).
insert into public.private_settings (k, v) values ('tmdb', 'PEGAR_CLAVE_TMDB')
  on conflict (k) do nothing;

-- Pelis en cartelera en Argentina: busca el título en TMDB y mira si está en now_playing (AR).
-- Si no encuentra la peli, o falla la consulta, devuelve false (no suma).
create extension if not exists http with schema extensions;

create or replace function public.en_cartelera_ar(p_titulo text, p_ano int)
returns boolean language plpgsql security definer set search_path = public, extensions as $$
declare
  clave text; res extensions.http_response; peli jsonb; id_peli bigint; pag int := 1; total int := 1; m jsonb;
  t text := lower(trim(p_titulo));
begin
  select v into clave from private_settings where k = 'tmdb';
  if clave is null or clave = 'PEGAR_CLAVE_TMDB' then return false; end if;

  res := extensions.http_get('https://api.themoviedb.org/3/search/movie?language=es-AR&query=' || extensions.urlencode(p_titulo) || '&api_key=' || clave);
  for m in select value from jsonb_array_elements(coalesce(res.content::jsonb -> 'results', '[]'::jsonb)) loop
    if (lower(trim(m->>'title')) = t or lower(trim(m->>'original_title')) = t)
       and (p_ano is null or coalesce(left(m->>'release_date', 4), '') = '' or abs(left(m->>'release_date', 4)::int - p_ano) <= 1) then
      id_peli := (m->>'id')::bigint; exit;
    end if;
  end loop;
  if id_peli is null then return false; end if;

  while pag <= 3 and pag <= total loop
    res := extensions.http_get('https://api.themoviedb.org/3/movie/now_playing?region=AR&language=es-AR&page=' || pag || '&api_key=' || clave);
    total := coalesce((res.content::jsonb ->> 'total_pages')::int, 1);
    if exists (select 1 from jsonb_array_elements(coalesce(res.content::jsonb -> 'results', '[]'::jsonb)) x where (x->>'id')::bigint = id_peli) then
      return true;
    end if;
    pag := pag + 1;
  end loop;
  return false;
exception when others then
  return false;
end $$;

-- Columna que guarda el resultado de la verificación (la pone la base, no la app)
alter table public.items add column if not exists en_cartelera boolean not null default false;

-- Qué títulos ya dieron tecoins a cada persona. No se borra cuando se borra el título.
create table if not exists public.title_awards (
  user_id uuid not null references public.profiles on delete cascade,
  kind text not null,
  title_key text not null,
  created_at timestamptz not null default now(),
  primary key (user_id, kind, title_key)
);
alter table public.title_awards enable row level security;  -- sin políticas: solo lo toca el trigger

-- Lo que ya se cargó hasta ahora cuenta como ya premiado
insert into public.title_awards (user_id, kind, title_key)
  select user_id, kind, lower(regexp_replace(trim(title), '\s+', ' ', 'g')) from public.items
  on conflict do nothing;

create or replace function public.tecoins_del_titulo()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  k text := lower(regexp_replace(trim(new.title), '\s+', ' ', 'g'));
  total int := 0;
  filas int;
begin
  -- Importados: los tecoins son los de la importación (profiles.bonus_coins), no por título
  if new.imported then new.coins := 0; new.en_cartelera := false; return new; end if;

  -- Editar sin cambiar el título ni el tipo: se conservan los tecoins que ya dio
  if tg_op = 'UPDATE' and old.kind = new.kind and lower(regexp_replace(trim(old.title), '\s+', ' ', 'g')) = k then
    new.coins := old.coins; new.en_cartelera := old.en_cartelera; return new;
  end if;

  -- Cuánto vale el título (mismos números que COINS en src/lib.js)
  if new.kind = 'book' then
    total := case when coalesce(new.pages, 0) > 250 then 35 else 20 end;
    if new.format = 'papel' then total := total + 5; end if;
    new.en_cartelera := false;
  elsif new.kind = 'movie' then
    total := case when new.year is not null and extract(year from now())::int - new.year < 1 then 10 else 8 end;
    new.en_cartelera := coalesce(new.seen_where = 'cine', false) and public.en_cartelera_ar(new.title, new.year);
    if new.en_cartelera then total := total + 15; end if;
  else
    total := case when coalesce(new.seasons, 0) >= 4 then 35 else 20 end;
    new.en_cartelera := false;
  end if;
  if new.review is not null and char_length(trim(new.review)) > 0 then total := total + 2; end if;

  -- Si ya dio tecoins antes (aunque se haya borrado), este título vale 0
  insert into title_awards (user_id, kind, title_key) values (new.user_id, new.kind, k) on conflict do nothing;
  get diagnostics filas = row_count;
  new.coins := case when filas = 0 then 0 else total end;
  return new;
end $$;
drop trigger if exists items_tecoins_una_vez on public.items;
drop trigger if exists items_tecoins_del_titulo on public.items;
-- Corre en cada alta y cambio: lo que mande la app en coins o en_cartelera se pisa siempre
create trigger items_tecoins_del_titulo before insert or update on public.items
  for each row execute function public.tecoins_del_titulo();
