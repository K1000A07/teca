-- Veces que viste o leíste cada título (cinta "VISTA ×N" en la tapa). Idempotente.
alter table public.items add column if not exists vistas int not null default 1;
alter table public.items drop constraint if exists items_vistas_check;
alter table public.items add constraint items_vistas_check check (vistas between 1 and 999);
