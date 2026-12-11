-- 57 · Cómo se cargan los títulos (panel › Actividad)
-- Lo de antes sale de lo que ya estaba guardado (items.imported, importar_goodreads/letterboxd, tour_seen).
-- Desde ahora se guarda además:
--   · items.origen: buscador / escrito / guardados / amigo / importado (lo de antes queda sin dato, salvo los importados)
--   · importaciones: cada vez que alguien importa (fuente, desde dónde entró, cuántos cargó, duplicados, error)
-- Pegar en Supabase › SQL Editor › New query › Run. Se puede correr más de una vez.

alter table public.items add column if not exists origen text;
do $$ begin
  alter table public.items add constraint items_origen_chk
    check (origen is null or origen in ('buscador', 'escrito', 'guardados', 'amigo', 'importado'));
exception when duplicate_object then null; end $$;
update public.items set origen = 'importado' where imported and origen is null;

create table if not exists public.importaciones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  fuente text not null check (fuente in ('goodreads', 'letterboxd')),
  desde text,
  cargados int not null default 0,
  duplicados int not null default 0,
  completados int not null default 0,
  sin_fecha int not null default 0,
  tecoins int not null default 0,
  error text,
  created_at timestamptz not null default now()
);
create index if not exists importaciones_user_idx on public.importaciones (user_id, created_at desc);
alter table public.importaciones enable row level security;
drop policy if exists "registrar mis importaciones" on public.importaciones;
create policy "registrar mis importaciones" on public.importaciones for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "ver importaciones" on public.importaciones;
create policy "ver importaciones" on public.importaciones for select to authenticated using (user_id = auth.uid() or public.has_perm('usuarios'));
grant select, insert on public.importaciones to authenticated;

-- Todo lo que muestra panel › Actividad › Cómo se cargan, en una sola llamada
create or replace function public.admin_cargas()
returns json language sql stable security definer set search_path = public as $$
  select case when not public.has_perm('usuarios') then null else json_build_object(
    'por_tipo', (select coalesce(json_agg(t), '[]') from (
      select kind, imported, count(*) n from items group by kind, imported) t),
    'origen', (select coalesce(json_object_agg(o, n), '{}') from (
      select case when imported then 'importado' else coalesce(origen, 'sin_dato') end o, count(*) n
      from items group by 1) t),
    'origen_desde', (select min(created_at) from items where origen is not null and not imported),
    'embudo', (select json_build_object(
      'personas', count(*),
      'ventana', count(*) filter (where 'importar_ventana' = any(tour_seen)),
      'entraron', count(*) filter (where 'importar1' = any(tour_seen) or importar_hecha),
      'importaron', count(*) filter (where importar_hecha or exists (select 1 from items i where i.user_id = p.id and i.imported)),
      'goodreads', count(*) filter (where exists (select 1 from items i where i.user_id = p.id and i.imported and i.kind = 'book')),
      'letterboxd', count(*) filter (where exists (select 1 from items i where i.user_id = p.id and i.imported and i.kind = 'movie'))
    ) from profiles p),
    'quienes', (select coalesce(json_agg(t order by t.primera desc), '[]') from (
      select i.user_id,
        count(*) filter (where i.imported and i.kind = 'book') libros,
        count(*) filter (where i.imported and i.kind = 'movie') pelis,
        count(*) filter (where not i.imported) a_mano,
        min(i.created_at) filter (where i.imported) primera,
        (select count(*) from importaciones m where m.user_id = i.user_id and m.error is null) veces
      from items i group by i.user_id
      having count(*) filter (where i.imported) > 0) t),
    'registro', (select json_build_object(
      'desde', min(created_at),
      'veces', count(*) filter (where error is null),
      'errores', count(*) filter (where error is not null),
      'duplicados', coalesce(sum(duplicados), 0),
      'ventana', count(*) filter (where desde = 'ventana' and error is null),
      'ajustes', count(*) filter (where desde = 'ajustes' and error is null),
      'ultimos_errores', (select coalesce(json_agg(e), '[]') from (
        select user_id, fuente, error, created_at from importaciones where error is not null order by created_at desc limit 5) e)
    ) from importaciones)
  ) end;
$$;
grant execute on function public.admin_cargas() to authenticated;

notify pgrst, 'reload schema';
