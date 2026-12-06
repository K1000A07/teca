-- 48 · Lista de amigos visible (6/12/2026)
-- Devuelve los ids de los amigos de una persona.
-- Tu lista la ves siempre. La de otra persona: si su teca es pública, cualquiera;
-- si es privada, solo sus amigos. Si no se puede ver, no devuelve nada.
-- Se puede correr más de una vez.

create or replace function public.amigos_de(p_user uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select case when f.requester = p_user then f.addressee else f.requester end
  from friendships f
  where f.status = 'accepted'
    and p_user in (f.requester, f.addressee)
    and (p_user = auth.uid() or public.is_friend(auth.uid(), p_user) or public.is_public(p_user));
$$;

revoke execute on function public.amigos_de(uuid) from public, anon;
grant execute on function public.amigos_de(uuid) to authenticated;
