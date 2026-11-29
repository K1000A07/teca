-- 30 · Decos de regalo teca (claqueta, pochoclos y casete)
-- Se regalan a quienes inician sesión antes del lanzamiento en las tiendas. No se canjean ni están en la tienda.
-- Corré este archivo entero en el SQL Editor de Supabase. Se puede correr más de una vez.

-- Hasta cuándo se regalan. Para cambiar la fecha, cambiala acá y volvé a correr el archivo.
create or replace function public.regalo_teca_hasta()
returns timestamptz language sql immutable as $$ select timestamptz '2027-03-01 00:00:00-03' $$;

-- Una sola de cada una por persona
create unique index if not exists user_decos_regalo_unico on public.user_decos (user_id, kind) where kind like 'regalo/%';

-- Moñito de regalo: se ve hasta que la persona pone la deco en su estante por primera vez
alter table public.user_decos add column if not exists estrenada boolean not null default false;
grant update (estrenada) on public.user_decos to authenticated;

-- La app la llama al abrir: si todavía no las tiene y estamos antes de la fecha, se las da (gratis, precio 0)
create or replace function public.reclamar_regalo_teca()
returns setof public.user_decos language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if auth.uid() is null or now() >= public.regalo_teca_hasta() then return; end if;
  foreach k in array array['regalo/claqueta', 'regalo/pochoclos', 'regalo/casete'] loop
    return query
      insert into user_decos (user_id, kind, price) values (auth.uid(), k, 0)
      on conflict (user_id, kind) where kind like 'regalo/%' do nothing
      returning *;
  end loop;
end;
$$;
grant execute on function public.reclamar_regalo_teca() to authenticated;
grant execute on function public.regalo_teca_hasta() to authenticated;
