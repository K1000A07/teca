-- 55 · Tope diario de tecoins por tipo: por día suman hasta 2 pelis, 1 libro y 1 serie (día de Argentina).
-- Pasado el tope, el título se guarda igual, va a la teca y cuenta para el ranking: solo da 0 tecoins.
-- items.sin_tecoins dice por qué un título dio 0: 'tope' o 'repetido' (null si sumó). La app lo usa para el aviso.
-- El tope se cuenta en title_awards (no en items), así borrar un título no libera el lugar.
-- Desafíos, bienvenida, links de regalo e importación quedan fuera del tope.
-- Pegar en Supabase › SQL Editor › New query › Run. Se puede correr más de una vez. Necesita el 46 corrido.

alter table public.title_awards add column if not exists coins int not null default 0;
alter table public.items add column if not exists sin_tecoins text;

create or replace function public.tope_tecoins(p_kind text)
returns int language sql immutable as $$
  select case when p_kind = 'movie' then 2 else 1 end
$$;

create or replace function public.tecoins_del_titulo()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  k text := lower(regexp_replace(trim(new.title), '\s+', ' ', 'g'));
  total int := 0;
  filas int;
  hoy int;
begin
  -- Importados: los tecoins son los de la importación (profiles.bonus_coins), no por título
  if new.imported then new.coins := 0; new.en_cartelera := false; new.sin_tecoins := null; return new; end if;

  -- Editar sin cambiar el título ni el tipo: se conservan los tecoins que ya dio
  if tg_op = 'UPDATE' and old.kind = new.kind and lower(regexp_replace(trim(old.title), '\s+', ' ', 'g')) = k then
    new.coins := old.coins; new.en_cartelera := old.en_cartelera; new.sin_tecoins := old.sin_tecoins; return new;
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
  if filas = 0 then
    new.coins := 0; new.sin_tecoins := 'repetido'; return new;
  end if;

  -- Tope del día (Argentina): cuántos títulos de este tipo ya sumaron tecoins hoy
  select count(*) into hoy from title_awards
   where user_id = new.user_id and kind = new.kind and coins > 0
     and (created_at at time zone 'America/Argentina/Buenos_Aires')::date = (now() at time zone 'America/Argentina/Buenos_Aires')::date;

  if hoy >= public.tope_tecoins(new.kind) then
    new.coins := 0; new.sin_tecoins := 'tope';
  else
    new.coins := total; new.sin_tecoins := null;
    update title_awards set coins = total where user_id = new.user_id and kind = new.kind and title_key = k;
  end if;
  return new;
end $$;

drop trigger if exists items_tecoins_del_titulo on public.items;
create trigger items_tecoins_del_titulo before insert or update on public.items
  for each row execute function public.tecoins_del_titulo();

-- Cuántos títulos de cada tipo ya sumaron tecoins hoy, para la fila "Hoy · Pelis 2/2 · Libros 0/1 · Series 0/1"
create or replace function public.tecoins_hoy()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'movie', count(*) filter (where kind = 'movie'),
    'book',  count(*) filter (where kind = 'book'),
    'show',  count(*) filter (where kind = 'show'))
  from title_awards
  where user_id = auth.uid() and coins > 0
    and (created_at at time zone 'America/Argentina/Buenos_Aires')::date = (now() at time zone 'America/Argentina/Buenos_Aires')::date
$$;
revoke execute on function public.tecoins_hoy() from public, anon;
grant execute on function public.tecoins_hoy() to authenticated;
