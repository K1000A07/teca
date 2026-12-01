-- Cada deco guarda el año de la teca donde se colocó (null = año en curso). Idempotente.
alter table public.user_decos add column if not exists year int;
grant update (year) on public.user_decos to authenticated;
