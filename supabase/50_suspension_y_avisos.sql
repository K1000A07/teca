-- 50 · Suspender cuentas y avisarle a la persona. Se puede correr más de una vez.
-- Suspender (permiso "usuarios"): la cuenta entra, pero ve un aviso con el motivo y no puede usar la app.
-- Mientras esté suspendida, sus títulos y su perfil no los ven los demás, y no cuenta como amiga.
-- Reactivar la vuelve a dejar igual que antes.
-- Avisos de teca: texto genérico que le llega a la persona en Novedades. Nunca dice quién reportó.

-- ---------- Avisos para la persona ----------
create table if not exists public.avisos_usuario (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  texto text not null check (char_length(texto) <= 500),
  leido boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists avisos_usuario_user on public.avisos_usuario (user_id, created_at desc);
alter table public.avisos_usuario enable row level security;

drop policy if exists "ver mis avisos de teca" on public.avisos_usuario;
create policy "ver mis avisos de teca" on public.avisos_usuario for select to authenticated using (user_id = auth.uid());
drop policy if exists "marcar mis avisos de teca" on public.avisos_usuario;
create policy "marcar mis avisos de teca" on public.avisos_usuario for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Sin policy de insert: los avisos solo los escriben las funciones de abajo.

-- ---------- Suspensión ----------
alter table public.profiles add column if not exists suspendida boolean not null default false;
alter table public.profiles add column if not exists suspendida_motivo text;

-- Nadie se puede des-suspender a sí mismo: solo quien tiene el permiso "usuarios" cambia estos campos
create or replace function public.profiles_guard_suspension()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.suspendida is distinct from old.suspendida or new.suspendida_motivo is distinct from old.suspendida_motivo)
     and not public.has_perm('usuarios') then
    raise exception 'sin permiso para cambiar la suspensión';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_guard_suspension on public.profiles;
create trigger profiles_guard_suspension before update on public.profiles
for each row execute function public.profiles_guard_suspension();

-- Lista de ids suspendidos (solo ids, para que la app los oculte del feed, amigos y ranking)
create or replace function public.cuentas_suspendidas()
returns setof uuid language sql stable security definer set search_path = public as $$
  select id from profiles where suspendida;
$$;
grant execute on function public.cuentas_suspendidas() to authenticated;

-- Un suspendido no se ve en teca ajena (ni en público, ni como amigo)
create or replace function public.is_public(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select teca_public from profiles where id = p_user), false)
    and not public.is_blocked(auth.uid(), p_user)
    and not coalesce((select suspendida from profiles where id = p_user), false);
$$;

create or replace function public.is_friend(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friendships
    where status = 'accepted'
      and ((requester = a and addressee = b) or (requester = b and addressee = a))
  )
  and not public.is_blocked(a, b)
  and not exists (select 1 from profiles where id in (a, b) and suspendida);
$$;

-- Suspender o reactivar (y avisarle a la persona)
create or replace function public.admin_suspender(p_user uuid, p_on boolean, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_motivo text := nullif(trim(coalesce(p_motivo, '')), '');
begin
  if not public.has_perm('usuarios') then raise exception 'sin permiso'; end if;
  if p_on then
    update profiles set suspendida = true, suspendida_motivo = coalesce(v_motivo, 'no cumple las reglas de convivencia') where id = p_user;
    insert into avisos_usuario (user_id, texto) values (p_user,
      'Tu cuenta quedó suspendida. Motivo: ' || coalesce(v_motivo, 'no cumple las reglas de convivencia') || '. Si creés que es un error, escribinos a contactoappteca@gmail.com.');
  else
    update profiles set suspendida = false, suspendida_motivo = null where id = p_user;
    insert into avisos_usuario (user_id, texto) values (p_user, 'Tu cuenta volvió a estar activa.');
  end if;
end;
$$;
grant execute on function public.admin_suspender(uuid, boolean, text) to authenticated;

-- ---------- Quitar reseña: ahora también le avisa a quien la escribió ----------
create or replace function public.admin_quitar_resena(p_report uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_item uuid; v_texto text; v_dueno uuid; v_titulo text;
begin
  if not public.has_perm('mensajes') then raise exception 'sin permiso'; end if;
  select item_id into v_item from reports where id = p_report;
  if v_item is null then raise exception 'el reporte no tiene reseña'; end if;
  select review, user_id, title into v_texto, v_dueno, v_titulo from items where id = v_item;
  update reports set status = 'revisado', resena_quitada = v_texto where id = p_report;
  if v_texto is not null then
    update items set review = null where id = v_item;
    insert into avisos_usuario (user_id, texto) values (v_dueno,
      'Tu reseña de «' || v_titulo || '» se quitó porque no cumple las reglas de convivencia de teca. El título sigue en tu estante.');
  end if;
end;
$$;
grant execute on function public.admin_quitar_resena(uuid) to authenticated;
