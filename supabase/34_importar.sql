-- Importar lo que ya viste (Letterboxd / Goodreads): 150 tecoins una sola vez por cuenta.
-- Se puede correr más de una vez.

-- Marca de los títulos que llegaron por importación (no dan tecoins por sí solos)
alter table public.items add column if not exists imported boolean not null default false;

-- Si ya recibió los 150. No se puede cambiar desde la app: solo la función de abajo.
alter table public.profiles add column if not exists importar_hecha boolean not null default false;

-- Da los 150 tecoins la primera vez que alguien importa (exige al menos un título importado)
create or replace function public.reclamar_importar()
returns integer language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); ya boolean;
begin
  if me is null then return 0; end if;
  select importar_hecha into ya from profiles where id = me for update;
  if ya is null or ya then return 0; end if;
  if not exists (select 1 from items where user_id = me and imported) then return 0; end if;
  update profiles set importar_hecha = true, bonus_coins = bonus_coins + 150 where id = me;
  return 150;
end;
$$;
grant execute on function public.reclamar_importar() to authenticated;
