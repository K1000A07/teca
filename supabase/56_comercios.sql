-- 56 · Comercios: solicitudes del formulario de appteca.com.ar/comercios
-- El formulario no necesita cuenta: manda los datos a api/contacto.js?tipo=comercio, que llama a comercio_solicitar()
-- y avisa por mail. Las solicitudes se ven en panel › Comercios (permiso nuevo "comercios"; la fundadora lo tiene siempre).
-- Pegar en Supabase › SQL Editor › New query › Run. Se puede correr más de una vez.

create table if not exists public.comercio_solicitudes (
  id uuid primary key default gen_random_uuid(),
  created_at timestamptz not null default now(),
  comercio text not null,
  rubro text not null default '',
  donde text not null default '',
  instagram text not null default '',
  nombre text not null,
  whatsapp text not null,
  email text not null,
  idea text not null default '',
  status text not null default 'nueva' check (status in ('nueva', 'contactada', 'charla', 'activa', 'descartada')),
  notas text not null default '',
  condiciones_aceptadas_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists comercio_solicitudes_fecha on public.comercio_solicitudes (created_at desc);

alter table public.comercio_solicitudes enable row level security;
drop policy if exists "equipo ve solicitudes de comercios" on public.comercio_solicitudes;
create policy "equipo ve solicitudes de comercios" on public.comercio_solicitudes for select to authenticated
  using (public.has_perm('comercios'));
drop policy if exists "equipo actualiza solicitudes de comercios" on public.comercio_solicitudes;
create policy "equipo actualiza solicitudes de comercios" on public.comercio_solicitudes for update to authenticated
  using (public.has_perm('comercios')) with check (public.has_perm('comercios'));
drop policy if exists "equipo borra solicitudes de comercios" on public.comercio_solicitudes;
create policy "equipo borra solicitudes de comercios" on public.comercio_solicitudes for delete to authenticated
  using (public.has_perm('comercios'));
grant select, update, delete on public.comercio_solicitudes to authenticated;

create or replace function public.comercio_solicitudes_touch()
returns trigger language plpgsql as $$ begin new.updated_at := now(); return new; end $$;
drop trigger if exists comercio_solicitudes_touch on public.comercio_solicitudes;
create trigger comercio_solicitudes_touch before update on public.comercio_solicitudes
  for each row execute function public.comercio_solicitudes_touch();

-- Alta desde el formulario (sin sesión). Valida y frena el spam: hasta 3 por mail por día y 30 en total por hora.
create or replace function public.comercio_solicitar(
  p_comercio text, p_rubro text, p_donde text, p_instagram text,
  p_nombre text, p_whatsapp text, p_email text, p_idea text)
returns uuid language plpgsql security definer set search_path = public as $$
declare nuevo uuid; mail text := lower(trim(coalesce(p_email, '')));
begin
  if char_length(trim(coalesce(p_comercio, ''))) < 2 then raise exception 'Falta el nombre del comercio'; end if;
  if char_length(trim(coalesce(p_nombre, ''))) < 2 then raise exception 'Falta tu nombre'; end if;
  if char_length(regexp_replace(coalesce(p_whatsapp, ''), '\D', '', 'g')) < 8 then raise exception 'Revisá el WhatsApp'; end if;
  if mail !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Revisá el mail'; end if;
  if (select count(*) from comercio_solicitudes where lower(email) = mail and created_at > now() - interval '1 day') >= 3 then
    raise exception 'Ya recibimos tu solicitud. Te vamos a escribir.';
  end if;
  if (select count(*) from comercio_solicitudes where created_at > now() - interval '1 hour') >= 30 then
    raise exception 'Hay muchas solicitudes ahora. Probá en un rato.';
  end if;
  insert into comercio_solicitudes (comercio, rubro, donde, instagram, nombre, whatsapp, email, idea)
  values (left(trim(p_comercio), 120), left(trim(coalesce(p_rubro, '')), 40), left(trim(coalesce(p_donde, '')), 160),
          left(trim(coalesce(p_instagram, '')), 80), left(trim(p_nombre), 120), left(trim(p_whatsapp), 40), left(mail, 160),
          left(trim(coalesce(p_idea, '')), 600))
  returning id into nuevo;
  return nuevo;
end $$;
revoke all on function public.comercio_solicitar(text, text, text, text, text, text, text, text) from public;
grant execute on function public.comercio_solicitar(text, text, text, text, text, text, text, text) to anon, authenticated;

-- Que la API de Supabase vea la función nueva enseguida
notify pgrst, 'reload schema';
