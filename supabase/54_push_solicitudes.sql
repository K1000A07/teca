-- 54 · Push cuando alguien te manda una solicitud de amistad
-- Regla nueva en Panel › Notificaciones › Automáticas: "Recibe una solicitud de amistad",
-- prendida y con título y texto editables ({nombre} = quien manda la solicitud).
-- La manda api/notify-save.js apenas se crea la solicitud (no espera al reloj de 15 minutos).
-- Cada persona la puede apagar desde Ajustes › La app (profiles.aviso_solicitudes).
-- Máximo una push por par de personas cada 24 h (si cancela y vuelve a mandar, no se repite).
-- La solicitud aparece en Novedades como siempre, con o sin push.
-- Se puede correr más de una vez.

-- ===== Disparador nuevo en las reglas =====
alter table public.push_rules drop constraint if exists push_rules_trigger_check;
alter table public.push_rules add constraint push_rules_trigger_check
  check (trigger in ('alta','inactivo','fecha','podio_sube','podio_baja','solicitud'));

-- ===== La regla, prendida por defecto (solo se crea si no existe) =====
insert into public.push_rules (name, enabled, trigger, delay_minutes, title, body, url)
select 'Solicitud de amistad', true, 'solicitud', 0,
  '{nombre} quiere ser tu amigo', 'Aceptalo y mirá qué anda leyendo y mirando.', '/app?tab=news'
where not exists (select 1 from public.push_rules where trigger = 'solicitud');

-- ===== Interruptor de cada persona =====
alter table public.profiles add column if not exists aviso_solicitudes boolean not null default true;

-- ===== Registro para no repetir =====
create table if not exists public.solicitud_push_sends (
  requester uuid not null references public.profiles on delete cascade,
  addressee uuid not null references public.profiles on delete cascade,
  sent_at timestamptz not null default now(),
  primary key (requester, addressee)
);
alter table public.solicitud_push_sends enable row level security;

-- ===== A qué celus mandar la push (la llama quien acaba de mandar la solicitud) =====
create or replace function public.solicitud_push_targets(p_to uuid)
returns table (endpoint text, p256dh text, auth text, title text, body text, url text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  me uuid := auth.uid();
  r public.push_rules;
  nom text;
begin
  if me is null or p_to is null then return; end if;
  -- Tiene que haber una solicitud recién creada por quien llama
  if not exists (select 1 from friendships f where f.requester = me and f.addressee = p_to
                 and f.status = 'pending' and f.created_at > now() - interval '2 minutes') then return; end if;
  -- La persona no la apagó
  if not exists (select 1 from profiles p where p.id = p_to and p.aviso_solicitudes) then return; end if;
  -- La regla está prendida
  select * into r from push_rules pr
    where pr.trigger = 'solicitud' and pr.enabled and pr.nota is null and pr.title <> ''
    order by pr.created_at limit 1;
  if r.id is null or not public.audience_ok(r.audience, p_to) then return; end if;
  -- Tiene avisos activados
  if not exists (select 1 from push_subscriptions ps where ps.user_id = p_to) then return; end if;
  -- Una por par de personas cada 24 h
  if exists (select 1 from solicitud_push_sends s where s.requester = me and s.addressee = p_to
             and s.sent_at > now() - interval '24 hours') then return; end if;

  insert into solicitud_push_sends (requester, addressee) values (me, p_to)
    on conflict (requester, addressee) do update set sent_at = now();
  insert into push_rule_sends (rule_id, user_id) values (r.id, p_to)
    on conflict (rule_id, user_id) do update set sent_at = now();

  select coalesce(nullif(split_part(trim(p.name), ' ', 1), ''), p.username, '') into nom from profiles p where p.id = me;
  return query
    select ps.endpoint, ps.p256dh, ps.auth,
      replace(r.title, '{nombre}', nom), replace(r.body, '{nombre}', nom), r.url
    from push_subscriptions ps where ps.user_id = p_to;
end;
$$;
revoke execute on function public.solicitud_push_targets(uuid) from public, anon;
grant execute on function public.solicitud_push_targets(uuid) to authenticated;
