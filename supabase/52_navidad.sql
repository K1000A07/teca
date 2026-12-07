-- 52 · Navidad: decos navideñas, luces en los estantes (solo en la app) y marcos de perfil
-- Corré este archivo entero en el SQL Editor de Supabase. Se puede correr más de una vez.
-- Necesita haber corrido antes el 11 (decoraciones), el 07 (coin_spends) y el 31 (primera edición).

-- Hasta cuándo se canjea lo navideño: 1 de enero de 2027 a las 00:00 de Argentina.
-- Lo que se canjeó antes queda para siempre (decos en el estante, marcos en el perfil).
create or replace function public.navidad_hasta()
returns timestamptz language sql immutable as $$ select timestamptz '2027-01-01 00:00:00-03' $$;

-- ===== Decos navideñas =====
-- Precio de cada deco: las de siempre (igual que en el 11) + las navideñas
create or replace function public.deco_price(p_kind text)
returns int language sql immutable as $$
  select case p_kind
    when 'plantita' then 30
    when 'plantas/serpiente' then 30
    when 'plantas/potus' then 30
    when 'plantas/cactus' then 30
    when 'plantas/olivo' then 30
    when 'plantas/goma' then 30
    when 'plantas/tulipan' then 30
    when 'plantas/suculenta' then 30
    when 'velas/ondulada' then 30
    when 'velas/columna' then 30
    when 'velas/retorcida' then 30
    when 'velas/burbujas' then 30
    when 'velas/arco' then 30
    when 'velas/frasco' then 30
    when 'velas/alta' then 30
    when 'velas/trio' then 30
    when 'gatos/durmiendo' then 70
    when 'gatos/sentado' then 70
    when 'gatos/espalda' then 70
    when 'gatos/estirado' then 70
    when 'gatos/asomado' then 70
    when 'gatos/pan' then 70
    when 'gatos/jugando' then 70
    when 'gatos/atigrado' then 70
    when 'tazas/lunares' then 40
    when 'tazas/rayas' then 40
    when 'tazas/corazones' then 40
    when 'tazas/flores' then 40
    when 'tazas/estrellas' then 40
    when 'tazas/olas' then 40
    when 'taza' then 40
    when 'tazas/platito' then 40
    when 'cartelera' then 50
    when 'objetos/globo' then 50
    when 'objetos/pajaro' then 50
    when 'objetos/florero' then 50
    when 'objetos/arcoiris' then 50
    when 'objetos/reloj' then 50
    when 'objetos/mano' then 50
    when 'objetos/difusor' then 50
    when 'objetos/lampara' then 80
    when 'lampara' then 80
    when 'portarretrato' then 60
    when 'cuadros/hoja' then 60
    when 'cuadros/figura' then 60
    when 'cuadros/espejo' then 60
    when 'cuadros/ondulado' then 60
    when 'estante_blanco' then 100
    when 'estante_celeste' then 150
    when 'navidad/arbolito' then 60
    when 'navidad/papanoel' then 80
    when 'navidad/regalos' then 50
    when 'navidad/vela' then 40
    when 'navidad/reno' then 70
    when 'navidad/boladenieve' then 60
    when 'navidad/medias' then 50
    when 'navidad/jengibre' then 30
    when 'navidad/gato' then 70
    when 'navidad/pandulce' then 40
    when 'navidad/sidra' then 50
    when 'navidad/chocolate' then 40
  end;
$$;

create or replace function public.buy_deco(p_kind text)
returns public.user_decos language plpgsql security definer set search_path = public as $$
declare price int := public.deco_price(p_kind); row public.user_decos;
begin
  if price is null then raise exception 'Esa decoración no existe'; end if;
  if p_kind like 'navidad/%' and now() >= public.navidad_hasta() then raise exception 'Las decos de Navidad ya no se canjean'; end if;
  if p_kind like 'estante_%' and exists (select 1 from user_decos where user_id = auth.uid() and kind = p_kind) then
    raise exception 'Ya tenés ese estante';
  end if;
  if public.coins_balance(auth.uid()) < price then raise exception 'No te alcanzan los tecoins'; end if;
  insert into user_decos (user_id, kind, price) values (auth.uid(), p_kind, price) returning * into row;
  return row;
end;
$$;
grant execute on function public.buy_deco(text) to authenticated;

-- ===== Marcos de perfil =====
-- profiles.marco: el marco que se ve alrededor de la foto (null = sin marco).
-- El de caramelo es de regalo. Los demás se canjean: el canje queda en coin_spends con motivo 'marco:<nombre>'.
alter table public.profiles add column if not exists marco text;
alter table public.profiles drop constraint if exists profiles_marco_check;
alter table public.profiles add constraint profiles_marco_check
  check (marco is null or marco in ('caramelo', 'muerdago', 'luces', 'corona', 'gorrito', 'nieve'));
grant update (marco) on public.profiles to authenticated;

create or replace function public.marco_precio(p_marco text)
returns int language sql immutable as $$
  select case p_marco when 'caramelo' then 0 when 'muerdago' then 50 when 'luces' then 50
    when 'corona' then 50 when 'gorrito' then 50 when 'nieve' then 50 end;
$$;

-- Solo se puede usar un marco propio (o el de regalo)
create or replace function public.check_marco()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.marco is null or new.marco is not distinct from old.marco then return new; end if;
  if public.marco_precio(new.marco) is null then raise exception 'Ese marco no existe'; end if;
  if public.marco_precio(new.marco) > 0 and not exists (
    select 1 from coin_spends where user_id = new.id and reason = 'marco:' || new.marco
  ) then raise exception 'Ese marco todavía no es tuyo'; end if;
  return new;
end;
$$;
drop trigger if exists profiles_check_marco on public.profiles;
create trigger profiles_check_marco before update of marco on public.profiles
  for each row execute function public.check_marco();

-- Canjear un marco: descuenta los tecoins y te lo pone
create or replace function public.canjear_marco(p_marco text)
returns int language plpgsql security definer set search_path = public as $$
declare precio int := public.marco_precio(p_marco);
begin
  if precio is null or precio = 0 then raise exception 'Ese marco no se canjea'; end if;
  if now() >= public.navidad_hasta() then raise exception 'Los marcos de Navidad ya no se canjean'; end if;
  if exists (select 1 from coin_spends where user_id = auth.uid() and reason = 'marco:' || p_marco) then
    raise exception 'Ya tenés ese marco';
  end if;
  if public.coins_balance(auth.uid()) < precio then raise exception 'No te alcanzan los tecoins'; end if;
  insert into coin_spends (user_id, amount, reason) values (auth.uid(), precio, 'marco:' || p_marco);
  update profiles set marco = p_marco, insignia_visible = false where id = auth.uid();
  return precio;
end;
$$;
grant execute on function public.canjear_marco(text) to authenticated;
