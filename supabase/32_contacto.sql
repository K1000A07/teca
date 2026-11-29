-- Formulario "Escribinos": mensajes de las personas para el equipo (panel › Mensajes)
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  motivo text not null default 'otra' check (motivo in ('idea','error','otra')),
  body text not null check (char_length(body) between 1 and 3000),
  photos text[] not null default '{}',
  device text,
  email text default (auth.jwt() ->> 'email'),
  status text not null default 'nuevo' check (status in ('nuevo','leido','resuelto')),
  notified_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists contact_messages_created on public.contact_messages (created_at desc);
alter table public.contact_messages enable row level security;

-- Al guardar: el mail sale de la sesión (no de lo que mande la app) y arranca como nuevo
create or replace function public.contact_messages_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.user_id := auth.uid();
  new.email := auth.jwt() ->> 'email';
  new.status := 'nuevo';
  new.notified_at := null;
  return new;
end;
$$;
drop trigger if exists contact_messages_before_insert on public.contact_messages;
create trigger contact_messages_before_insert before insert on public.contact_messages
for each row execute function public.contact_messages_before_insert();

-- Cada persona puede mandar y ver los suyos; el equipo con permiso "mensajes" ve y marca todos
drop policy if exists contact_insert_own on public.contact_messages;
create policy contact_insert_own on public.contact_messages for insert to authenticated with check (user_id = auth.uid());
drop policy if exists contact_select on public.contact_messages;
create policy contact_select on public.contact_messages for select to authenticated using (user_id = auth.uid() or public.has_perm('mensajes'));
drop policy if exists contact_update_team on public.contact_messages;
create policy contact_update_team on public.contact_messages for update to authenticated using (public.has_perm('mensajes')) with check (public.has_perm('mensajes'));

-- Sumar "mensajes" a los permisos que se pueden dar al equipo
create or replace function public.admin_perm_keys()
returns text[] language sql immutable as $$
  select array['usuarios','impresiones','avisos','regalos','tareas','contenido','presupuesto','docs','mensajes'];
$$;
