-- 45 · Guardados: Para después y Leyendo/Viendo con avance (04/12/2026)
-- Lo que todavía no terminaste vive acá, fuera de items: así estantes, ranking, conteos y tecoins no cambian.
-- Lo que guardás de la teca de un amigo sigue en "saved" (ahí está el premio de 2 tecoins para el dueño).
create table if not exists public.pendientes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  estado text not null default 'quiero' check (estado in ('quiero','leyendo')),
  kind text not null check (kind in ('book','movie','show')),
  title text not null,
  creator text, year int, cover_url text, pages int, seasons int, genre text,
  avance_pag int, avance_modo text not null default 'pag' check (avance_modo in ('pag','pct')),
  avance_temp int, avance_cap int,
  empezado_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists pendientes_user_idx on public.pendientes (user_id, created_at desc);
alter table public.pendientes enable row level security;

drop policy if exists "ver mis pendientes y los de amigos" on public.pendientes;
create policy "ver mis pendientes y los de amigos" on public.pendientes for select to authenticated
  using (user_id = auth.uid() or public.is_friend(auth.uid(), user_id) or public.is_public(user_id));
drop policy if exists "cargar mis pendientes" on public.pendientes;
create policy "cargar mis pendientes" on public.pendientes for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "editar mis pendientes" on public.pendientes;
create policy "editar mis pendientes" on public.pendientes for update to authenticated using (user_id = auth.uid());
drop policy if exists "borrar mis pendientes" on public.pendientes;
create policy "borrar mis pendientes" on public.pendientes for delete to authenticated using (user_id = auth.uid());

-- Tus amigos pueden ver lo que guardaste para después (para el marcador de su teca)
drop policy if exists "amigos ven guardados" on public.saved;
create policy "amigos ven guardados" on public.saved for select to authenticated
  using (public.is_friend(auth.uid(), user_id) or public.is_public(user_id));
