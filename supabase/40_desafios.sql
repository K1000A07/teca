-- 40 · Desafíos. El primero: "Finde largo en teca" (sáb 5 al mar 8 de diciembre de 2026)
-- Corré este archivo entero en el SQL Editor de Supabase. Se puede correr más de una vez.
--
-- ==================== QUIÉN LO VE ====================
-- Más abajo, en "El desafío", está la palabra  'yo'  al final de la línea del desafío:
--   'yo'     → lo ves solo vos (la cuenta fundadora, k1000a)
--   'todos'  → lo ve todo el mundo
-- Cambiá esa palabra, volvé a correr este archivo y listo: aparece (o desaparece) en la app.
-- Las fechas también se cambian ahí mismo.
-- =====================================================

create table if not exists public.desafios (
  id text primary key,
  titulo text not null,
  abre timestamptz not null,     -- desde cuándo se ve y se puede anotar
  empieza timestamptz not null,  -- desde cuándo cuentan los títulos, los días y las invitaciones
  termina timestamptz not null,  -- hasta cuándo (no incluido)
  quien_lo_ve text not null default 'yo' check (quien_lo_ve in ('yo', 'todos')),
  created_at timestamptz not null default now()
);

-- ===== El desafío =====
--                                                                    se anota desde       cuenta desde         termina (no incluido)  quién lo ve
insert into public.desafios (id, titulo, abre, empieza, termina, quien_lo_ve) values
  ('finde-largo-2026', 'Finde largo en teca', '2026-12-02 00:00-03', '2026-12-05 00:00-03', '2026-12-09 00:00-03', 'todos')
on conflict (id) do update set titulo = excluded.titulo, abre = excluded.abre, empieza = excluded.empieza,
  termina = excluded.termina, quien_lo_ve = excluded.quien_lo_ve;

-- Cómo suman (250 tecoins en total):
--   entrar cada día: 4 × 10 (5% c/u) · terminar 1 libro o serie: 50 (25%) · mirar 3 pelis: 3 × 20 (10% c/u)
--   sumar a alguien con tu link: 50 (25%) · bonus al llegar al 100%: 50
-- La primera persona que se suma con tu link durante el desafío da los 50 del desafío y NO los 30 de invitación.
-- Las demás siguen dando los 30 de siempre (cuando cargan su primer título).

create table if not exists public.desafio_participantes (
  desafio_id text not null references public.desafios on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  anotado_at timestamptz not null default now(),
  dias date[] not null default '{}',
  invitado uuid references public.profiles on delete set null,
  coins_dados int not null default 0,
  completado_at timestamptz,
  primary key (desafio_id, user_id)
);
create index if not exists desafio_participantes_invitado on public.desafio_participantes (invitado);

alter table public.desafios enable row level security;
alter table public.desafio_participantes enable row level security;
drop policy if exists "ver desafios" on public.desafios;
create policy "ver desafios" on public.desafios for select to authenticated
  using (quien_lo_ve = 'todos' or public.is_founder());
drop policy if exists "mi participacion" on public.desafio_participantes;
create policy "mi participacion" on public.desafio_participantes for select to authenticated
  using (user_id = auth.uid() or public.is_admin());
grant select on public.desafios, public.desafio_participantes to authenticated;
-- No hay políticas de escritura: todo pasa por las funciones de abajo.

create or replace function public.desafio_visible(p_id text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from desafios where id = p_id and (quien_lo_ve = 'todos' or public.is_founder()));
$$;

-- Avance de una persona (lo usan el estado y el ranking)
create or replace function public.desafio_calc(p_id text, p_user uuid)
returns table (dias int, libros int, pelis int, invito boolean, pct int, coins int)
language sql stable security definer set search_path = public as $$
  with d as (select * from desafios where id = p_id),
  pa as (select * from desafio_participantes where desafio_id = p_id and user_id = p_user),
  it as (
    select count(*) filter (where i.kind in ('book', 'show'))::int l, count(*) filter (where i.kind = 'movie')::int m
    from items i, d, pa
    where i.user_id = p_user and not i.imported
      and i.created_at >= greatest(d.empieza, pa.anotado_at) and i.created_at < d.termina
  ),
  base as (
    select least(coalesce(array_length(pa.dias, 1), 0), 4) dd, least(coalesce(it.l, 0), 1) ll, least(coalesce(it.m, 0), 3) mm,
      pa.invitado is not null ii
    from pa left join it on true
  )
  select dd, ll, mm, ii,
    dd * 5 + ll * 25 + mm * 10 + (case when ii then 25 else 0 end),
    dd * 10 + ll * 50 + mm * 20 + (case when ii then 50 else 0 end)
      + (case when dd * 5 + ll * 25 + mm * 10 + (case when ii then 25 else 0 end) = 100 then 50 else 0 end)
  from base;
$$;

-- Estado del desafío actual para mí. Si estoy anotada: marca el día de hoy y me da los tecoins nuevos.
create or replace function public.desafio_actual()
returns jsonb language plpgsql security definer set search_path = public as $$
declare d desafios; pa desafio_participantes; c record; hoy date; delta int; dados int; bonus int; amigos jsonb; n int; mio jsonb; puesto int; puesto_de int;
begin
  if auth.uid() is null then return null; end if;
  select * into d from desafios
    where (quien_lo_ve = 'todos' or public.is_founder()) and now() >= abre and now() < termina + interval '1 day'
    order by empieza desc limit 1;
  if d.id is null then return null; end if;

  select * into pa from desafio_participantes where desafio_id = d.id and user_id = auth.uid();
  if pa.user_id is not null then
    if now() >= d.empieza and now() < d.termina then
      hoy := (now() at time zone 'America/Argentina/Buenos_Aires')::date;
      if not (hoy = any(pa.dias)) then
        update desafio_participantes set dias = array_append(dias, hoy) where desafio_id = d.id and user_id = auth.uid();
      end if;
    end if;
    select * into c from desafio_calc(d.id, auth.uid());
    select coins_dados into dados from desafio_participantes where desafio_id = d.id and user_id = auth.uid();
    delta := c.coins - dados;
    if delta > 0 then
      update profiles set bonus_coins = bonus_coins + delta where id = auth.uid();
      update desafio_participantes set coins_dados = c.coins where desafio_id = d.id and user_id = auth.uid();
    end if;
    if c.pct = 100 then
      update desafio_participantes set completado_at = coalesce(completado_at, now()) where desafio_id = d.id and user_id = auth.uid();
    end if;
    select * into pa from desafio_participantes where desafio_id = d.id and user_id = auth.uid();
    -- Puesto entre tus amigos (mismo orden que el ranking: %, quien terminó antes, quien se anotó antes)
    select count(*) filter (where true), max(pos) filter (where uid = auth.uid()) into puesto_de, puesto from (
      select q.user_id uid, row_number() over (order by c2.pct desc, q.completado_at asc nulls last, q.anotado_at) pos
      from desafio_participantes q cross join lateral desafio_calc(d.id, q.user_id) c2
      where q.desafio_id = d.id and (q.user_id = auth.uid() or exists (select 1 from friendships f where f.status = 'accepted'
        and ((f.requester = auth.uid() and f.addressee = q.user_id) or (f.addressee = auth.uid() and f.requester = q.user_id))))
    ) r;
    mio := jsonb_build_object('puesto', puesto, 'puesto_de', puesto_de,
      'anotado_at', pa.anotado_at, 'dias', to_jsonb(pa.dias), 'libros', c.libros, 'pelis', c.pelis, 'invito', c.invito,
      'pct', c.pct, 'coins', c.coins, 'completado_at', pa.completado_at);
  end if;

  select count(*) into n from desafio_participantes where desafio_id = d.id;
  select coalesce(jsonb_agg(x), '[]'::jsonb) into amigos from (
    select p.id, p.username, p.name, p.emoji, p.color, p.avatar_url
    from desafio_participantes q join profiles p on p.id = q.user_id
    join friendships f on f.status = 'accepted' and ((f.requester = auth.uid() and f.addressee = p.id) or (f.addressee = auth.uid() and f.requester = p.id))
    where q.desafio_id = d.id order by q.anotado_at limit 3
  ) x;
  select bonus_coins into bonus from profiles where id = auth.uid();

  return jsonb_build_object(
    'id', d.id, 'titulo', d.titulo, 'abre', d.abre, 'empieza', d.empieza, 'termina', d.termina, 'ahora', now(),
    'anotados', n, 'amigos', amigos, 'bonus_coins', bonus, 'mio', mio);
end;
$$;

create or replace function public.desafio_anotarme(p_id text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare d desafios;
begin
  select * into d from desafios where id = p_id;
  if d.id is null or not public.desafio_visible(p_id) or now() < d.abre or now() >= d.termina then return null; end if;
  insert into desafio_participantes (desafio_id, user_id) values (p_id, auth.uid()) on conflict do nothing;
  return public.desafio_actual();
end;
$$;

-- Ranking del desafío: amigos (y yo) o todos. Empates: primero quien terminó antes.
create or replace function public.desafio_ranking(p_id text, p_todos boolean default false)
returns table (id uuid, username text, name text, emoji text, color text, avatar_url text,
               primera_edicion boolean, insignia_visible boolean, pct int)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.name, p.emoji, p.color, p.avatar_url, p.primera_edicion, p.insignia_visible, c.pct
  from desafio_participantes q
  join profiles p on p.id = q.user_id
  cross join lateral public.desafio_calc(p_id, q.user_id) c
  where q.desafio_id = p_id and public.desafio_visible(p_id)
    and (q.user_id = auth.uid()
      or (p_todos and p.show_in_ranking)
      or (not p_todos and exists (select 1 from friendships f where f.status = 'accepted'
            and ((f.requester = auth.uid() and f.addressee = q.user_id) or (f.addressee = auth.uid() and f.requester = q.user_id)))))
  order by c.pct desc, q.completado_at asc nulls last, q.anotado_at
  limit 100;
$$;

grant execute on function public.desafio_visible(text) to authenticated;
grant execute on function public.desafio_actual() to authenticated;
grant execute on function public.desafio_anotarme(text) to authenticated;
grant execute on function public.desafio_ranking(text, boolean) to authenticated;
revoke execute on function public.desafio_calc(text, uuid) from public, anon;

-- Invitaciones: la primera persona que se suma con tu link mientras corre el desafío (y ya estás anotada) cuenta para el desafío
create or replace function public.desafio_invitacion()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  update desafio_participantes q set invitado = new.new_user
  from desafios d
  where d.id = q.desafio_id and q.user_id = new.inviter and q.invitado is null
    and new.created_at >= greatest(d.empieza, q.anotado_at) and new.created_at < d.termina;
  return new;
end;
$$;
drop trigger if exists desafio_invitacion_on_referral on public.referrals;
create trigger desafio_invitacion_on_referral after insert on public.referrals for each row execute function public.desafio_invitacion();

-- Premio por invitar (de 10_referidos), con un cambio: si esa persona ya contó para un desafío, quien invitó no recibe los 30
-- (ya se lleva los 50 del desafío). Quien llegó sigue recibiendo sus 20.
create or replace function public.reward_referral()
returns trigger language plpgsql security definer set search_path = public as $$
declare r referrals;
begin
  select * into r from referrals where new_user = new.user_id and not rewarded;
  if r.new_user is not null then
    update referrals set rewarded = true where new_user = r.new_user;
    if not exists (select 1 from desafio_participantes where user_id = r.inviter and invitado = r.new_user) then
      update profiles set bonus_coins = bonus_coins + 30 where id = r.inviter;
    end if;
    update profiles set bonus_coins = bonus_coins + 20 where id = r.new_user;
  end if;
  return new;
end;
$$;
