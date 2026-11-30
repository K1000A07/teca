-- 33: avisos automáticos con reglas + medición de celu y avisos por persona
-- Corré este archivo entero en el SQL Editor de Supabase. Se puede correr más de una vez.
-- Después hay que cargar la clave del reloj (ver el final de este archivo).

-- ===== Celu, app instalada y estado de los avisos de cada persona =====
alter table public.profiles add column if not exists device text;
alter table public.profiles add column if not exists installed boolean;
alter table public.profiles add column if not exists push_state text;
alter table public.profiles add column if not exists last_seen_at timestamptz;

-- La app lo manda cada vez que se abre
create or replace function public.set_device(p_device text, p_installed boolean, p_push text)
returns void language plpgsql security definer set search_path = public as $$
begin
  update profiles set
    device = case when p_device in ('ios','android','desktop') then p_device else device end,
    installed = coalesce(p_installed, installed),
    push_state = case when p_push in ('on','default','denied','unsupported') then p_push else push_state end,
    last_seen_at = now()
  where id = auth.uid();
end;
$$;
grant execute on function public.set_device(text, boolean, text) to authenticated;

-- De dónde vino cada cuenta (la misma lógica que 29_origen)
create or replace function public.user_origin(uid uuid)
returns text language sql stable security definer set search_path = public as $$
  select case
    when exists (select 1 from redemptions r where r.user_id = uid) then 'regalo'
    when exists (select 1 from referrals f where f.new_user = uid) then 'invitacion'
    when coalesce(u.raw_user_meta_data->>'gift', '') <> '' then 'regalo'
    when coalesce(u.raw_user_meta_data->>'ref', '') <> '' then 'invitacion'
    else nullif(u.raw_user_meta_data->>'origen', '')
  end
  from auth.users u where u.id = uid;
$$;
revoke execute on function public.user_origin(uuid) from public, anon, authenticated;

-- ===== Reglas =====
create table if not exists public.push_rules (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Regla nueva',
  enabled boolean not null default false,
  trigger text not null default 'alta' check (trigger in ('alta','inactivo','fecha')),
  delay_minutes int not null default 60 check (delay_minutes >= 0),
  send_at timestamptz,
  audience jsonb not null default '{}',
  title text not null default '' check (char_length(title) <= 80),
  body text not null default '' check (char_length(body) <= 200),
  url text not null default '/app',
  nota text,
  created_at timestamptz not null default now()
);
alter table public.push_rules enable row level security;
drop policy if exists "equipo maneja reglas" on public.push_rules;
create policy "equipo maneja reglas" on public.push_rules for all to authenticated
  using (public.has_perm('avisos')) with check (public.has_perm('avisos'));
grant select, insert, update, delete on public.push_rules to authenticated;

create table if not exists public.push_rule_sends (
  rule_id uuid not null references public.push_rules on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (rule_id, user_id)
);
alter table public.push_rule_sends enable row level security;

-- ¿Esta persona entra en el "a quién" de la regla?
-- audience: { origen: [...], celu: ['ios_app','ios_web','android','desktop'], titulos_min, titulos_max, amigos: 'con'|'sin' }
create or replace function public.audience_ok(a jsonb, uid uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select
    (coalesce(jsonb_array_length(a->'origen'), 0) = 0
      or coalesce(public.user_origin(uid), 'none') in (select jsonb_array_elements_text(a->'origen')))
    and (coalesce(jsonb_array_length(a->'celu'), 0) = 0
      or (select case p.device when 'ios' then case when p.installed then 'ios_app' else 'ios_web' end
                               when 'android' then 'android' when 'desktop' then 'desktop' end
          from profiles p where p.id = uid) in (select jsonb_array_elements_text(a->'celu')))
    and (a->>'titulos_min' is null or (select count(*) from items i where i.user_id = uid) >= (a->>'titulos_min')::int)
    and (a->>'titulos_max' is null or (select count(*) from items i where i.user_id = uid) < (a->>'titulos_max')::int)
    and (coalesce(a->>'amigos', '') = ''
      or (a->>'amigos' = 'con') = exists (select 1 from friendships f where f.status = 'accepted' and uid in (f.requester, f.addressee)));
$$;
revoke execute on function public.audience_ok(jsonb, uuid) from public, anon, authenticated;

-- A quién le toca ahora cada regla prendida (solo personas con avisos activados)
create or replace function public.push_rules_due()
returns table (rule_id uuid, user_id uuid)
language sql stable security definer set search_path = public as $$
  select r.id, p.id
  from push_rules r
  cross join profiles p
  join auth.users u on u.id = p.id
  where r.enabled and r.nota is null and r.title <> ''
    and exists (select 1 from push_subscriptions ps where ps.user_id = p.id)
    and case r.trigger
      -- X tiempo después de crear la cuenta; si todavía no tenía avisos, le llega cuando los active (hasta 3 días)
      when 'alta' then u.created_at + make_interval(mins => r.delay_minutes) <= now()
        and u.created_at + make_interval(mins => r.delay_minutes) + interval '3 days' > now()
        and not exists (select 1 from push_rule_sends s where s.rule_id = r.id and s.user_id = p.id)
      -- X tiempo sin entrar; se repite solo si volvió a entrar y volvió a dejar
      when 'inactivo' then coalesce(p.last_seen_at, p.last_visit, u.created_at) <= now() - make_interval(mins => r.delay_minutes)
        and not exists (select 1 from push_rule_sends s where s.rule_id = r.id and s.user_id = p.id
                        and s.sent_at > coalesce(p.last_seen_at, p.last_visit, u.created_at))
      -- Día y hora fijos (sale en la primera revisión después de esa hora)
      when 'fecha' then r.send_at is not null and r.send_at <= now() and r.send_at + interval '1 hour' > now()
        and not exists (select 1 from push_rule_sends s where s.rule_id = r.id and s.user_id = p.id)
      else false
    end
    and public.audience_ok(r.audience, p.id);
$$;
revoke execute on function public.push_rules_due() from public, anon, authenticated;

-- Para el panel: cuántas veces salió cada regla
create or replace function public.push_rule_stats()
returns table (rule_id uuid, sent bigint, last_sent timestamptz)
language sql stable security definer set search_path = public as $$
  select s.rule_id, count(*), max(s.sent_at) from push_rule_sends s
  where public.has_perm('avisos') group by s.rule_id;
$$;
grant execute on function public.push_rule_stats() to authenticated;

-- Para el panel: a cuántas personas les corresponde hoy el "a quién" (sin mirar el cuándo)
create or replace function public.push_rule_preview(a jsonb)
returns table (matches bigint, with_push bigint)
language sql stable security definer set search_path = public as $$
  select count(*), count(*) filter (where exists (select 1 from push_subscriptions ps where ps.user_id = p.id))
  from profiles p where public.has_perm('avisos') and public.audience_ok(a, p.id);
$$;
grant execute on function public.push_rule_preview(jsonb) to authenticated;

-- ===== Clave del reloj (la cargás vos, ver el final) =====
create table if not exists public.private_settings (k text primary key, v text not null);
alter table public.private_settings enable row level security;
revoke all on public.private_settings from anon, authenticated;

-- Vercel avisa los celus que ya no existen para sacarlos de la lista
create or replace function public.cron_push_remove(p_secret text, p_endpoint text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_secret is null or p_secret <> (select v from private_settings where k = 'cron') then return; end if;
  delete from push_subscriptions where endpoint = p_endpoint;
end;
$$;
grant execute on function public.cron_push_remove(text, text) to anon, authenticated;

-- ===== Lo que corre cada 15 minutos =====
create extension if not exists pg_net with schema extensions;
create extension if not exists pg_cron with schema pg_catalog;

create or replace function public.run_push_rules()
returns int language plpgsql security definer set search_path = public, extensions as $$
declare secret text; payload jsonb; n int;
begin
  select v into secret from private_settings where k = 'cron';
  if secret is null then return 0; end if;
  create temp table if not exists _due (rule_id uuid, user_id uuid) on commit drop;
  delete from _due;
  insert into _due select * from public.push_rules_due();
  select count(*) into n from _due;
  if n = 0 then return 0; end if;
  insert into push_rule_sends (rule_id, user_id) select rule_id, user_id from _due
    on conflict (rule_id, user_id) do update set sent_at = now();
  select jsonb_agg(jsonb_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth,
                                      'title', r.title, 'body', r.body, 'url', r.url))
    into payload
    from _due d join push_rules r on r.id = d.rule_id join push_subscriptions ps on ps.user_id = d.user_id;
  perform net.http_post(
    url := 'https://appteca.com.ar/api/push-auto',
    body := jsonb_build_object('items', payload),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
    timeout_milliseconds := 30000
  );
  return n;
end;
$$;
revoke execute on function public.run_push_rules() from public, anon, authenticated;

select cron.unschedule('teca-avisos') where exists (select 1 from cron.job where jobname = 'teca-avisos');
select cron.schedule('teca-avisos', '*/15 * * * *', 'select public.run_push_rules()');

-- ===== Panel › Usuarios: celu y avisos =====
drop function if exists public.admin_users();
create or replace function public.admin_users()
returns table (id uuid, email text, username text, name text, emoji text, color text, avatar_url text,
               signed_up timestamptz, last_seen timestamptz, titles bigint, books bigint, movies bigint, shows bigint,
               coins bigint, friends bigint, gift_code text, last_title_at timestamptz,
               is_founder boolean, admin_perms text[],
               origin text, origin_detail text, origin_web text,
               device text, installed boolean, push_state text, has_push boolean)
language sql stable security definer set search_path = public as $$
  select u.id, u.email::text, p.username, p.name, p.emoji, p.color, p.avatar_url,
    u.created_at, coalesce(p.last_seen_at, u.last_sign_in_at),
    (select count(*) from items i where i.user_id = u.id),
    (select count(*) from items i where i.user_id = u.id and i.kind = 'book'),
    (select count(*) from items i where i.user_id = u.id and i.kind = 'movie'),
    (select count(*) from items i where i.user_id = u.id and i.kind = 'show'),
    coalesce((select sum(coins) from items i where i.user_id = u.id), 0) + coalesce(p.bonus_coins, 0),
    (select count(*) from friendships f where f.status = 'accepted' and u.id in (f.requester, f.addressee)),
    (select r.code from redemptions r where r.user_id = u.id),
    (select max(created_at) from items i where i.user_id = u.id),
    coalesce(p.is_founder, false),
    (select a.perms from admin_access a where a.user_id = u.id),
    case
      when exists (select 1 from redemptions r where r.user_id = u.id) then 'regalo'
      when exists (select 1 from referrals f where f.new_user = u.id) then 'invitacion'
      when coalesce(u.raw_user_meta_data->>'gift', '') <> '' then 'regalo'
      when coalesce(u.raw_user_meta_data->>'ref', '') <> '' then 'invitacion'
      else nullif(u.raw_user_meta_data->>'origen', '')
    end,
    coalesce(
      (select r.code from redemptions r where r.user_id = u.id),
      (select ip.username from referrals f join profiles ip on ip.id = f.inviter where f.new_user = u.id),
      nullif(u.raw_user_meta_data->>'gift', ''),
      nullif(u.raw_user_meta_data->>'ref', ''),
      nullif(u.raw_user_meta_data->>'origen_codigo', '')
    ),
    nullif(u.raw_user_meta_data->>'origen_web', ''),
    p.device, p.installed, p.push_state,
    exists (select 1 from push_subscriptions ps where ps.user_id = u.id)
  from auth.users u left join profiles p on p.id = u.id
  where public.has_perm('usuarios')
  order by u.created_at desc;
$$;
grant execute on function public.admin_users() to authenticated;

-- ===== Reglas de arranque (apagadas, para revisar) =====
insert into public.push_rules (id, name, enabled, trigger, delay_minutes, audience, title, body, url)
values ('00000000-0000-0000-0000-0000000000a1', 'Primer título', false, 'alta', 1440, '{"titulos_max": 1}',
        'Tu estante te está esperando', 'Cargá lo último que leíste o viste y arrancá tu teca.', '/app')
on conflict (id) do nothing;
insert into public.push_rules (id, name, enabled, trigger, delay_minutes, audience, title, body, url, nota)
values ('00000000-0000-0000-0000-0000000000a2', 'Importar Letterboxd', false, 'alta', 60, '{}',
        'Traé tus pelis de Letterboxd', 'Importalas en un toque y armá tu filmoteca de una.', '/app?tab=me', 'Espera el import')
on conflict (id) do nothing;

-- ===== Clave del reloj =====
-- Inventá una clave larga (letras y números, sin espacios), cargala en Vercel como CRON_SECRET
-- y corré esto aparte, UNA vez, reemplazando TU_CLAVE (no la guardes en ningún archivo):
--   insert into public.private_settings (k, v) values ('cron', 'TU_CLAVE')
--   on conflict (k) do update set v = excluded.v;
