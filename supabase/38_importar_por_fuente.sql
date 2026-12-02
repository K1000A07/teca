-- Importar: 150 tecoins por fuente, una vez cada una (Goodreads = libros, Letterboxd = pelis). Idempotente.
alter table public.profiles add column if not exists importar_goodreads boolean not null default false;
alter table public.profiles add column if not exists importar_letterboxd boolean not null default false;

-- Quienes ya cobraron los 150 antes se marcan según lo que tengan importado
update public.profiles p set importar_goodreads = true
  where p.importar_hecha and exists (select 1 from items i where i.user_id = p.id and i.imported and i.kind = 'book');
update public.profiles p set importar_letterboxd = true
  where p.importar_hecha and exists (select 1 from items i where i.user_id = p.id and i.imported and i.kind = 'movie');

drop function if exists public.reclamar_importar();
create or replace function public.reclamar_importar(p_fuente text)
returns integer language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); tipo text; ya boolean;
begin
  if me is null then return 0; end if;
  if p_fuente = 'goodreads' then tipo := 'book';
  elsif p_fuente = 'letterboxd' then tipo := 'movie';
  else return 0; end if;
  if not exists (select 1 from items where user_id = me and imported and kind = tipo) then return 0; end if;
  if p_fuente = 'goodreads' then
    select importar_goodreads into ya from profiles where id = me for update;
    if ya is null or ya then return 0; end if;
    update profiles set importar_goodreads = true, importar_hecha = true, bonus_coins = bonus_coins + 150 where id = me;
  else
    select importar_letterboxd into ya from profiles where id = me for update;
    if ya is null or ya then return 0; end if;
    update profiles set importar_letterboxd = true, importar_hecha = true, bonus_coins = bonus_coins + 150 where id = me;
  end if;
  return 150;
end;
$$;
grant execute on function public.reclamar_importar(text) to authenticated;
