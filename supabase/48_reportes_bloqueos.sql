-- 48 · Reportar y bloquear (reseñas y personas). Se puede correr más de una vez.
-- Bloquear corta la amistad y oculta a las dos personas: ni se ven sus títulos ni sus perfiles públicos.
-- Los reportes llegan a Panel › Mensajes (permiso "mensajes").

-- ---------- Bloqueos ----------
create table if not exists public.blocks (
  blocker uuid not null references public.profiles(id) on delete cascade,
  blocked uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
alter table public.blocks enable row level security;

-- Vale en las dos direcciones: si A bloqueó a B, ni A ve a B ni B ve a A
create or replace function public.is_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;
grant execute on function public.is_blocked(uuid, uuid) to authenticated;

drop policy if exists "ver mis bloqueos" on public.blocks;
create policy "ver mis bloqueos" on public.blocks for select to authenticated using (blocker = auth.uid());
drop policy if exists "bloquear" on public.blocks;
create policy "bloquear" on public.blocks for insert to authenticated with check (blocker = auth.uid());
drop policy if exists "desbloquear" on public.blocks;
create policy "desbloquear" on public.blocks for delete to authenticated using (blocker = auth.uid());

-- Una persona bloqueada no cuenta como amiga (así sus títulos dejan de verse en los dos sentidos)
create or replace function public.is_friend(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friendships
    where status = 'accepted'
      and ((requester = a and addressee = b) or (requester = b and addressee = a))
  ) and not public.is_blocked(a, b);
$$;

-- Teca pública de alguien que te bloqueó (o que bloqueaste) no se ve
create or replace function public.is_public(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select teca_public from profiles where id = p_user), false)
    and not public.is_blocked(auth.uid(), p_user);
$$;
grant execute on function public.is_public(uuid) to authenticated;

-- Para la lista de bloqueados: podés ver el perfil de la persona que bloqueaste
drop policy if exists "ver mis bloqueados" on public.profiles;
create policy "ver mis bloqueados" on public.profiles for select to authenticated
  using (exists (select 1 from blocks b where b.blocker = auth.uid() and b.blocked = profiles.id));

-- ---------- Reportes ----------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid references public.profiles(id) on delete set null,
  kind text not null check (kind in ('reseña','persona')),
  item_id uuid references public.items(id) on delete set null,
  target_user uuid references public.profiles(id) on delete set null,
  motivo text not null check (motivo in ('spam','insulto','spoiler','inapropiado','otro')),
  status text not null default 'nuevo' check (status in ('nuevo','revisado','descartado')),
  created_at timestamptz not null default now()
);
create index if not exists reports_created on public.reports (created_at desc);
alter table public.reports enable row level security;

-- El que reporta siempre queda como reporter (la app no puede mandar otro)
create or replace function public.reports_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.reporter := auth.uid();
  new.status := 'nuevo';
  return new;
end;
$$;
drop trigger if exists reports_before_insert on public.reports;
create trigger reports_before_insert before insert on public.reports
for each row execute function public.reports_before_insert();

drop policy if exists "reportar" on public.reports;
create policy "reportar" on public.reports for insert to authenticated with check (reporter = auth.uid());
drop policy if exists "ver reportes" on public.reports;
create policy "ver reportes" on public.reports for select to authenticated using (reporter = auth.uid() or public.has_perm('mensajes'));
drop policy if exists "revisar reportes" on public.reports;
create policy "revisar reportes" on public.reports for update to authenticated using (public.has_perm('mensajes')) with check (public.has_perm('mensajes'));
