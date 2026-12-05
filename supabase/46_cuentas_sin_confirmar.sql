-- Cuentas que se crearon con un mail mal escrito (o que nunca confirmaron el código) y quedaron
-- sin poder entrar. Solo la fundadora/admin puede usarlo.
-- Paso 1: cuentas_sin_confirmar(7) lista cuántas hay (no borra nada).
-- Paso 2: limpiar_cuentas_sin_confirmar(7) borra las que tienen más de N días sin confirmar.

create or replace function public.cuentas_sin_confirmar(p_dias int default 7)
returns table (id uuid, email text, creada timestamptz)
language sql
stable
security definer
set search_path = public, auth
as $$
  select u.id, u.email::text, u.created_at
  from auth.users u
  where public.is_admin()
    and u.email_confirmed_at is null
    and u.created_at < now() - make_interval(days => p_dias)
  order by u.created_at;
$$;

create or replace function public.limpiar_cuentas_sin_confirmar(p_dias int default 7)
returns int
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  n int;
begin
  if not public.is_admin() then raise exception 'Solo la fundadora puede hacer esto'; end if;
  with borradas as (
    delete from auth.users u
    where u.email_confirmed_at is null
      and u.created_at < now() - make_interval(days => p_dias)
    returning 1
  )
  select count(*) into n from borradas;
  return n;
end $$;

revoke all on function public.cuentas_sin_confirmar(int) from public;
revoke all on function public.limpiar_cuentas_sin_confirmar(int) from public;
grant execute on function public.cuentas_sin_confirmar(int) to authenticated;
grant execute on function public.limpiar_cuentas_sin_confirmar(int) to authenticated;
