-- 53 · Marcos de perfil en los rankings
-- El ranking general (y el podio) y el ranking del desafío ahora devuelven el marco de cada persona,
-- así la foto se ve con su marco, igual que en el perfil. Necesita el 52 (Navidad) corrido antes.
-- Se puede correr más de una vez.

drop function if exists public.ranking(date);
create function public.ranking(since date default null)
returns table (id uuid, username text, name text, emoji text, color text, avatar_url text,
               books bigint, movies bigint, shows bigint, total bigint,
               primera_edicion boolean, insignia_visible boolean, marco text)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.name, p.emoji, p.color, p.avatar_url,
    count(*) filter (where i.kind = 'book'),
    count(*) filter (where i.kind = 'movie'),
    count(*) filter (where i.kind = 'show'),
    count(i.id),
    p.primera_edicion, p.insignia_visible, p.marco
  from profiles p
  left join items i on i.user_id = p.id and not i.sin_fecha and (since is null or i.finished_at >= since)
    and (i.estreno_ar is null or i.estreno_ar <= (now() at time zone 'America/Buenos_Aires')::date)
  where p.show_in_ranking or p.id = auth.uid()
  group by p.id
  order by count(i.id) desc, p.created_at
  limit 1000;
$$;
grant execute on function public.ranking(date) to authenticated;

drop function if exists public.desafio_ranking(text, boolean);
create function public.desafio_ranking(p_id text, p_todos boolean default false)
returns table (id uuid, username text, name text, emoji text, color text, avatar_url text,
               primera_edicion boolean, insignia_visible boolean, pct int, marco text)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.name, p.emoji, p.color, p.avatar_url, p.primera_edicion, p.insignia_visible, c.pct, p.marco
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
grant execute on function public.desafio_ranking(text, boolean) to authenticated;
