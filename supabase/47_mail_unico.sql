-- Un solo usuario por mail real. En Gmail, ana.perez@, anaperez@ y anaperez+algo@ son la misma casilla.
-- 1) mail_normalizado(): la forma "canónica" del mail (Gmail sin puntos ni +etiqueta).
-- 2) Trigger: no deja crear un usuario nuevo si ya existe otro con el mismo mail normalizado.
-- 3) cuentas_repetidas(): lista las cuentas que ya están repetidas (solo admin, no borra nada).

create or replace function public.mail_normalizado(p text)
returns text
language sql
immutable
as $$
  select case
    when split_part(lower(trim(p)), '@', 2) in ('gmail.com', 'googlemail.com')
      then replace(split_part(split_part(lower(trim(p)), '@', 1), '+', 1), '.', '') || '@gmail.com'
    else lower(trim(p))
  end
$$;

create or replace function public.evitar_mail_repetido()
returns trigger
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if exists (
    select 1 from auth.users u
    where u.id <> new.id
      and public.mail_normalizado(u.email) = public.mail_normalizado(new.email)
  ) then
    raise exception 'Ese mail ya tiene una cuenta en teca' using errcode = '23505';
  end if;
  return new;
end $$;

drop trigger if exists evitar_mail_repetido on auth.users;
create trigger evitar_mail_repetido
  before insert on auth.users
  for each row execute function public.evitar_mail_repetido();

create or replace function public.cuentas_repetidas()
returns table (mail_base text, cuentas int, mails text)
language sql
stable
security definer
set search_path = public, auth
as $$
  select public.mail_normalizado(u.email), count(*)::int, string_agg(u.email::text, ', ' order by u.created_at)
  from auth.users u
  where public.is_admin()
  group by 1
  having count(*) > 1
  order by 2 desc;
$$;

revoke all on function public.cuentas_repetidas() from public;
grant execute on function public.cuentas_repetidas() to authenticated;
