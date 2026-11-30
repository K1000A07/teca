-- Los títulos importados que no traen fecha de visto/leído entran en el año en curso (se ven en la teca)
-- pero NO suman al ranking: si no, una lista grande de Letterboxd sin fechas dejaba a quien la subió primero.
-- Se puede correr más de una vez.

alter table public.items add column if not exists sin_fecha boolean not null default false;

-- Lo ya importado sin fecha quedó con 1/1 del año en curso: se marca
update public.items set sin_fecha = true
where imported and not sin_fecha and finished_at = make_date(extract(year from now())::int, 1, 1);

drop function if exists public.ranking(date);
create function public.ranking(since date default null)
returns table (id uuid, username text, name text, emoji text, color text, avatar_url text,
               books bigint, movies bigint, shows bigint, total bigint,
               primera_edicion boolean, insignia_visible boolean)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.name, p.emoji, p.color, p.avatar_url,
    count(*) filter (where i.kind = 'book'),
    count(*) filter (where i.kind = 'movie'),
    count(*) filter (where i.kind = 'show'),
    count(i.id),
    p.primera_edicion, p.insignia_visible
  from profiles p
  left join items i on i.user_id = p.id and not i.sin_fecha and (since is null or i.finished_at >= since)
  where p.show_in_ranking or p.id = auth.uid()
  group by p.id
  order by count(i.id) desc, p.created_at
  limit 100;
$$;
grant execute on function public.ranking(date) to authenticated;
