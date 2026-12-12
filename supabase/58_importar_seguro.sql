-- 58 · Importar seguro (12/12/2026)
-- Que el bono de importar no se pueda truchar:
--   · Solo la importación puede marcar un título como importado. Desde la app nadie puede
--     guardar un título con imported = true ni marcar como importado uno cargado a mano.
--   · Los títulos importados se guardan con importar_titulos(): cada fila tiene que traer
--     su dirección de Letterboxd o su número de libro de Goodreads.
--   · Bono: 150 por Goodreads y 150 por Letterboxd (una vez cada uno, como hasta ahora),
--     con mínimo 2 títulos nuevos en esa importación, y el mismo archivo no paga dos veces
--     (si ya le dio tecoins a otra cuenta, los títulos entran igual pero el bono da 0).
-- Pegar en Supabase › SQL Editor › New query › Run. Se puede correr más de una vez.
-- Correrlo apenas se sube la app nueva (la app vieja no puede importar con este SQL).

-- Cada importación nueva, con la huella del archivo (hash SHA-256 que calcula la app)
create table if not exists public.importar_lotes (
  user_id uuid not null references public.profiles on delete cascade,
  fuente text not null check (fuente in ('goodreads', 'letterboxd')),
  huella text not null,
  cantidad int not null default 0,
  pagado boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (user_id, fuente, huella)
);
alter table public.importar_lotes enable row level security;
revoke all on public.importar_lotes from anon, authenticated;

-- Nadie puede poner ni sacar la marca de importado desde la app
create or replace function public.items_proteger_importado()
returns trigger language plpgsql as $$
begin
  if coalesce(current_setting('teca.importando', true), '') = 'si' then return new; end if;
  if tg_op = 'INSERT' then
    new.imported := false;
    if new.origen = 'importado' then new.origen := null; end if;
  else
    new.imported := old.imported;
    if new.origen is distinct from old.origen and (new.origen = 'importado' or old.origen = 'importado') then new.origen := old.origen; end if;
  end if;
  return new;
end;
$$;
-- El nombre empieza con "a" para que corra antes que items_tecoins_del_titulo (los triggers van en orden alfabético)
drop trigger if exists items_a_proteger_importado on public.items;
create trigger items_a_proteger_importado before insert or update on public.items
  for each row execute function public.items_proteger_importado();

-- Guarda una tanda de títulos importados (la app manda de a 100)
create or replace function public.importar_titulos(p_fuente text, p_huella text, p_filas jsonb)
returns setof public.items language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); tipo text; f jsonb; n int := 0; r public.items;
begin
  if me is null or p_filas is null or jsonb_typeof(p_filas) <> 'array' then return; end if;
  if p_fuente = 'goodreads' then tipo := 'book';
  elsif p_fuente = 'letterboxd' then tipo := 'movie';
  else return; end if;
  if p_huella is null or p_huella !~ '^[0-9a-f]{64}$' then return; end if;
  if jsonb_array_length(p_filas) > 200 then return; end if;
  perform set_config('teca.importando', 'si', true);
  for f in select * from jsonb_array_elements(p_filas) loop
    if coalesce(f->>'kind', '') <> tipo or coalesce(trim(f->>'title'), '') = '' then continue; end if;
    if p_fuente = 'letterboxd' and coalesce(f->>'uri', '') !~ '^https://(boxd\.it|letterboxd\.com)/' then continue; end if;
    if p_fuente = 'goodreads' and coalesce(f->>'book_id', '') !~ '^[0-9]+$' then continue; end if;
    insert into items (user_id, kind, title, creator, year, cover_url, pages, stars, review, genre, sin_fecha, finished_at, imported, tilt, seen_where, format, origen)
    values (me, tipo, left(f->>'title', 200), left(nullif(f->>'creator', ''), 200), case when (f->>'year') ~ '^[0-9]{1,4}$' then (f->>'year')::int end, nullif(f->>'cover_url', ''), case when (f->>'pages') ~ '^[0-9]{1,6}$' then (f->>'pages')::int end,
      case when (f->>'stars') ~ '^[0-5](\.[05])?$' and (f->>'stars')::numeric <= 5 then (f->>'stars')::numeric end,
      left(nullif(f->>'review', ''), 2000), nullif(f->>'genre', ''), coalesce(f->>'sin_fecha', '') = 'true',
      case when (f->>'finished_at') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then (f->>'finished_at')::date else current_date end, true, 0, null, null, 'importado')
    returning * into r;
    n := n + 1;
    return next r;
  end loop;
  perform set_config('teca.importando', '', true);
  if n > 0 then
    insert into importar_lotes (user_id, fuente, huella, cantidad) values (me, p_fuente, p_huella, n)
    on conflict (user_id, fuente, huella) do update set cantidad = importar_lotes.cantidad + excluded.cantidad;
  end if;
end;
$$;
revoke all on function public.importar_titulos(text, text, jsonb) from public, anon;
grant execute on function public.importar_titulos(text, text, jsonb) to authenticated;

-- Bono: 150 por cada fuente, una vez cada una. Mínimo 2 títulos nuevos en esa importación.
-- El mismo archivo no paga dos veces, aunque sea desde otra cuenta.
create or replace function public.reclamar_importar(p_fuente text, p_huella text)
returns integer language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); ya boolean; cant int;
begin
  if me is null or p_fuente not in ('goodreads', 'letterboxd') then return 0; end if;
  select cantidad into cant from importar_lotes where user_id = me and fuente = p_fuente and huella = p_huella for update;
  if cant is null or cant < 2 then return 0; end if;
  if exists (select 1 from importar_lotes where huella = p_huella and pagado) then return 0; end if;
  if p_fuente = 'goodreads' then
    select importar_goodreads into ya from profiles where id = me for update;
    if ya is null or ya then return 0; end if;
    update profiles set importar_goodreads = true, importar_hecha = true, bonus_coins = bonus_coins + 150 where id = me;
  else
    select importar_letterboxd into ya from profiles where id = me for update;
    if ya is null or ya then return 0; end if;
    update profiles set importar_letterboxd = true, importar_hecha = true, bonus_coins = bonus_coins + 150 where id = me;
  end if;
  update importar_lotes set pagado = true where user_id = me and fuente = p_fuente and huella = p_huella;
  return 150;
end;
$$;
revoke all on function public.reclamar_importar(text, text) from public, anon;
grant execute on function public.reclamar_importar(text, text) to authenticated;

-- Las versiones viejas ya no dan tecoins (las usaba la app anterior)
create or replace function public.reclamar_importar(p_fuente text)
returns integer language sql security definer set search_path = public as $$ select 0 $$;
create or replace function public.reclamar_importar()
returns integer language sql security definer set search_path = public as $$ select 0 $$;

notify pgrst, 'reload schema';
