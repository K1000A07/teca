-- 38 · Novedades vistas
-- Guarda cuándo abriste Novedades por última vez (el punto lima solo aparece si hay algo más nuevo).
-- Las cuentas que ya existen quedan como vistas: no se les enciende el punto por lo viejo. Idempotente.

alter table public.profiles add column if not exists novedades_vistas timestamptz;
grant update (novedades_vistas) on public.profiles to authenticated;
update public.profiles set novedades_vistas = now() where novedades_vistas is null;
