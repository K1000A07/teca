-- 29: de dónde viene cada persona (panel › Usuarios y Resumen)
-- Suma a admin_users el origen: link de regalo, invitación personal (/r/usuario),
-- appteca.com.ar, app instalada o directo. Las invitaciones de antes también aparecen.
-- Se puede correr más de una vez.
drop function if exists public.admin_users();
create or replace function public.admin_users()
returns table (id uuid, email text, username text, name text, emoji text, color text, avatar_url text,
               signed_up timestamptz, last_seen timestamptz, titles bigint, books bigint, movies bigint, shows bigint,
               coins bigint, friends bigint, gift_code text, last_title_at timestamptz,
               is_founder boolean, admin_perms text[],
               origin text, origin_detail text, origin_web text)
language sql stable security definer set search_path = public as $$
  select u.id, u.email::text, p.username, p.name, p.emoji, p.color, p.avatar_url,
    u.created_at, u.last_sign_in_at,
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
    nullif(u.raw_user_meta_data->>'origen_web', '')
  from auth.users u left join profiles p on p.id = u.id
  where public.has_perm('usuarios')
  order by u.created_at desc;
$$;
grant execute on function public.admin_users() to authenticated;
