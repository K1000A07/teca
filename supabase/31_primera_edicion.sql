-- 31 · Estante de primera edición: un estantito debajo de la foto de quienes llegaron a teca desde el principio
-- Por ahora lo tienen todas las cuentas, las que ya existen y las que se creen, igual que las decos de regalo teca.
-- Corré este archivo entero en el SQL Editor de Supabase, después del 30. Se puede correr más de una vez.

-- Sin fecha de fin (estante y decos de regalo). Cuando Cami diga que se corta, poner la fecha acá
-- (por ejemplo timestamptz '2027-03-01 00:00:00-03') y volver a correr este archivo.
create or replace function public.regalo_teca_hasta()
returns timestamptz language sql immutable as $$ select timestamptz 'infinity' $$;
grant execute on function public.regalo_teca_hasta() to authenticated;

alter table public.profiles add column if not exists primera_edicion boolean not null default false;
-- Apagado por defecto: cada persona lo prende desde el tutorial o manteniendo apretada su foto
alter table public.profiles add column if not exists insignia_visible boolean not null default false;
alter table public.profiles alter column insignia_visible set default false;

-- La persona puede sacar o poner su estante. primera_edicion no se puede cambiar desde la app (no tiene grant).
grant update (insignia_visible) on public.profiles to authenticated;

-- Las cuentas que ya existen lo tienen
update public.profiles set primera_edicion = true
where not primera_edicion and created_at < public.regalo_teca_hasta();

-- Cuentas nuevas: lo decide la base según la fecha, no la app
create or replace function public.marcar_primera_edicion()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.primera_edicion := now() < public.regalo_teca_hasta();
  return new;
end;
$$;
drop trigger if exists profiles_primera_edicion on public.profiles;
create trigger profiles_primera_edicion before insert on public.profiles
for each row execute function public.marcar_primera_edicion();

-- El ranking devuelve también el estante, para dibujarlo en el podio y en la lista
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
  left join items i on i.user_id = p.id and (since is null or i.finished_at >= since)
  where p.show_in_ranking or p.id = auth.uid()
  group by p.id
  order by count(i.id) desc, p.created_at
  limit 100;
$$;
grant execute on function public.ranking(date) to authenticated;
