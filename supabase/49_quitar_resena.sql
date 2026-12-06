-- 49 · Quitar la reseña reportada (queda el título en el estante). Se puede correr más de una vez.
-- Quien tiene el permiso "mensajes" la quita desde Panel › Mensajes › Reportes.
-- El texto que se quitó queda guardado en el reporte, por si hay que revisarlo después.

alter table public.reports add column if not exists resena_quitada text;

create or replace function public.admin_quitar_resena(p_report uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_item uuid; v_texto text;
begin
  if not public.has_perm('mensajes') then raise exception 'sin permiso'; end if;
  select item_id into v_item from reports where id = p_report;
  if v_item is null then raise exception 'el reporte no tiene reseña'; end if;
  select review into v_texto from items where id = v_item;
  update reports set status = 'revisado', resena_quitada = v_texto where id = p_report;
  update items set review = null where id = v_item;
end;
$$;
grant execute on function public.admin_quitar_resena(uuid) to authenticated;
