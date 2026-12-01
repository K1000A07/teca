-- teca · limpiar el estante es gratis (antes 5/10/15 tecoins). Idempotente.
-- Sigue reiniciando last_visit; ya no descuenta tecoins. Devuelve 0 (costo).
create or replace function public.clean_shelf()
returns int language plpgsql security definer set search_path = public as $$
begin
  update profiles set last_visit = now() where id = auth.uid();
  return 0;
end;
$$;
grant execute on function public.clean_shelf() to authenticated;
