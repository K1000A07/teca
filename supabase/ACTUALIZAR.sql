-- TODO EN UNO · del 11 al 45, el 52 (Navidad), el 53 (marcos en el ranking) y el 54 (push de solicitudes de amistad), al final: decoraciones, catálogo, panel, origen de cada cuenta, avisos automáticos, importar, ranking, podio, publicidad, medición de desafíos y Navidad
-- Se puede correr aunque ya hayas corrido alguno de estos antes. El 40 (desafíos) va aparte: está en supabase/40_desafios.sql.
-- Después del 33 hay que cargar una sola vez la clave del reloj de avisos (ver "Clave del reloj" más abajo).

-- ===== 11_decoraciones =====
-- 11 · Librería completa de decoraciones (plantas, velas, gatos, tazas, objetos, cuadros)
-- Corré este archivo entero en el SQL Editor de Supabase.

-- Ahora hay muchas decos: el precio de cada una dice cuáles existen
alter table public.user_decos drop constraint if exists user_decos_kind_check;
alter table public.user_decos add column if not exists stacked boolean not null default false;
alter table public.user_decos add column if not exists text text;
alter table public.user_decos drop constraint if exists user_decos_text_len;
alter table public.user_decos add constraint user_decos_text_len check (text is null or char_length(text) <= 80);
grant update (photo_url, teca, position, stacked, text) on public.user_decos to authenticated;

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
  end;
$$;

-- Todas las plantas se marchitan y se riegan, no solo la plantita
create or replace function public.touch_visit()
returns timestamptz language plpgsql security definer set search_path = public as $$
declare lv timestamptz;
begin
  select last_visit into lv from profiles where id = auth.uid();
  if lv is null or now() - lv < interval '7 days' then
    update profiles set last_visit = now() where id = auth.uid();
    update user_decos set watered_at = now()
      where user_id = auth.uid() and kind in ('plantita', 'plantas/serpiente', 'plantas/potus', 'plantas/cactus', 'plantas/olivo', 'plantas/goma', 'plantas/tulipan', 'plantas/suculenta') and now() - watered_at < interval '14 days';
    return now();
  end if;
  return lv;
end;
$$;

create or replace function public.water_plant(p_id uuid)
returns int language plpgsql security definer set search_path = public as $$
begin
  if not exists (select 1 from user_decos where id = p_id and user_id = auth.uid() and kind in ('plantita', 'plantas/serpiente', 'plantas/potus', 'plantas/cactus', 'plantas/olivo', 'plantas/goma', 'plantas/tulipan', 'plantas/suculenta')) then raise exception 'No es tu plantita'; end if;
  if public.coins_balance(auth.uid()) < 10 then raise exception 'No te alcanzan los tecoins'; end if;
  insert into coin_spends (user_id, amount, reason) values (auth.uid(), 10, 'regar');
  update user_decos set watered_at = now() where id = p_id;
  return 10;
end;
$$;

-- ===== 12_lugar_libre =====
-- 12 · Acomodar libre: cada título y deco guarda en qué estante y en qué lugar va
alter table public.items add column if not exists shelf_row int;
alter table public.items add column if not exists shelf_x double precision;
alter table public.user_decos add column if not exists shelf_row int;
alter table public.user_decos add column if not exists shelf_x double precision;
grant update (photo_url, teca, position, stacked, text, shelf_row, shelf_x) on public.user_decos to authenticated;

-- ===== 13_catalogo_libros =====
-- 13 · Catálogo de teca: los libros que ya cargó alguien aparecen primero en la búsqueda.
-- Devuelve solo título, autor, año, páginas, tapa y géneros. Nunca quién lo cargó.
create or replace function public.teca_norm(t text) returns text language sql immutable as $$
  select trim(regexp_replace(translate(lower(coalesce(t, '')), 'áàäâéèëêíìïîóòöôúùüûñç', 'aaaaeeeeiiiioooouuuunc'), '[^a-z0-9 ]', ' ', 'g'));
$$;

create or replace function public.catalog_books(p_q text, p_author text)
returns table (title text, creator text, year int, pages int, cover_url text, genre text)
language sql stable security definer set search_path = public as $$
  select title, creator, year, pages, cover_url, genre from (
    select distinct on (teca_norm(i.title), teca_norm(split_part(coalesce(i.creator, ''), ' ', -1)))
      i.title, i.creator, i.year, i.pages, i.cover_url, i.genre,
      count(*) over (partition by teca_norm(i.title)) as n
    from items i
    where i.kind = 'book'
      and (length(p_q) < 2 or teca_norm(i.title) like '%' || teca_norm(p_q) || '%')
      and (length(p_author) < 2 or teca_norm(i.creator) like '%' || teca_norm(p_author) || '%')
      and (length(p_q) >= 2 or length(p_author) >= 2)
    order by teca_norm(i.title), teca_norm(split_part(coalesce(i.creator, ''), ' ', -1)), (i.cover_url is null), i.created_at desc
  ) x
  order by (teca_norm(title) = teca_norm(p_q)) desc, n desc
  limit 8;
$$;
grant execute on function public.catalog_books(text, text) to authenticated;

-- ===== 14_vista_y_teca_principal =====
-- 14 · Teca que se ve primero en tu perfil (null = la que más títulos tiene)
alter table public.profiles add column if not exists default_teca text check (default_teca is null or default_teca in ('book','movie','show'));
grant update (default_teca) on public.profiles to authenticated;


-- ===== 15_premio_por_guardar =====
-- 15 · Cuando alguien guarda algo tuyo, ganás 2 tecoins (una sola vez por persona y por título)
create table if not exists public.save_rewards (
  id bigserial primary key,
  owner_id uuid not null references public.profiles on delete cascade,
  saver_id uuid not null references public.profiles on delete cascade,
  item_id uuid not null references public.items on delete cascade,
  title text,
  kind text,
  amount int not null default 2,
  created_at timestamptz not null default now(),
  unique (saver_id, item_id)
);
alter table public.save_rewards enable row level security;
drop policy if exists "mis premios por guardar" on public.save_rewards;
create policy "mis premios por guardar" on public.save_rewards for select to authenticated
  using (owner_id = auth.uid() or saver_id = auth.uid());
grant select on public.save_rewards to authenticated;

create or replace function public.reward_save()
returns trigger language plpgsql security definer set search_path = public as $$
declare o uuid; t text; k text;
begin
  select user_id, title, kind into o, t, k from items where id = new.item_id;
  if o is null or o = new.user_id then return new; end if;
  insert into save_rewards (owner_id, saver_id, item_id, title, kind) values (o, new.user_id, new.item_id, t, k)
    on conflict (saver_id, item_id) do nothing;
  if found then update profiles set bonus_coins = coalesce(bonus_coins, 0) + 2 where id = o; end if;
  return new;
end;
$$;
drop trigger if exists reward_save on public.saved;
create trigger reward_save after insert on public.saved for each row execute function public.reward_save();

-- Para avisarle al celu del dueño (solo justo después de guardar, una vez)
create or replace function public.save_push_targets(p_item uuid)
returns table (endpoint text, p256dh text, auth text, saver text, title text, kind text)
language sql stable security definer set search_path = public as $$
  select s.endpoint, s.p256dh, s.auth, p.name, r.title, r.kind
  from save_rewards r
  join push_subscriptions s on s.user_id = r.owner_id
  join profiles p on p.id = r.saver_id
  where r.saver_id = auth.uid() and r.item_id = p_item and r.created_at > now() - interval '2 minutes';
$$;
grant execute on function public.save_push_targets(uuid) to authenticated;

-- ===== 16_tablero =====
-- 16 · Tablero de teca (solo admin): fechas, banco de ideas y procesos para hacerla real
create table if not exists public.admin_board (
  id uuid primary key default gen_random_uuid(),
  section text not null check (section in ('fechas', 'ideas', 'procesos')),
  title text not null,
  body text,
  due date,
  remind_days int not null default 30,
  done boolean not null default false,
  position int not null default 0,
  created_at timestamptz not null default now()
);
alter table public.admin_board enable row level security;
drop policy if exists "solo admin" on public.admin_board;
create policy "solo admin" on public.admin_board for all to authenticated using (public.is_admin()) with check (public.is_admin());
grant select, insert, update, delete on public.admin_board to authenticated;

-- Primeras tarjetas (solo si el tablero está vacío)
insert into public.admin_board (section, title, body, due, remind_days, position)
select * from (values
  ('fechas', 'Decos de Navidad', 'Arbolito, guirnaldas, nieve en el estante y un gato con gorro. ¿Gratis por unos días o con tecoins?', '2026-12-08'::date, 21, 0),
  ('fechas', 'Tu año en teca (top 3 y resumen)', 'Tus 3 libros, pelis y series del año, páginas leídas y horas vistas, listo para compartir en historias. Ideal que salga a mediados de diciembre.', '2026-12-15'::date, 30, 1),
  ('fechas', 'La caja 2026', 'Animación del 1 de enero: todo se guarda en una caja que dice 2026 y la teca arranca de cero. Después se puede volver a ver cada año. Las decos se quedan.', '2027-01-01'::date, 35, 2),
  ('fechas', 'Prode de los Oscar', 'Elegir ganadores antes de la ceremonia y sumar tecoins por acierto. Confirmar la fecha de las nominaciones y de la ceremonia.', '2027-01-21'::date, 30, 3),
  ('fechas', 'Feria del Libro de Buenos Aires', 'Algo especial para la Feria: decos, un desafío o un club. Confirmar fechas.', '2027-04-22'::date, 45, 4),
  ('fechas', 'Día del Libro (23 de abril)', 'Tecoins extra por cargar un libro ese día o una deco especial.', '2027-04-23'::date, 30, 5),
  ('fechas', 'Día del Amigo (20 de julio)', 'Campaña para invitar amigos: más tecoins por invitación esa semana.', '2027-07-20'::date, 30, 6),
  ('fechas', 'Decos de Halloween', 'Calabazas, telarañas y gatos negros para el estante.', '2027-10-31'::date, 30, 7),
  ('ideas', 'Compartir tu teca en historias', 'Un botón que arma una imagen linda del estante con el link a teca. Ayuda a que crezca sin gastar.', null::date, 30, 0),
  ('ideas', 'Clubes de lectura', 'Un club con libro del mes y chat. Ya está la pantalla de "muy pronto".', null::date, 30, 1),
  ('ideas', 'Escanear el código de barras', 'Cargar un libro apuntando la cámara al código de barras de la contratapa.', null::date, 30, 2),
  ('ideas', 'Biblioteca Nacional de España como fuente', 'Datos abiertos con las ediciones españolas (las traducciones que llegan acá). Sin tapas.', null::date, 30, 3),
  ('ideas', 'Aviso cuando un amigo termina algo que guardaste', '"Almu terminó Kentukis, que tenés para después".', null::date, 30, 4),
  ('ideas', 'Desafío de lectura del año', 'Ponerse una meta de libros o pelis y ver el avance en el perfil.', null::date, 30, 5),
  ('ideas', 'Decos por temporada', 'Ediciones limitadas que aparecen solo en ciertas fechas.', null::date, 30, 6),
  ('procesos', 'Beta con amigos', 'Que 15 o más personas usen teca seguido y anotar qué les cuesta. Esas mismas personas sirven después como testers de Google Play.', null::date, 30, 0),
  ('procesos', 'Inscribir la base de datos en la AAIP', 'Es gratis y online. teca guarda mails y perfiles, así que corresponde por la ley de datos personales.', null::date, 30, 1),
  ('procesos', 'Usar teca™', 'Mientras la marca está en trámite se puede usar ™. La ® va recién cuando la otorgan.', null::date, 30, 2),
  ('procesos', 'Buscar antecedentes de "teca" en el INPI', 'Revisar clases 9 (apps), 42 (software online) y 45 (redes sociales). Si aparece algo parecido, consultar a un agente de marcas.', null::date, 30, 3),
  ('procesos', 'Presentar la marca en el INPI', 'Marca denominativa "teca", a tu nombre. 100 UMAPI por clase. No hace falta esperar a que la otorguen para seguir: el derecho cuenta desde que la pedís.', null::date, 30, 4),
  ('procesos', 'Dominio teca.com.ar y teca.ar', 'En nic.ar con clave fiscal.', null::date, 30, 5),
  ('procesos', 'Mail de soporte', 'Por ejemplo hola@teca.com.ar. Las tiendas lo piden.', null::date, 30, 6),
  ('procesos', 'Borrar la cuenta desde la app', 'Apple exige que se pueda borrar la cuenta desde adentro de la app, no solo por mail.', null::date, 30, 7),
  ('procesos', 'Términos y condiciones en una URL', 'La política de privacidad ya está en /privacidad. Sumar términos de uso.', null::date, 30, 8),
  ('procesos', 'Ícono, capturas y textos para las tiendas', 'Capturas de iPhone y Android, descripción corta y larga, palabras clave.', null::date, 30, 9),
  ('procesos', 'Cuenta de Google Play', 'USD 25, pago único. Verificación de identidad.', null::date, 30, 10),
  ('procesos', 'Android: empaquetar y prueba cerrada', 'Envolver teca como app nativa (Capacitor). Las cuentas personales nuevas necesitan una prueba cerrada con 12 testers durante 14 días seguidos.', null::date, 30, 11),
  ('procesos', 'Android: pedir producción y publicar', 'Después de la prueba cerrada, Google revisa y publica.', null::date, 30, 12),
  ('procesos', 'Cuenta de Apple Developer', 'USD 99 por año. Como individual aparece tu nombre como vendedora; como empresa hace falta un D-U-N-S.', null::date, 30, 13),
  ('procesos', 'iPhone: empaquetar y TestFlight', 'Necesita una Mac con Xcode (o un servicio de compilación en la nube). Probar con TestFlight antes de mandar a revisión.', null::date, 30, 14),
  ('procesos', 'iPhone: revisión y publicación', 'Apple revisa cada versión. Ojo con la regla de que no sea "solo una web envuelta": las notificaciones nativas ayudan.', null::date, 30, 15),
  ('procesos', 'Si empezás a cobrar: monotributo o SAS', 'Recién cuando haya ingresos (suscripción, decos pagas, etc.).', null::date, 30, 16)
) as v(section, title, body, due, remind_days, position)
where not exists (select 1 from public.admin_board);

-- ===== 17_panel_trabajo =====
-- 17 · Panel de trabajo (solo admin): tareas, contenido para redes y presupuesto
create table if not exists public.admin_tasks (
  id uuid primary key default gen_random_uuid(),
  title text not null, body text,
  area text not null default 'admin' check (area in ('admin', 'creativo')),
  priority text not null default 'ahora' check (priority in ('ahora', 'antes', 'app')),
  cost text, done boolean not null default false, position int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.admin_content (
  id uuid primary key default gen_random_uuid(),
  title text not null, body text, tags text, platform text,
  status text not null default 'idea' check (status in ('idea', 'guion', 'grabando', 'editando', 'publicado')),
  link text, published_at date, metrics jsonb not null default '{}'::jsonb, position int not null default 0,
  created_at timestamptz not null default now()
);
create table if not exists public.admin_budget (
  id uuid primary key default gen_random_uuid(),
  category text not null default 'Otros', concept text not null, amount numeric,
  currency text not null default 'ARS' check (currency in ('ARS', 'USD')),
  freq text not null default 'unico' check (freq in ('unico', 'anual', 'mensual')),
  optional boolean not null default false, paid boolean not null default false, note text, position int not null default 0,
  created_at timestamptz not null default now()
);
do $$ declare t text; begin
  foreach t in array array['admin_tasks', 'admin_content', 'admin_budget'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "solo admin" on public.%I', t);
    execute format('create policy "solo admin" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

insert into public.admin_tasks (priority, area, title, body, cost, position)
select * from (values
  ('ahora', 'admin', 'Crear un Gmail para teca', 'Por ejemplo hola.teca@gmail.com o teca.app@gmail.com. Con ese mail se crean todas las cuentas de redes y después las de las tiendas.', null, 0),
  ('ahora', 'admin', 'Reservar el usuario en Instagram, TikTok, YouTube y Threads', 'El mismo nombre en todas (teca, teca.app, somosteca…). Aunque todavía no se publique nada, así nadie lo toma.', null, 1),
  ('ahora', 'admin', 'Inscribir la base de datos en la AAIP', 'Gratis y online.', 'Gratis', 2),
  ('ahora', 'admin', 'Buscar antecedentes de "teca" en el INPI', 'Clases 9, 42 y 45.', 'Gratis', 3),
  ('ahora', 'creativo', 'Definir cómo se ve y cómo habla teca en redes', 'Paleta, tipografías, tono. Ya está el brandbook: bajarlo a plantillas de historias y portadas de video.', null, 4),
  ('ahora', 'creativo', 'Foto de perfil y bio para las redes', 'El ícono de la t en lima. Bio corta + link a la app.', null, 5),
  ('ahora', 'creativo', 'Pensar los primeros 10 videos', 'En la pestaña Contenido ya hay ideas para arrancar.', null, 6),
  ('ahora', 'creativo', 'Grabar material del estante y de la app', 'Grabaciones de pantalla decorando, cargando un libro, deslizando. Sirve para todos los videos.', null, 7),
  ('antes', 'admin', 'Presentar la marca en el INPI', 'Marca denominativa "teca". Recién después de esto, publicar en redes a lo grande.', '100 UMAPI por clase', 8),
  ('antes', 'admin', 'Comprar el dominio', 'teca.com.ar y teca.ar en nic.ar.', null, 9),
  ('antes', 'admin', 'Mail de soporte con el dominio', 'Por ejemplo hola@teca.com.ar.', null, 10),
  ('antes', 'admin', 'Términos y condiciones', 'Sumarlos al lado de la política de privacidad.', null, 11),
  ('antes', 'admin', 'Juntar 15 testers fijos', 'Los vas a necesitar para la prueba cerrada de Google Play (12 durante 14 días seguidos).', null, 12),
  ('antes', 'creativo', 'Empezar a publicar y sumar usuarios beta', 'Después de presentar la marca. Usar el link de invitación /r/tu-usuario.', null, 13),
  ('antes', 'creativo', 'Página simple en el dominio', 'Una landing con qué es teca y el botón para entrar.', null, 14),
  ('app', 'admin', 'Cuenta de Google Play', 'USD 25, un solo pago.', 'USD 25', 15),
  ('app', 'admin', 'Cuenta de Apple Developer', 'USD 99 por año.', 'USD 99/año', 16),
  ('app', 'creativo', 'Capturas y textos para las tiendas', null, null, 17),
  ('app', 'creativo', 'Video de lanzamiento', null, null, 18)
) as v(priority, area, title, body, cost, position)
where not exists (select 1 from public.admin_tasks);

insert into public.admin_content (title, body, tags, status, position)
select * from (values
  ('Armé una app para ver todo lo que leí y vi este año', 'Detrás de escena: de la idea al estante. Mostrar el brandbook y la app funcionando.', 'detras de escena, proceso', 'idea', 0),
  ('Tour por mi teca', 'Recorrido por el estante, las decos, los gatos.', 'tour', 'idea', 1),
  ('POV: tu biblioteca junta polvo si no leés', 'El polvo aparece y lo limpiás con el dedo.', 'pov, humor', 'idea', 2),
  ('Del estante vacío al estante lleno', 'Timelapse cargando libros y decorando.', 'antes y despues', 'idea', 3),
  ('Diseñando las decoraciones', 'Proceso de diseño de los gatos, las velas y las plantas.', 'diseño, proceso', 'idea', 4),
  ('Lo que leyeron mis amigos este mes', 'Captura del feed y recomendaciones.', 'amigos, recomendaciones', 'idea', 5),
  ('Le pedí a mis amigos que me recomienden un libro', 'Con la función de guardar para después.', 'amigos', 'idea', 6),
  ('Mi resumen de noviembre', 'Libros, pelis y series del mes.', 'resumen', 'idea', 7)
) as v(title, body, tags, status, position)
where not exists (select 1 from public.admin_content);

insert into public.admin_budget (category, concept, amount, currency, freq, optional, note, position)
select * from (values
  ('Marca y legales', 'Marca en el INPI · clase 9 (apps)', 40000::numeric, 'ARS', 'unico', false, '100 UMAPI. Al crearse la UMAPI eran $36.000 y se actualiza todos los meses por inflación: confirmá el valor del mes en el portal del INPI.', 0),
  ('Marca y legales', 'Marca en el INPI · clase 42 (software online)', 40000::numeric, 'ARS', 'unico', false, 'Mismo valor que la clase 9.', 1),
  ('Marca y legales', 'Marca en el INPI · clase 45 (redes sociales)', 40000::numeric, 'ARS', 'unico', false, 'Recomendable porque teca tiene amigos, feed y clubes.', 2),
  ('Marca y legales', 'Base de datos en la AAIP', 0::numeric, 'ARS', 'unico', false, 'Gratis.', 3),
  ('Marca y legales', 'Agente de marcas', null::numeric, 'ARS', 'unico', true, 'Solo si aparece una marca parecida y hace falta asesoramiento.', 4),
  ('Dominio y mail', 'Dominio teca.com.ar', null::numeric, 'ARS', 'anual', false, 'Completar con el precio de nic.ar.', 5),
  ('Dominio y mail', 'Gmail de teca', 0::numeric, 'ARS', 'unico', false, 'Gratis.', 6),
  ('Tiendas', 'Google Play', 25::numeric, 'USD', 'unico', false, 'Un solo pago.', 7),
  ('Tiendas', 'Apple Developer', 99::numeric, 'USD', 'anual', false, 'Se paga todos los años.', 8),
  ('Tiendas', 'Mac para armar la versión de iPhone', 0::numeric, 'ARS', 'unico', false, 'Si ya tenés una Mac, no suma. Si no, se puede usar un servicio de compilación en la nube.', 9),
  ('Servidores', 'Vercel Pro', 20::numeric, 'USD', 'mensual', true, 'El plan gratis de Vercel es para uso no comercial: si teca empieza a cobrar algo, hay que pasar a Pro.', 10),
  ('Servidores', 'Supabase Pro', 25::numeric, 'USD', 'mensual', true, 'Solo cuando se pase del plan gratis (base de datos de 500 MB y 50.000 usuarios activos por mes).', 11),
  ('Servidores', 'TMDB y Google Books', 0::numeric, 'ARS', 'unico', false, 'Gratis. TMDB es gratis para uso no comercial: si teca cobra, revisar su licencia.', 12),
  ('Contenido y redes', 'Publicidad para sumar usuarios', null::numeric, 'ARS', 'mensual', true, 'Opcional, más adelante.', 13)
) as v(category, concept, amount, currency, freq, optional, note, position)
where not exists (select 1 from public.admin_budget);

-- ===== 18_tareas_trello =====
-- 18 · Tareas tipo Trello: listas, etiquetas, fechas. Junta las tareas y el tablero anterior en un solo lugar
-- (el tablero anterior no se borra: sigue en "Versión anterior").
alter table public.admin_tasks add column if not exists list text;
alter table public.admin_tasks add column if not exists tags text[] not null default '{}';
alter table public.admin_tasks add column if not exists due date;
alter table public.admin_tasks add column if not exists remind_days int not null default 30;
alter table public.admin_tasks alter column priority drop not null;

-- Las tareas que ya estaban: a su lista y con etiquetas
update public.admin_tasks set
  list = case when done then 'done' else 'todo' end,
  tags = array_remove(array[
    case when area = 'creativo' then 'Creativo' else 'Administrativo' end,
    case when title ~* '(INPI|AAIP|marca|términos)' then 'Legal' end,
    case when title ~* '(Google Play|Apple|tiendas)' then 'Tiendas' end,
    case when title ~* '(video|publicar|grabar|redes|bio)' then 'Contenido' end,
    case when cost is not null and cost <> 'Gratis' then 'Plata' end
  ], null)
where list is null;
alter table public.admin_tasks alter column list set default 'todo';
update public.admin_tasks set list = 'todo' where list is null;
alter table public.admin_tasks alter column list set not null;
alter table public.admin_tasks drop constraint if exists admin_tasks_list_check;
alter table public.admin_tasks add constraint admin_tasks_list_check check (list in ('ideas', 'todo', 'doing', 'done'));

-- Lo del tablero anterior que no estaba repetido, como tarjetas
insert into public.admin_tasks (title, body, list, tags, due, remind_days, done, area, priority, position)
select b.title, b.body,
  case when b.done then 'done' when b.section = 'procesos' then 'todo' else 'ideas' end,
  case b.section
    when 'fechas' then array['Fecha especial']
    when 'ideas' then array['App']
    else array_remove(array[
      case when b.title ~* '(INPI|AAIP|marca|teca™|monotributo)' then 'Legal' end,
      case when b.title ~* '(Google Play|Apple|Android|iPhone|tiendas)' then 'Tiendas' end,
      case when b.title !~* '(INPI|AAIP|marca|teca™|monotributo|Google Play|Apple|Android|iPhone|tiendas)' then 'Administrativo' end
    ], null)
  end,
  b.due, b.remind_days, b.done, 'admin', case when b.section = 'procesos' then 'antes' end, 100 + b.position
from public.admin_board b
where not exists (select 1 from public.admin_tasks t where lower(t.title) = lower(b.title))
  and b.title not in ('Términos y condiciones en una URL', 'Dominio teca.com.ar y teca.ar', 'Mail de soporte', 'Ícono, capturas y textos para las tiendas');

-- Mail @teca con Google Workspace
insert into public.admin_tasks (title, body, list, tags, area, priority, cost, position)
select 'Mail @teca con Google Workspace', 'Después de comprar el dominio. Plan Business Starter: USD 8,40 por mes (o USD 7 por mes pagando el año). Con ese mail se pueden pasar las cuentas de redes y de las tiendas.', 'todo', array['Administrativo', 'Plata'], 'admin', 'antes', 'USD 8,40/mes', 50
where not exists (select 1 from public.admin_tasks where title = 'Mail @teca con Google Workspace');
insert into public.admin_budget (category, concept, amount, currency, freq, optional, note, position)
select 'Dominio y mail', 'Google Workspace (mail @teca)', 8.4, 'USD', 'mensual', false, 'Business Starter, 1 usuario. Pagando el año sale USD 7 por mes (USD 84). Necesita el dominio.', 3
where not exists (select 1 from public.admin_budget where concept = 'Google Workspace (mail @teca)');

-- ===== 19_gastos_y_documentos =====
-- 19 · Gastos reales y documentos (solo admin)
create table if not exists public.admin_expenses (
  id uuid primary key default gen_random_uuid(),
  spent_on date not null default current_date,
  concept text not null, amount numeric not null,
  currency text not null default 'ARS' check (currency in ('ARS', 'USD')),
  note text, created_at timestamptz not null default now()
);
create table if not exists public.admin_docs (
  id uuid primary key default gen_random_uuid(),
  title text not null, number text, category text not null default 'Otros',
  doc_date date, link text, note text, created_at timestamptz not null default now()
);
do $$ declare t text; begin
  foreach t in array array['admin_expenses', 'admin_docs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists "solo admin" on public.%I', t);
    execute format('create policy "solo admin" on public.%I for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

-- La marca, presentada el 20/11/2026
insert into public.admin_docs (title, number, category, doc_date, note)
select 'Solicitud de marca "teca" en el INPI (clases 9 y 45) · e-Recauda', '202600176665', 'Marca', '2026-11-20',
  'Marca denominativa "teca", a nombre de Camila Manucci (100%). Clase 9: apps y software para celulares, web y redes sociales. Clase 45: servicios de redes sociales en línea. Total pagado: $84.086 (100 UMAPI por clase, UMAPI a $420,43). Seguimiento en portaltramites.inpi.gob.ar → Mis trámites.'
where not exists (select 1 from public.admin_docs where number = '202600176665');

insert into public.admin_expenses (spent_on, concept, amount, currency, note)
select '2026-11-20', 'Marca "teca" en el INPI · clases 9 y 45', 84086, 'ARS', '2 trámites de 100 UMAPI ($420,43). e-Recauda 202600176665'
where not exists (select 1 from public.admin_expenses where concept = 'Marca "teca" en el INPI · clases 9 y 45');
insert into public.admin_expenses (spent_on, concept, amount, currency, note)
select '2026-11-20', 'Claude · noviembre', 20, 'USD', 'Suscripción mensual'
where not exists (select 1 from public.admin_expenses where concept = 'Claude · noviembre');

-- Presupuesto: valores reales de la marca y la suscripción de Claude
update public.admin_budget set amount = 42043, paid = true, note = 'Pagado el 20/11/2026: 100 UMAPI a $420,43.' where concept like 'Marca en el INPI · clase 9%';
update public.admin_budget set amount = 42043, paid = true, note = 'Pagado el 20/11/2026: 100 UMAPI a $420,43.' where concept like 'Marca en el INPI · clase 45%';
update public.admin_budget set optional = true, note = 'No se presentó: en la 42 está "Tecas" (arquitectura, con algo de software). Se puede pedir más adelante con una descripción acotada.' where concept like 'Marca en el INPI · clase 42%';
insert into public.admin_budget (category, concept, amount, currency, freq, optional, note, position)
select 'Herramientas', 'Claude', 20, 'USD', 'unico', false, 'Solo noviembre 2026 (después se usa la cuenta del trabajo).', 0
where not exists (select 1 from public.admin_budget where concept = 'Claude');
update public.admin_budget set paid = true, freq = 'unico' where concept = 'Claude';

-- ===== 20_tarjeta_dnda =====
-- 20 · Tarjeta para registrar el software y las ilustraciones en la DNDA (para más adelante)
insert into public.admin_tasks (title, body, list, tags, area, priority, position)
select 'Registrar el software y las ilustraciones en la DNDA',
  'Dirección Nacional del Derecho de Autor. El código como "software" y el brandbook, las decos y los gatos como "obra". El derecho de autor ya es tuyo desde que lo creaste: el registro sirve como prueba de fecha y autoría. Es barato y online. No es urgente.',
  'ideas', array['Legal'], 'admin', 'antes', 200
where not exists (select 1 from public.admin_tasks where title = 'Registrar el software y las ilustraciones en la DNDA');

-- ===== 21_impresiones =====
-- Guarda solo: quién (id interno), qué pantalla y cuándo. Sin textos ni datos personales.

create table if not exists public.ad_impressions (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  space text not null check (space in ('conecta', 'sumaste', 'tecoins', 'buscador', 'detalle', 'eventos')),
  created_at timestamptz not null default now()
);
create index if not exists ad_impressions_space_time on public.ad_impressions (space, created_at);
create index if not exists ad_impressions_user on public.ad_impressions (user_id);
alter table public.ad_impressions enable row level security;

drop policy if exists "sumo mi impresion" on public.ad_impressions;
create policy "sumo mi impresion" on public.ad_impressions for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "admin ve impresiones" on public.ad_impressions;
create policy "admin ve impresiones" on public.ad_impressions for select to authenticated using (public.is_admin());
grant insert, select on public.ad_impressions to authenticated;

-- Reporte para el panel: por pantalla, impresiones y personas distintas en los últimos N días.
-- Por defecto no cuenta a las cuentas de administración (p_admin = true las incluye, para probar). La fila '_activos' = personas con al menos una impresión.
drop function if exists public.admin_ad_report(int);
create or replace function public.admin_ad_report(p_days int default 28, p_admin boolean default false)
returns table (space text, impressions bigint, people bigint)
language sql stable security definer set search_path = public as $$
  with base as (
    select i.space, i.user_id from ad_impressions i
    join profiles p on p.id = i.user_id
    where public.is_admin() and (p_admin or not coalesce(p.is_admin, false))
      and i.created_at >= now() - make_interval(days => greatest(p_days, 1))
  )
  select space, count(*), count(distinct user_id) from base group by space
  union all
  select '_activos', count(*), count(distinct user_id) from base;
$$;
grant execute on function public.admin_ad_report(int, boolean) to authenticated;

-- ===== 22_edad_ubicacion =====
-- 22 · Edad y lugar donde vivís (datos privados)
create table if not exists public.profile_private (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  age_range text check (age_range is null or age_range in ('18-24','25-34','35-44','45+')),
  location text,
  province text,
  place_id text,
  updated_at timestamptz not null default now()
);
alter table public.profile_private enable row level security;
drop policy if exists "mis datos privados" on public.profile_private;
create policy "mis datos privados" on public.profile_private for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists "admin ve datos privados" on public.profile_private;
create policy "admin ve datos privados" on public.profile_private for select to authenticated using (public.is_admin());
grant select, insert, update on public.profile_private to authenticated;

-- ===== 23_equipo_permisos =====
-- Quién es qué:
--   · Fundadora (k1000a): acceso total, siempre. Es la única que puede dar o sacar acceso al panel.
--   · Equipo: cada persona entra al panel solo a las funciones que la fundadora le prendió.
--   · Cualquier otra cuenta: no entra a /admin ni puede leer nada del panel, ni tocando la base desde afuera.

alter table public.profiles add column if not exists is_founder boolean not null default false;
-- is_founder no está en los permisos de escritura de profiles: nadie puede ponérselo desde la app.
update public.profiles set is_founder = true, is_admin = true where username = 'k1000a';

create or replace function public.admin_perm_keys()
returns text[] language sql immutable as $$
  select array['usuarios','impresiones','avisos','regalos','tareas','contenido','presupuesto','docs'];
$$;

create table if not exists public.admin_access (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  perms text[] not null default '{}',
  granted_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.is_founder()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select is_founder from profiles where id = auth.uid()), false);
$$;
create or replace function public.has_perm(p text)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_founder() or exists (select 1 from admin_access where user_id = auth.uid() and p = any(perms));
$$;
-- is_admin() = tiene acceso al panel (fundadora o equipo)
create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_founder() or exists (select 1 from admin_access where user_id = auth.uid());
$$;
grant execute on function public.is_founder() to authenticated;
grant execute on function public.has_perm(text) to authenticated;
grant execute on function public.is_admin() to authenticated;

alter table public.admin_access enable row level security;
drop policy if exists "ver acceso al panel" on public.admin_access;
create policy "ver acceso al panel" on public.admin_access for select to authenticated using (user_id = auth.uid() or public.is_founder());
grant select on public.admin_access to authenticated;
-- No hay políticas de escritura: solo se cambia con las funciones de abajo, y solo las usa la fundadora.

-- Quien ya era administradora antes de esto queda en el equipo con todo prendido (la fundadora puede ajustarlo)
insert into public.admin_access (user_id, perms)
select id, public.admin_perm_keys() from public.profiles where is_admin and not is_founder
on conflict (user_id) do nothing;

-- Qué puedo ver yo en el panel
create or replace function public.my_access()
returns jsonb language sql stable security definer set search_path = public as $$
  select case when public.is_founder() then jsonb_build_object('founder', true, 'perms', to_jsonb(public.admin_perm_keys()))
    else coalesce((select jsonb_build_object('founder', false, 'perms', to_jsonb(perms)) from admin_access where user_id = auth.uid()),
                  jsonb_build_object('founder', false, 'perms', '[]'::jsonb)) end;
$$;
grant execute on function public.my_access() to authenticated;

-- Dar o cambiar el acceso de alguien (solo la fundadora; a ella misma no se le puede tocar nada)
create or replace function public.admin_set_access(p_user uuid, p_perms text[])
returns void language plpgsql security definer set search_path = public as $$
declare clean text[];
begin
  if not public.is_founder() then raise exception 'Solo la fundadora puede dar acceso al panel'; end if;
  if not exists (select 1 from profiles where id = p_user) then raise exception 'Esa persona no existe'; end if;
  if exists (select 1 from profiles where id = p_user and is_founder) then raise exception 'La fundadora siempre tiene acceso total'; end if;
  select coalesce(array_agg(distinct k), '{}') into clean from unnest(coalesce(p_perms, '{}')) k where k = any(public.admin_perm_keys());
  insert into admin_access (user_id, perms, granted_by) values (p_user, clean, auth.uid())
    on conflict (user_id) do update set perms = excluded.perms, updated_at = now();
  update profiles set is_admin = true where id = p_user;
end $$;
create or replace function public.admin_remove_access(p_user uuid)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_founder() then raise exception 'Solo la fundadora puede sacar acceso al panel'; end if;
  if exists (select 1 from profiles where id = p_user and is_founder) then raise exception 'La fundadora siempre tiene acceso total'; end if;
  delete from admin_access where user_id = p_user;
  update profiles set is_admin = false where id = p_user;
end $$;
grant execute on function public.admin_set_access(uuid, text[]) to authenticated;
grant execute on function public.admin_remove_access(uuid) to authenticated;

-- ===== Cada parte del panel pide su permiso =====
-- Usuarios, resumen y actividad
drop policy if exists "admin ve todos los títulos" on public.items;
create policy "admin ve todos los títulos" on public.items for select to authenticated using (public.has_perm('usuarios'));
drop policy if exists "ver mis decos y las de amigos" on public.user_decos;
create policy "ver mis decos y las de amigos" on public.user_decos for select to authenticated
  using (user_id = auth.uid() or public.is_friend(auth.uid(), user_id) or public.is_public(user_id) or public.has_perm('usuarios'));
drop policy if exists "mis invitados" on public.referrals;
create policy "mis invitados" on public.referrals for select to authenticated
  using (inviter = auth.uid() or new_user = auth.uid() or public.has_perm('usuarios'));
drop policy if exists "admin ve datos privados" on public.profile_private;
create policy "admin ve datos privados" on public.profile_private for select to authenticated using (public.has_perm('usuarios'));

drop function if exists public.admin_users();
create or replace function public.admin_users()
returns table (id uuid, email text, username text, name text, emoji text, color text, avatar_url text,
               signed_up timestamptz, last_seen timestamptz, titles bigint, books bigint, movies bigint, shows bigint,
               coins bigint, friends bigint, gift_code text, last_title_at timestamptz,
               is_founder boolean, admin_perms text[])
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
    (select a.perms from admin_access a where a.user_id = u.id)
  from auth.users u left join profiles p on p.id = u.id
  where public.has_perm('usuarios')
  order by u.created_at desc;
$$;
grant execute on function public.admin_users() to authenticated;

-- Notificaciones
create or replace function public.admin_push_targets()
returns table (endpoint text, p256dh text, auth text)
language sql stable security definer set search_path = public as $$
  select endpoint, p256dh, auth from push_subscriptions where public.has_perm('avisos');
$$;
create or replace function public.admin_push_remove(p_endpoint text)
returns void language sql security definer set search_path = public as $$
  delete from push_subscriptions where endpoint = p_endpoint and public.has_perm('avisos');
$$;
create or replace function public.admin_push_count()
returns bigint language sql stable security definer set search_path = public as $$
  select case when public.has_perm('avisos') then (select count(distinct user_id) from push_subscriptions) else 0 end;
$$;

-- Links de regalo
drop policy if exists "admin ve links" on public.invites;
create policy "admin ve links" on public.invites for select to authenticated using (public.has_perm('regalos'));
drop policy if exists "admin crea links" on public.invites;
create policy "admin crea links" on public.invites for insert to authenticated with check (public.has_perm('regalos') and created_by = auth.uid());
drop policy if exists "admin borra links" on public.invites;
create policy "admin borra links" on public.invites for delete to authenticated using (public.has_perm('regalos'));
drop policy if exists "mi regalo" on public.redemptions;
create policy "mi regalo" on public.redemptions for select to authenticated using (user_id = auth.uid() or public.has_perm('regalos'));

-- Impresiones
drop policy if exists "admin ve impresiones" on public.ad_impressions;
create policy "admin ve impresiones" on public.ad_impressions for select to authenticated using (public.has_perm('impresiones'));
drop function if exists public.admin_ad_report(int, boolean);
create or replace function public.admin_ad_report(p_days int default 28, p_admin boolean default false)
returns table (space text, impressions bigint, people bigint)
language sql stable security definer set search_path = public as $$
  with base as (
    select i.space, i.user_id from ad_impressions i
    join profiles p on p.id = i.user_id
    where public.has_perm('impresiones') and (p_admin or not coalesce(p.is_admin, false))
      and i.created_at >= now() - make_interval(days => greatest(p_days, 1))
  )
  select space, count(*), count(distinct user_id) from base group by space
  union all
  select '_activos', count(*), count(distinct user_id) from base;
$$;
grant execute on function public.admin_ad_report(int, boolean) to authenticated;

-- Tablero de trabajo
do $$ declare t text; pm text; begin
  for t, pm in select * from (values ('admin_tasks', 'tareas'), ('admin_content', 'contenido'), ('admin_budget', 'presupuesto'), ('admin_expenses', 'presupuesto'), ('admin_docs', 'docs')) v(a, b) loop
    execute format('drop policy if exists "solo admin" on public.%I', t);
    execute format('create policy "solo admin" on public.%I for all to authenticated using (public.has_perm(%L)) with check (public.has_perm(%L))', t, pm, pm);
  end loop;
end $$;
-- La versión anterior del tablero ya no se usa en el panel: queda solo para la fundadora
drop policy if exists "solo admin" on public.admin_board;
create policy "solo admin" on public.admin_board for all to authenticated using (public.is_founder()) with check (public.is_founder());
-- 24 · Tutorial visto guardado en la cuenta (no en el navegador): si la persona entra desde la app instalada, no lo vuelve a ver
-- Corré este archivo entero en el SQL Editor de Supabase. Se puede correr más de una vez.
alter table public.profiles add column if not exists tour_seen text[] not null default '{}';
grant update (tour_seen) on public.profiles to authenticated;
-- Las cuentas que ya existen ya vieron el tutorial y las novedades
update public.profiles set tour_seen = array['tour2', 'news3'] where tour_seen = '{}';

-- 25 · borrar cuenta desde la app
-- Borrar la cuenta desde la app. Borra el usuario de auth; sus datos caen por cascada.
create or replace function public.borrar_mi_cuenta()
returns void
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null then raise exception 'No hay sesión'; end if;
  delete from auth.users where id = auth.uid();
end $$;

revoke all on function public.borrar_mi_cuenta() from public;
grant execute on function public.borrar_mi_cuenta() to authenticated;

-- 26 · consentimientos al crear la cuenta
-- Corré este archivo entero en el SQL Editor de Supabase. Se puede correr más de una vez.
alter table public.profiles add column if not exists terms_at timestamptz;
alter table public.profiles add column if not exists news_consent boolean not null default false;
alter table public.profiles add column if not exists news_at timestamptz;
grant insert (terms_at, news_consent, news_at) on public.profiles to authenticated;

-- 27: descripción del perfil
-- Descripción del perfil (estilo Instagram), hasta 150 caracteres. Opcional.
alter table public.profiles add column if not exists bio text;
alter table public.profiles drop constraint if exists profiles_bio_len;
alter table public.profiles add constraint profiles_bio_len check (bio is null or char_length(bio) <= 150);
grant insert (bio) on public.profiles to authenticated;
grant update (bio) on public.profiles to authenticated;

-- 28: conteo de títulos en el perfil
-- Cantidad de títulos por tipo de cualquier perfil (solo números, no los títulos), para mostrarla aunque la teca sea cerrada.
create or replace function public.profile_counts(uid uuid)
returns table(kind text, n bigint)
language sql stable security definer set search_path = public as $$
  select kind, count(*) from public.items where user_id = uid group by kind
$$;
grant execute on function public.profile_counts(uuid) to authenticated;

-- ===== 29_origen =====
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

-- ===== 30_regalo_teca =====
-- 30 · Decos de regalo teca (claqueta, pochoclos y casete)
-- Se regalan a quienes inician sesión antes del lanzamiento en las tiendas. No se canjean ni están en la tienda.
-- Corré este archivo entero en el SQL Editor de Supabase. Se puede correr más de una vez.

-- Hasta cuándo se regalan. Para cambiar la fecha, cambiala acá y volvé a correr el archivo.
create or replace function public.regalo_teca_hasta()
returns timestamptz language sql immutable as $$ select timestamptz '2027-03-01 00:00:00-03' $$;

-- Una sola de cada una por persona
create unique index if not exists user_decos_regalo_unico on public.user_decos (user_id, kind) where kind like 'regalo/%';

-- Moñito de regalo: se ve hasta que la persona pone la deco en su estante por primera vez
alter table public.user_decos add column if not exists estrenada boolean not null default false;
grant update (estrenada) on public.user_decos to authenticated;

-- La app la llama al abrir: si todavía no las tiene y estamos antes de la fecha, se las da (gratis, precio 0)
create or replace function public.reclamar_regalo_teca()
returns setof public.user_decos language plpgsql security definer set search_path = public as $$
declare k text;
begin
  if auth.uid() is null or now() >= public.regalo_teca_hasta() then return; end if;
  foreach k in array array['regalo/claqueta', 'regalo/pochoclos', 'regalo/casete'] loop
    return query
      insert into user_decos (user_id, kind, price) values (auth.uid(), k, 0)
      on conflict (user_id, kind) where kind like 'regalo/%' do nothing
      returning *;
  end loop;
end;
$$;
grant execute on function public.reclamar_regalo_teca() to authenticated;
grant execute on function public.regalo_teca_hasta() to authenticated;

-- ===== 31_primera_edicion =====
-- 31 · Estante de primera edición: un estantito debajo de la foto de quienes llegaron a teca desde el principio
-- Por ahora lo tienen todas las cuentas, las que ya existen y las que se creen, igual que las decos de regalo teca.
-- Corré este archivo entero en el SQL Editor de Supabase, después del 30. Se puede correr más de una vez.

-- Sin fecha de fin (estante y decos de regalo). Cuando Cami diga que se corta, poner la fecha acá
-- (por ejemplo timestamptz '2027-03-01 00:00:00-03') y volver a correr este archivo.
create or replace function public.regalo_teca_hasta()
returns timestamptz language sql immutable as $$ select timestamptz 'infinity' $$;
grant execute on function public.regalo_teca_hasta() to authenticated;

alter table public.profiles add column if not exists primera_edicion boolean not null default false;
-- Apagado por defecto: cada persona lo prende desde el tutorial o manteniendo apretada su foto
alter table public.profiles add column if not exists insignia_visible boolean not null default false;
alter table public.profiles alter column insignia_visible set default false;

-- La persona puede sacar o poner su estante. primera_edicion no se puede cambiar desde la app (no tiene grant).
grant update (insignia_visible) on public.profiles to authenticated;

-- Las cuentas que ya existen lo tienen
update public.profiles set primera_edicion = true
where not primera_edicion and created_at < public.regalo_teca_hasta();

-- Cuentas nuevas: lo decide la base según la fecha, no la app
create or replace function public.marcar_primera_edicion()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.primera_edicion := now() < public.regalo_teca_hasta();
  return new;
end;
$$;
drop trigger if exists profiles_primera_edicion on public.profiles;
create trigger profiles_primera_edicion before insert on public.profiles
for each row execute function public.marcar_primera_edicion();

-- El ranking devuelve también el estante, para dibujarlo en el podio y en la lista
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
  left join items i on i.user_id = p.id and (since is null or i.finished_at >= since)
  where p.show_in_ranking or p.id = auth.uid()
  group by p.id
  order by count(i.id) desc, p.created_at
  limit 100;
$$;
grant execute on function public.ranking(date) to authenticated;

-- 32_contacto.sql
-- Formulario "Escribinos": mensajes de las personas para el equipo (panel › Mensajes)
create table if not exists public.contact_messages (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  motivo text not null default 'otra' check (motivo in ('idea','error','otra')),
  body text not null check (char_length(body) between 1 and 3000),
  photos text[] not null default '{}',
  device text,
  email text default (auth.jwt() ->> 'email'),
  status text not null default 'nuevo' check (status in ('nuevo','leido','resuelto')),
  notified_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists contact_messages_created on public.contact_messages (created_at desc);
alter table public.contact_messages enable row level security;

-- Al guardar: el mail sale de la sesión (no de lo que mande la app) y arranca como nuevo
create or replace function public.contact_messages_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.user_id := auth.uid();
  new.email := auth.jwt() ->> 'email';
  new.status := 'nuevo';
  new.notified_at := null;
  return new;
end;
$$;
drop trigger if exists contact_messages_before_insert on public.contact_messages;
create trigger contact_messages_before_insert before insert on public.contact_messages
for each row execute function public.contact_messages_before_insert();

-- Cada persona puede mandar y ver los suyos; el equipo con permiso "mensajes" ve y marca todos
drop policy if exists contact_insert_own on public.contact_messages;
create policy contact_insert_own on public.contact_messages for insert to authenticated with check (user_id = auth.uid());
drop policy if exists contact_select on public.contact_messages;
create policy contact_select on public.contact_messages for select to authenticated using (user_id = auth.uid() or public.has_perm('mensajes'));
drop policy if exists contact_update_team on public.contact_messages;
create policy contact_update_team on public.contact_messages for update to authenticated using (public.has_perm('mensajes')) with check (public.has_perm('mensajes'));

-- Sumar "mensajes" a los permisos que se pueden dar al equipo
create or replace function public.admin_perm_keys()
returns text[] language sql immutable as $$
  select array['usuarios','impresiones','avisos','regalos','tareas','contenido','presupuesto','docs','mensajes'];
$$;

-- ===== 33_avisos_automaticos =====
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

-- ===== 35 · Ranking sin fecha =====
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

-- ===== 34 · Importar =====
-- Importar lo que ya viste (Letterboxd / Goodreads): 150 tecoins una sola vez por cuenta.
-- Se puede correr más de una vez.

-- Marca de los títulos que llegaron por importación (no dan tecoins por sí solos)
alter table public.items add column if not exists imported boolean not null default false;

-- Si ya recibió los 150. No se puede cambiar desde la app: solo la función de abajo.
alter table public.profiles add column if not exists importar_hecha boolean not null default false;

-- Da los 150 tecoins la primera vez que alguien importa (exige al menos un título importado)
create or replace function public.reclamar_importar()
returns integer language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); ya boolean;
begin
  if me is null then return 0; end if;
  select importar_hecha into ya from profiles where id = me for update;
  if ya is null or ya then return 0; end if;
  if not exists (select 1 from items where user_id = me and imported) then return 0; end if;
  update profiles set importar_hecha = true, bonus_coins = bonus_coins + 150 where id = me;
  return 150;
end;
$$;
grant execute on function public.reclamar_importar() to authenticated;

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

-- ---- 36: veces vistas ----
-- Veces que viste o leíste cada título (cinta "VISTA ×N" en la tapa). Idempotente.
alter table public.items add column if not exists vistas int not null default 1;
alter table public.items drop constraint if exists items_vistas_check;
alter table public.items add constraint items_vistas_check check (vistas between 1 and 999);

-- ---- 37: decos por año ----
-- Cada deco guarda el año de la teca donde se colocó (null = año en curso). Idempotente.
alter table public.user_decos add column if not exists year int;
grant update (year) on public.user_decos to authenticated;

-- ---- 38: novedades vistas ----
-- Punto de Novedades según lo visto (profiles.novedades_vistas). Idempotente.
alter table public.profiles add column if not exists novedades_vistas timestamptz;
grant update (novedades_vistas) on public.profiles to authenticated;
update public.profiles set novedades_vistas = now() where novedades_vistas is null;

-- ---- 39: limpiar gratis ----
-- Sigue reiniciando last_visit; ya no descuenta tecoins. Devuelve 0 (costo).
create or replace function public.clean_shelf()
returns int language plpgsql security definer set search_path = public as $$
begin
  update profiles set last_visit = now() where id = auth.uid();
  return 0;
end;
$$;
grant execute on function public.clean_shelf() to authenticated;

-- ---- 38: importar por fuente ----
-- Importar: 150 tecoins por fuente, una vez cada una (Goodreads = libros, Letterboxd = pelis). Idempotente.
alter table public.profiles add column if not exists importar_goodreads boolean not null default false;
alter table public.profiles add column if not exists importar_letterboxd boolean not null default false;

-- Quienes ya cobraron los 150 antes se marcan según lo que tengan importado
update public.profiles p set importar_goodreads = true
  where p.importar_hecha and exists (select 1 from items i where i.user_id = p.id and i.imported and i.kind = 'book');
update public.profiles p set importar_letterboxd = true
  where p.importar_hecha and exists (select 1 from items i where i.user_id = p.id and i.imported and i.kind = 'movie');

drop function if exists public.reclamar_importar();
create or replace function public.reclamar_importar(p_fuente text)
returns integer language plpgsql security definer set search_path = public as $$
declare me uuid := auth.uid(); tipo text; ya boolean;
begin
  if me is null then return 0; end if;
  if p_fuente = 'goodreads' then tipo := 'book';
  elsif p_fuente = 'letterboxd' then tipo := 'movie';
  else return 0; end if;
  if not exists (select 1 from items where user_id = me and imported and kind = tipo) then return 0; end if;
  if p_fuente = 'goodreads' then
    select importar_goodreads into ya from profiles where id = me for update;
    if ya is null or ya then return 0; end if;
    update profiles set importar_goodreads = true, importar_hecha = true, bonus_coins = bonus_coins + 150 where id = me;
  else
    select importar_letterboxd into ya from profiles where id = me for update;
    if ya is null or ya then return 0; end if;
    update profiles set importar_letterboxd = true, importar_hecha = true, bonus_coins = bonus_coins + 150 where id = me;
  end if;
  return 150;
end;
$$;
grant execute on function public.reclamar_importar(text) to authenticated;

-- ===== 40 · Desafíos =====
-- (el archivo completo, con la palabra 'yo' / 'todos' para elegir quién lo ve, está en supabase/40_desafios.sql)

-- ---- 41: ranking con todas las cuentas ----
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
  limit 1000;
$$;
grant execute on function public.ranking(date) to authenticated;

-- ===== 42 · Avisos del podio =====
-- 42 · Avisos del podio del ranking
-- Dos reglas automáticas nuevas en Panel › Notificaciones › Automáticas:
--   "Entra al podio" (pasa al top 3 del ranking general del año) y "Sale del podio" (deja el top 3).
-- Moverse dentro del podio no avisa. Como máximo un aviso del podio por persona por día:
-- si en el mismo día vuelve a cambiar, se actualiza la fila de Novedades (sin otro push).
-- Llega a Novedades siempre, y por push a quien tiene los avisos activados.
-- Se revisa cada 15 minutos con el mismo reloj de los avisos automáticos (33).
-- Al correrlo por primera vez (y cada 1 de enero) se guarda el podio actual sin avisar a nadie.
-- Se puede correr más de una vez.

-- ===== Disparadores nuevos en las reglas =====
alter table public.push_rules drop constraint if exists push_rules_trigger_check;
alter table public.push_rules add constraint push_rules_trigger_check
  check (trigger in ('alta','inactivo','fecha','podio_sube','podio_baja'));

-- ===== Quién está hoy en el podio =====
create table if not exists public.podio_estado (
  user_id uuid primary key references public.profiles on delete cascade,
  puesto int not null,
  anio int not null,
  desde timestamptz not null default now()
);
alter table public.podio_estado enable row level security;

-- ===== Avisos que se ven en Novedades =====
create table if not exists public.avisos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  grupo text not null,
  tipo text not null,
  title text not null,
  body text not null default '',
  url text not null default '/app',
  dia date not null default (now() at time zone 'America/Buenos_Aires')::date,
  created_at timestamptz not null default now(),
  unique (user_id, grupo, dia)
);
alter table public.avisos enable row level security;
drop policy if exists "cada uno ve sus avisos" on public.avisos;
create policy "cada uno ve sus avisos" on public.avisos for select to authenticated using (user_id = auth.uid());
grant select on public.avisos to authenticated;
create index if not exists avisos_user_idx on public.avisos (user_id, created_at desc);

-- ===== Compara el podio de ahora con el anterior =====
-- Devuelve a quién mandarle push (solo avisos nuevos del día, no los que se actualizaron).
create or replace function public.podio_revisar()
returns table (rule_id uuid, user_id uuid, title text, body text, url text)
language plpgsql security definer set search_path = public as $$
#variable_conflict use_column
declare
  hoy date := (now() at time zone 'America/Buenos_Aires')::date;
  y int := extract(year from hoy)::int;
  primera boolean;
begin
  create temp table if not exists _podio_ahora (user_id uuid, puesto int) on commit drop;
  delete from _podio_ahora;
  insert into _podio_ahora
    select r.id, r.n::int
    from public.ranking(make_date(y, 1, 1)) with ordinality
      as r(id, username, name, emoji, color, avatar_url, books, movies, shows, total, primera_edicion, insignia_visible, n)
    where r.total > 0
    order by r.n
    limit 3;

  -- Primera vez o año nuevo: guardar el podio sin avisar
  primera := not exists (select 1 from podio_estado where anio = y)
             and not exists (select 1 from private_settings where k = 'podio_' || y);
  if primera then
    delete from podio_estado;
    insert into podio_estado (user_id, puesto, anio) select a.user_id, a.puesto, y from _podio_ahora a;
    insert into private_settings (k, v) values ('podio_' || y, 'ok') on conflict (k) do nothing;
    return;
  end if;

  create temp table if not exists _podio_cambios (user_id uuid, tipo text, puesto int) on commit drop;
  delete from _podio_cambios;
  insert into _podio_cambios
    select a.user_id, 'sube', a.puesto from _podio_ahora a
    where not exists (select 1 from podio_estado e where e.user_id = a.user_id)
    union all
    select e.user_id, 'baja', null from podio_estado e
    where not exists (select 1 from _podio_ahora a where a.user_id = e.user_id)
      -- si se sacó del ranking a propósito, no se le avisa
      and exists (select 1 from profiles p where p.id = e.user_id and p.show_in_ranking);

  -- Actualizar el estado
  delete from podio_estado e where not exists (select 1 from _podio_ahora a where a.user_id = e.user_id);
  insert into podio_estado (user_id, puesto, anio) select a.user_id, a.puesto, y from _podio_ahora a
    on conflict (user_id) do update set puesto = excluded.puesto, anio = excluded.anio;

  if not exists (select 1 from _podio_cambios) then return; end if;

  create temp table if not exists _podio_avisos (rule_id uuid, user_id uuid, title text, body text, url text, nuevo boolean) on commit drop;
  delete from _podio_avisos;
  with armado as (
    select distinct on (c.user_id) r.id as rule_id, c.user_id, c.tipo,
      replace(r.title, '{nombre}', coalesce(nullif(split_part(trim(p.name), ' ', 1), ''), p.username, '')) as title,
      replace(r.body, '{nombre}', coalesce(nullif(split_part(trim(p.name), ' ', 1), ''), p.username, '')) as body,
      r.url
    from _podio_cambios c
    join profiles p on p.id = c.user_id
    join push_rules r on r.enabled and r.nota is null and r.title <> ''
      and r.trigger = case c.tipo when 'sube' then 'podio_sube' else 'podio_baja' end
    where public.audience_ok(r.audience, c.user_id)
    order by c.user_id, r.created_at
  ), guardado as (
    insert into avisos (user_id, grupo, tipo, title, body, url, dia)
    select a.user_id, 'podio', a.tipo, a.title, a.body, a.url, hoy from armado a
    on conflict (user_id, grupo, dia) do update
      set tipo = excluded.tipo, title = excluded.title, body = excluded.body, url = excluded.url, created_at = now()
    returning avisos.user_id, (avisos.xmax = 0) as nuevo
  )
  insert into _podio_avisos
    select a.rule_id, a.user_id, a.title, a.body, a.url, g.nuevo from armado a join guardado g on g.user_id = a.user_id;

  insert into push_rule_sends (rule_id, user_id)
    select x.rule_id, x.user_id from _podio_avisos x where x.nuevo
    on conflict (rule_id, user_id) do update set sent_at = now();

  return query select x.rule_id, x.user_id, x.title, x.body, x.url from _podio_avisos x where x.nuevo;
end;
$$;
revoke execute on function public.podio_revisar() from public, anon, authenticated;

-- ===== El reloj de los avisos ahora también revisa el podio =====
create or replace function public.run_push_rules()
returns int language plpgsql security definer set search_path = public, extensions as $$
#variable_conflict use_column
declare secret text; payload jsonb; n int; np int;
begin
  -- Podio: se revisa siempre (las filas de Novedades no dependen del push)
  create temp table if not exists _podio_push (rule_id uuid, user_id uuid, title text, body text, url text) on commit drop;
  delete from _podio_push;
  insert into _podio_push select * from public.podio_revisar();

  select v into secret from private_settings where k = 'cron';
  if secret is null then return 0; end if;

  create temp table if not exists _due (rule_id uuid, user_id uuid) on commit drop;
  delete from _due;
  insert into _due select * from public.push_rules_due();
  select count(*) into n from _due;
  select count(*) into np from _podio_push;
  if n + np = 0 then return 0; end if;

  insert into push_rule_sends (rule_id, user_id) select rule_id, user_id from _due
    on conflict (rule_id, user_id) do update set sent_at = now();

  select jsonb_agg(x) into payload from (
    select jsonb_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth,
                              'title', r.title, 'body', r.body, 'url', r.url) as x
      from _due d join push_rules r on r.id = d.rule_id join push_subscriptions ps on ps.user_id = d.user_id
    union all
    select jsonb_build_object('endpoint', ps.endpoint, 'p256dh', ps.p256dh, 'auth', ps.auth,
                              'title', pp.title, 'body', pp.body, 'url', pp.url)
      from _podio_push pp join push_subscriptions ps on ps.user_id = pp.user_id
  ) t;

  if payload is null then return n + np; end if;
  perform net.http_post(
    url := 'https://appteca.com.ar/api/push-auto',
    body := jsonb_build_object('items', payload),
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
    timeout_milliseconds := 30000
  );
  return n + np;
end;
$$;
revoke execute on function public.run_push_rules() from public, anon, authenticated;

-- ===== Las dos reglas, con los textos que eligió Cami =====
insert into public.push_rules (id, name, enabled, trigger, delay_minutes, audience, title, body, url)
values ('00000000-0000-0000-0000-0000000000b1', 'Entra al podio', true, 'podio_sube', 0, '{}',
        '¡Al podio, {nombre}! 🏆', 'Ahora viene lo difícil: que no te saquen. Seguí cargando.', '/app?tab=rank')
on conflict (id) do nothing;
insert into public.push_rules (id, name, enabled, trigger, delay_minutes, audience, title, body, url)
values ('00000000-0000-0000-0000-0000000000b2', 'Sale del podio', true, 'podio_baja', 0, '{}',
        'Te sacaron del podio 👀', 'Saliste del top 3. Ese lugar es tuyo, recuperalo.', '/app?tab=rank')
on conflict (id) do nothing;

-- ===== 43_publicidad =====
-- 43 · Publicidad: avisos de marcas programables desde el panel (Publicidad › Avisos) y sus estadísticas
-- Corré este archivo entero en el SQL Editor de Supabase. Se puede correr más de una vez.
-- Formatos (ver el documento "teca — Espacios publicitarios"):
--   apertura (01), banner_chico (02 hoja de carga · 03 Tecoins), banner_grande (04 buscador): se ven en la app
--   promo (05), evento (06), beneficio (07), conseguilo (08): se cargan y programan, se verán cuando el espacio esté listo

create sequence if not exists public.ad_code_seq;

create table if not exists public.ads (
  id uuid primary key default gen_random_uuid(),
  code text unique,
  format text not null check (format in ('apertura','banner_chico','banner_grande','promo','evento','beneficio','conseguilo')),
  brand text not null default '',
  campaign text not null default '',
  image_url text,
  link text,
  placements text[] not null default '{}',
  starts_at timestamptz,
  ends_at timestamptz,
  weight int not null default 1 check (weight between 1 and 3),
  cap_per_day int check (cap_per_day is null or cap_per_day > 0),
  paused boolean not null default false,
  data jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- ID legible: AP-0001, BN-0002, BG-0003, PR-, EV-, BE-, CO-
create or replace function public.ads_set_code()
returns trigger language plpgsql as $$
begin
  if new.code is null then
    new.code := (case new.format when 'apertura' then 'AP' when 'banner_chico' then 'BN' when 'banner_grande' then 'BG'
                 when 'promo' then 'PR' when 'evento' then 'EV' when 'beneficio' then 'BE' else 'CO' end)
                || '-' || lpad(nextval('public.ad_code_seq')::text, 4, '0');
  end if;
  return new;
end;
$$;
drop trigger if exists ads_code on public.ads;
create trigger ads_code before insert on public.ads for each row execute function public.ads_set_code();

alter table public.ads enable row level security;
drop policy if exists "equipo maneja avisos" on public.ads;
create policy "equipo maneja avisos" on public.ads for all to authenticated
  using (public.has_perm('impresiones')) with check (public.has_perm('impresiones'));
grant select, insert, update, delete on public.ads to authenticated;

-- Lo que pasa con cada aviso: vista (estuvo al menos 1 segundo en pantalla) o toque
create table if not exists public.ad_events (
  id bigint generated always as identity primary key,
  ad_id uuid not null references public.ads on delete cascade,
  user_id uuid not null references public.profiles on delete cascade,
  kind text not null check (kind in ('view','click')),
  place text,
  ms int,
  created_at timestamptz not null default now()
);
create index if not exists ad_events_ad_time on public.ad_events (ad_id, created_at);
create index if not exists ad_events_user_day on public.ad_events (user_id, ad_id, created_at);
alter table public.ad_events enable row level security;

-- La app pide los avisos que tocan en un espacio, para quien está mirando
create or replace function public.ads_for(p_place text)
returns table (id uuid, code text, format text, image_url text, link text, weight int, data jsonb)
language sql stable security definer set search_path = public as $$
  select a.id, a.code, a.format, a.image_url, a.link, a.weight, a.data
  from ads a
  where auth.uid() is not null
    and not a.paused
    and a.format in ('apertura','banner_chico','banner_grande')
    and a.image_url is not null
    and p_place = any(a.placements)
    and (a.starts_at is null or a.starts_at <= now())
    and (a.ends_at is null or a.ends_at > now())
    and (a.cap_per_day is null or (
      select count(*) from ad_events e
      where e.ad_id = a.id and e.user_id = auth.uid() and e.kind = 'view'
        and e.created_at >= (date_trunc('day', now() at time zone 'America/Argentina/Buenos_Aires') at time zone 'America/Argentina/Buenos_Aires')
    ) < a.cap_per_day);
$$;
grant execute on function public.ads_for(text) to authenticated;

create or replace function public.ad_log(p_ad uuid, p_kind text, p_place text, p_ms int default null)
returns bigint language plpgsql security definer set search_path = public as $$
declare new_id bigint;
begin
  if auth.uid() is null or p_kind not in ('view','click') then return null; end if;
  insert into ad_events (ad_id, user_id, kind, place, ms) values (p_ad, auth.uid(), p_kind, left(p_place, 20), p_ms)
  returning id into new_id;
  return new_id;
end;
$$;
grant execute on function public.ad_log(uuid, text, text, int) to authenticated;

-- Cuánto tiempo estuvo en pantalla (se actualiza al salir)
create or replace function public.ad_dwell(p_id bigint, p_ms int)
returns void language sql security definer set search_path = public as $$
  update ad_events set ms = greatest(coalesce(ms, 0), least(p_ms, 600000))
  where id = p_id and user_id = auth.uid() and kind = 'view';
$$;
grant execute on function public.ad_dwell(bigint, int) to authenticated;

-- Panel: totales por aviso
create or replace function public.admin_ads_summary()
returns table (ad_id uuid, views bigint, people bigint, clicks bigint)
language sql stable security definer set search_path = public as $$
  select e.ad_id, count(*) filter (where e.kind = 'view'), count(distinct e.user_id) filter (where e.kind = 'view'),
         count(*) filter (where e.kind = 'click')
  from ad_events e where public.has_perm('impresiones') group by e.ad_id;
$$;
grant execute on function public.admin_ads_summary() to authenticated;

-- Panel: estadísticas de un aviso entre dos fechas (siempre en totales, nunca por persona)
create or replace function public.admin_ad_stats(p_ad uuid, p_from timestamptz, p_to timestamptz)
returns jsonb language sql stable security definer set search_path = public as $$
  with ev as (
    select e.* from ad_events e
    where public.has_perm('impresiones') and e.ad_id = p_ad and e.created_at >= p_from and e.created_at < p_to
  ),
  viewers as (select distinct user_id from ev where kind = 'view')
  select jsonb_build_object(
    'views', (select count(*) from ev where kind = 'view'),
    'people', (select count(*) from viewers),
    'clicks', (select count(*) from ev where kind = 'click'),
    'avg_ms', (select coalesce(round(avg(ms)), 0) from ev where kind = 'view' and ms is not null),
    'by_day', coalesce((select jsonb_agg(jsonb_build_object('d', d, 'views', v, 'clicks', c) order by d) from (
        select to_char(created_at at time zone 'America/Argentina/Buenos_Aires', 'YYYY-MM-DD') d,
          count(*) filter (where kind = 'view') v, count(*) filter (where kind = 'click') c
        from ev group by 1) t), '[]'),
    'by_place', coalesce((select jsonb_agg(jsonb_build_object('place', place, 'views', v, 'clicks', c)) from (
        select place, count(*) filter (where kind = 'view') v, count(*) filter (where kind = 'click') c from ev group by place) t), '[]'),
    'by_age', coalesce((select jsonb_object_agg(k, n) from (
        select coalesce(pp.age_range, 'sin dato') k, count(*) n from viewers v left join profile_private pp on pp.user_id = v.user_id group by 1) t), '{}'),
    'by_zone', coalesce((select jsonb_object_agg(k, n) from (
        select coalesce(nullif(pp.province, ''), 'sin dato') k, count(*) n from viewers v left join profile_private pp on pp.user_id = v.user_id group by 1) t), '{}'),
    'by_device', coalesce((select jsonb_object_agg(k, n) from (
        select coalesce(p.device, 'sin dato') k, count(*) n from viewers v left join profiles p on p.id = v.user_id group by 1) t), '{}')
  );
$$;
grant execute on function public.admin_ad_stats(uuid, timestamptz, timestamptz) to authenticated;

-- Imágenes de los avisos (las sube el equipo desde el panel; se ven públicas en la app)
insert into storage.buckets (id, name, public) values ('ads', 'ads', true) on conflict (id) do update set public = true;
drop policy if exists "ver avisos" on storage.objects;
create policy "ver avisos" on storage.objects for select using (bucket_id = 'ads');
drop policy if exists "equipo sube avisos" on storage.objects;
create policy "equipo sube avisos" on storage.objects for insert to authenticated with check (bucket_id = 'ads' and public.has_perm('impresiones'));
drop policy if exists "equipo cambia avisos" on storage.objects;
create policy "equipo cambia avisos" on storage.objects for update to authenticated using (bucket_id = 'ads' and public.has_perm('impresiones'));
drop policy if exists "equipo borra avisos" on storage.objects;
create policy "equipo borra avisos" on storage.objects for delete to authenticated using (bucket_id = 'ads' and public.has_perm('impresiones'));

-- ===== 44_desafio_medicion =====
-- 44 · Arreglo de Publicidad + el desafío medido como un aviso pautado + reporte por mail al terminar
-- Corré este archivo entero en el SQL Editor de Supabase. Se puede correr más de una vez.

-- ===== Arreglo: al guardar un aviso daba "permission denied for sequence ad_code_seq" =====
grant usage, select on sequence public.ad_code_seq to authenticated;
create or replace function public.ads_set_code()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.code is null then
    new.code := (case new.format when 'apertura' then 'AP' when 'banner_chico' then 'BN' when 'banner_grande' then 'BG'
                 when 'promo' then 'PR' when 'evento' then 'EV' when 'beneficio' then 'BE' when 'desafio' then 'DS' else 'CO' end)
                || '-' || lpad(nextval('public.ad_code_seq')::text, 4, '0');
  end if;
  return new;
end;
$$;

-- ===== El desafío como aviso propio (formato 'desafio'): se ve en Publicidad › Avisos y Estadísticas =====
alter table public.ads drop constraint if exists ads_format_check;
alter table public.ads add constraint ads_format_check
  check (format in ('apertura','banner_chico','banner_grande','promo','evento','beneficio','conseguilo','desafio'));
alter table public.desafios add column if not exists reporte_enviado timestamptz;

-- Cada desafío tiene su aviso (se crea y se actualiza solo)
create or replace function public.desafio_ad_sync()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if exists (select 1 from ads where format = 'desafio' and data->>'desafio_id' = new.id) then
    update ads set campaign = new.titulo, starts_at = new.abre, ends_at = new.termina
    where format = 'desafio' and data->>'desafio_id' = new.id;
  else
    insert into ads (format, brand, campaign, placements, starts_at, ends_at, data)
    values ('desafio', 'teca', new.titulo, '{desafio_ventana,desafio_tarjeta,desafio_pantalla}', new.abre, new.termina,
            jsonb_build_object('desafio_id', new.id));
  end if;
  return new;
end;
$$;
drop trigger if exists desafios_ad on public.desafios;
create trigger desafios_ad after insert or update of titulo, abre, termina on public.desafios
  for each row execute function public.desafio_ad_sync();
-- Para los desafíos que ya existen
update public.desafios set titulo = titulo;

-- La app pregunta qué aviso medir para un desafío
create or replace function public.desafio_ad_id(p_desafio text)
returns uuid language sql stable security definer set search_path = public as $$
  select id from ads where format = 'desafio' and data->>'desafio_id' = p_desafio limit 1;
$$;
grant execute on function public.desafio_ad_id(text) to authenticated;

-- ===== Los números del desafío (para el panel y el reporte) =====
create or replace function public.desafio_stats_core(p_desafio text)
returns jsonb language sql stable security definer set search_path = public as $$
  with d as (select * from desafios where id = p_desafio),
  ad as (select a.id from ads a where a.format = 'desafio' and a.data->>'desafio_id' = p_desafio limit 1),
  ev as (select e.* from ad_events e where e.ad_id = (select id from ad)),
  pa as (select q.* from desafio_participantes q where q.desafio_id = p_desafio),
  per as (select d.empieza ini, d.termina fin, d.termina - d.empieza dur from d),
  -- Actividad = cargar al menos un título (sin contar importados)
  act_now as (select distinct i.user_id from items i, per where not i.imported and i.created_at >= per.ini and i.created_at < per.fin),
  act_prev as (select distinct i.user_id from items i, per where not i.imported and i.created_at >= per.ini - per.dur and i.created_at < per.ini),
  dias as (select generate_series((select (empieza at time zone 'America/Argentina/Buenos_Aires')::date from d),
                                  (select (termina at time zone 'America/Argentina/Buenos_Aires')::date - 1 from d), interval '1 day')::date dia)
  select jsonb_build_object(
    'id', (select id from d), 'titulo', (select titulo from d), 'abre', (select abre from d),
    'empieza', (select empieza from d), 'termina', (select termina from d), 'quien_lo_ve', (select quien_lo_ve from d),
    -- Embudo
    'vio_ventana', (select count(distinct user_id) from ev where kind = 'view' and place = 'desafio_ventana'),
    'vio_tarjeta', (select count(distinct user_id) from ev where kind = 'view' and place = 'desafio_tarjeta'),
    'vio_algo', (select count(distinct user_id) from ev where kind = 'view'),
    'vistas', (select count(*) from ev where kind = 'view'),
    'toco_tarjeta', (select count(distinct user_id) from ev where kind = 'click' and place = 'desafio_tarjeta'),
    'toco_participar', (select count(distinct user_id) from ev where kind = 'click' and place in ('desafio_ventana', 'desafio_pantalla')),
    'anotados', (select count(*) from pa),
    'completaron', (select count(*) from pa where completado_at is not null),
    'anotados_por_dia', coalesce((select jsonb_agg(jsonb_build_object('d', x.dia, 'n', x.n) order by x.dia) from (
        select (anotado_at at time zone 'America/Argentina/Buenos_Aires')::date dia, count(*) n from pa group by 1) x), '[]'),
    -- Retención
    'entraron_por_dia', coalesce((select jsonb_agg(jsonb_build_object('d', dias.dia, 'n', (select count(*) from pa where dias.dia = any(pa.dias))) order by dias.dia) from dias), '[]'),
    'dias_dist', jsonb_build_object(
      '0', (select count(*) from pa where coalesce(array_length(dias, 1), 0) = 0),
      '1', (select count(*) from pa where array_length(dias, 1) = 1),
      '2', (select count(*) from pa where array_length(dias, 1) = 2),
      '3', (select count(*) from pa where array_length(dias, 1) = 3),
      '4', (select count(*) from pa where array_length(dias, 1) >= 4)),
    'activos_periodo', (select count(*) from act_now),
    'activos_antes', (select count(*) from act_prev),
    'participantes_activos', (select count(*) from pa where pa.user_id in (select user_id from act_now)),
    'recuperados', (select count(*) from pa where pa.user_id in (select user_id from act_now) and pa.user_id not in (select user_id from act_prev)),
    -- Atracción
    'invitaron', (select count(*) from pa where invitado is not null),
    'cuentas_nuevas', (select count(*) from auth.users u, per where u.created_at >= per.ini and u.created_at < per.fin),
    'cuentas_nuevas_antes', (select count(*) from auth.users u, per where u.created_at >= per.ini - per.dur and u.created_at < per.ini),
    'nuevas_por_participantes', (select count(*) from referrals r join auth.users u on u.id = r.new_user, per
                                 where r.inviter in (select user_id from pa) and u.created_at >= per.ini and u.created_at < per.fin),
    -- Títulos y tecoins
    'titulos_participantes', (select count(*) from items i, per where not i.imported and i.user_id in (select user_id from pa) and i.created_at >= per.ini and i.created_at < per.fin),
    'titulos_total', (select count(*) from items i, per where not i.imported and i.created_at >= per.ini and i.created_at < per.fin),
    'titulos_antes', (select count(*) from items i, per where not i.imported and i.created_at >= per.ini - per.dur and i.created_at < per.ini),
    'tecoins', (select coalesce(sum(coins_dados), 0) from pa)
  );
$$;
revoke execute on function public.desafio_stats_core(text) from public, anon, authenticated;

create or replace function public.admin_desafio_stats(p_desafio text)
returns jsonb language sql stable security definer set search_path = public as $$
  select case when public.has_perm('impresiones') then public.desafio_stats_core(p_desafio) end;
$$;
grant execute on function public.admin_desafio_stats(text) to authenticated;

-- ===== Reporte por mail al terminar el desafío =====
-- A quién le llega. Para cambiarlo, corré aparte:
--   insert into public.private_settings (k, v) values ('reporte_mail', 'tu@mail.com') on conflict (k) do update set v = excluded.v;
insert into public.private_settings (k, v) values ('reporte_mail', 'contactoappteca@gmail.com') on conflict (k) do nothing;

-- Usa la misma clave del reloj que los avisos automáticos (private_settings 'cron' y CRON_SECRET en Vercel)
create or replace function public.run_desafio_reportes()
returns int language plpgsql security definer set search_path = public, extensions as $$
declare secret text; para text; r record; n int := 0;
begin
  select v into secret from private_settings where k = 'cron';
  select v into para from private_settings where k = 'reporte_mail';
  if secret is null then return 0; end if;
  for r in select id from desafios where termina <= now() and termina > now() - interval '7 days' and reporte_enviado is null loop
    perform net.http_post(
      url := 'https://appteca.com.ar/api/desafio-reporte',
      body := jsonb_build_object('to', coalesce(para, 'contactoappteca@gmail.com'), 'stats', public.desafio_stats_core(r.id)),
      headers := jsonb_build_object('Content-Type', 'application/json', 'x-cron-secret', secret),
      timeout_milliseconds := 30000);
    update desafios set reporte_enviado = now() where id = r.id;
    n := n + 1;
  end loop;
  return n;
end;
$$;
revoke execute on function public.run_desafio_reportes() from public, anon, authenticated;

-- Todos los días a las 10:07 (hora de Buenos Aires) se fija si terminó algún desafío
select cron.unschedule('teca-desafio-reportes') where exists (select 1 from cron.job where jobname = 'teca-desafio-reportes');
select cron.schedule('teca-desafio-reportes', '7 13 * * *', 'select public.run_desafio_reportes()');

-- ===== 45_guardados.sql =====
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
-- ===== 48 · Reportar y bloquear =====
-- 48 · Reportar y bloquear (reseñas y personas). Se puede correr más de una vez.
-- Bloquear corta la amistad y oculta a las dos personas: ni se ven sus títulos ni sus perfiles públicos.
-- Los reportes llegan a Panel › Mensajes (permiso "mensajes").

-- ---------- Bloqueos ----------
create table if not exists public.blocks (
  blocker uuid not null references public.profiles(id) on delete cascade,
  blocked uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker, blocked),
  check (blocker <> blocked)
);
alter table public.blocks enable row level security;

-- Vale en las dos direcciones: si A bloqueó a B, ni A ve a B ni B ve a A
create or replace function public.is_blocked(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from blocks where (blocker = a and blocked = b) or (blocker = b and blocked = a));
$$;
grant execute on function public.is_blocked(uuid, uuid) to authenticated;

drop policy if exists "ver mis bloqueos" on public.blocks;
create policy "ver mis bloqueos" on public.blocks for select to authenticated using (blocker = auth.uid());
drop policy if exists "bloquear" on public.blocks;
create policy "bloquear" on public.blocks for insert to authenticated with check (blocker = auth.uid());
drop policy if exists "desbloquear" on public.blocks;
create policy "desbloquear" on public.blocks for delete to authenticated using (blocker = auth.uid());

-- Una persona bloqueada no cuenta como amiga (así sus títulos dejan de verse en los dos sentidos)
create or replace function public.is_friend(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friendships
    where status = 'accepted'
      and ((requester = a and addressee = b) or (requester = b and addressee = a))
  ) and not public.is_blocked(a, b);
$$;

-- Teca pública de alguien que te bloqueó (o que bloqueaste) no se ve
create or replace function public.is_public(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select teca_public from profiles where id = p_user), false)
    and not public.is_blocked(auth.uid(), p_user);
$$;
grant execute on function public.is_public(uuid) to authenticated;

-- Para la lista de bloqueados: podés ver el perfil de la persona que bloqueaste
drop policy if exists "ver mis bloqueados" on public.profiles;
create policy "ver mis bloqueados" on public.profiles for select to authenticated
  using (exists (select 1 from blocks b where b.blocker = auth.uid() and b.blocked = profiles.id));

-- ---------- Reportes ----------
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter uuid references public.profiles(id) on delete set null,
  kind text not null check (kind in ('reseña','persona')),
  item_id uuid references public.items(id) on delete set null,
  target_user uuid references public.profiles(id) on delete set null,
  motivo text not null check (motivo in ('spam','insulto','spoiler','inapropiado','otro')),
  status text not null default 'nuevo' check (status in ('nuevo','revisado','descartado')),
  created_at timestamptz not null default now()
);
create index if not exists reports_created on public.reports (created_at desc);
alter table public.reports enable row level security;

-- El que reporta siempre queda como reporter (la app no puede mandar otro)
create or replace function public.reports_before_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  new.reporter := auth.uid();
  new.status := 'nuevo';
  return new;
end;
$$;
drop trigger if exists reports_before_insert on public.reports;
create trigger reports_before_insert before insert on public.reports
for each row execute function public.reports_before_insert();

drop policy if exists "reportar" on public.reports;
create policy "reportar" on public.reports for insert to authenticated with check (reporter = auth.uid());
drop policy if exists "ver reportes" on public.reports;
create policy "ver reportes" on public.reports for select to authenticated using (reporter = auth.uid() or public.has_perm('mensajes'));
drop policy if exists "revisar reportes" on public.reports;
create policy "revisar reportes" on public.reports for update to authenticated using (public.has_perm('mensajes')) with check (public.has_perm('mensajes'));

-- ===== 49 · Quitar la reseña reportada =====
-- 49 · Quitar la reseña reportada (queda el título en el estante). Se puede correr más de una vez.
-- Quien tiene el permiso "mensajes" la quita desde Panel › Mensajes › Reportes.
-- El texto que se quitó queda guardado en el reporte, por si hay que revisarlo después.

alter table public.reports add column if not exists resena_quitada text;

create or replace function public.admin_quitar_resena(p_report uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_item uuid; v_texto text;
begin
  if not public.has_perm('mensajes') then raise exception 'sin permiso'; end if;
  select item_id into v_item from reports where id = p_report;
  if v_item is null then raise exception 'el reporte no tiene reseña'; end if;
  select review into v_texto from items where id = v_item;
  update reports set status = 'revisado', resena_quitada = v_texto where id = p_report;
  update items set review = null where id = v_item;
end;
$$;
grant execute on function public.admin_quitar_resena(uuid) to authenticated;

-- ===== 50 · Suspender cuentas y avisos =====
-- 50 · Suspender cuentas y avisarle a la persona. Se puede correr más de una vez.
-- Suspender (permiso "usuarios"): la cuenta entra, pero ve un aviso con el motivo y no puede usar la app.
-- Mientras esté suspendida, sus títulos y su perfil no los ven los demás, y no cuenta como amiga.
-- Reactivar la vuelve a dejar igual que antes.
-- Avisos de teca: texto genérico que le llega a la persona en Novedades. Nunca dice quién reportó.

-- ---------- Avisos para la persona ----------
create table if not exists public.avisos_usuario (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  texto text not null check (char_length(texto) <= 500),
  leido boolean not null default false,
  created_at timestamptz not null default now()
);
create index if not exists avisos_usuario_user on public.avisos_usuario (user_id, created_at desc);
alter table public.avisos_usuario enable row level security;

drop policy if exists "ver mis avisos de teca" on public.avisos_usuario;
create policy "ver mis avisos de teca" on public.avisos_usuario for select to authenticated using (user_id = auth.uid());
drop policy if exists "marcar mis avisos de teca" on public.avisos_usuario;
create policy "marcar mis avisos de teca" on public.avisos_usuario for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
-- Sin policy de insert: los avisos solo los escriben las funciones de abajo.

-- ---------- Suspensión ----------
alter table public.profiles add column if not exists suspendida boolean not null default false;
alter table public.profiles add column if not exists suspendida_motivo text;

-- Nadie se puede des-suspender a sí mismo: solo quien tiene el permiso "usuarios" cambia estos campos
create or replace function public.profiles_guard_suspension()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (new.suspendida is distinct from old.suspendida or new.suspendida_motivo is distinct from old.suspendida_motivo)
     and not public.has_perm('usuarios') then
    raise exception 'sin permiso para cambiar la suspensión';
  end if;
  return new;
end;
$$;
drop trigger if exists profiles_guard_suspension on public.profiles;
create trigger profiles_guard_suspension before update on public.profiles
for each row execute function public.profiles_guard_suspension();

-- Lista de ids suspendidos (solo ids, para que la app los oculte del feed, amigos y ranking)
create or replace function public.cuentas_suspendidas()
returns setof uuid language sql stable security definer set search_path = public as $$
  select id from profiles where suspendida;
$$;
grant execute on function public.cuentas_suspendidas() to authenticated;

-- Un suspendido no se ve en teca ajena (ni en público, ni como amigo)
create or replace function public.is_public(p_user uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select teca_public from profiles where id = p_user), false)
    and not public.is_blocked(auth.uid(), p_user)
    and not coalesce((select suspendida from profiles where id = p_user), false);
$$;

create or replace function public.is_friend(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from friendships
    where status = 'accepted'
      and ((requester = a and addressee = b) or (requester = b and addressee = a))
  )
  and not public.is_blocked(a, b)
  and not exists (select 1 from profiles where id in (a, b) and suspendida);
$$;

-- Suspender o reactivar (y avisarle a la persona)
create or replace function public.admin_suspender(p_user uuid, p_on boolean, p_motivo text default null)
returns void language plpgsql security definer set search_path = public as $$
declare v_motivo text := nullif(trim(coalesce(p_motivo, '')), '');
begin
  if not public.has_perm('usuarios') then raise exception 'sin permiso'; end if;
  if p_on then
    update profiles set suspendida = true, suspendida_motivo = coalesce(v_motivo, 'no cumple las reglas de convivencia') where id = p_user;
    insert into avisos_usuario (user_id, texto) values (p_user,
      'Tu cuenta quedó suspendida. Motivo: ' || coalesce(v_motivo, 'no cumple las reglas de convivencia') || '. Si creés que es un error, escribinos a contactoappteca@gmail.com.');
  else
    update profiles set suspendida = false, suspendida_motivo = null where id = p_user;
    insert into avisos_usuario (user_id, texto) values (p_user, 'Tu cuenta volvió a estar activa.');
  end if;
end;
$$;
grant execute on function public.admin_suspender(uuid, boolean, text) to authenticated;

-- ---------- Quitar reseña: ahora también le avisa a quien la escribió ----------
create or replace function public.admin_quitar_resena(p_report uuid)
returns void language plpgsql security definer set search_path = public as $$
declare v_item uuid; v_texto text; v_dueno uuid; v_titulo text;
begin
  if not public.has_perm('mensajes') then raise exception 'sin permiso'; end if;
  select item_id into v_item from reports where id = p_report;
  if v_item is null then raise exception 'el reporte no tiene reseña'; end if;
  select review, user_id, title into v_texto, v_dueno, v_titulo from items where id = v_item;
  update reports set status = 'revisado', resena_quitada = v_texto where id = p_report;
  if v_texto is not null then
    update items set review = null where id = v_item;
    insert into avisos_usuario (user_id, texto) values (v_dueno,
      'Tu reseña de «' || v_titulo || '» se quitó porque no cumple las reglas de convivencia de teca. El título sigue en tu estante.');
  end if;
end;
$$;
grant execute on function public.admin_quitar_resena(uuid) to authenticated;

-- ===== 51 · Números de publicidad para la planilla de precios =====
-- La pantalla de apertura también se cuenta (cada vez que se abre la app).
alter table public.ad_impressions drop constraint if exists ad_impressions_space_check;
alter table public.ad_impressions add constraint ad_impressions_space_check
  check (space in ('apertura', 'conecta', 'sumaste', 'tecoins', 'buscador', 'detalle', 'eventos'));

create or replace function public.stats_publicidad(p_clave text, p_days int default 28)
returns json
language plpgsql stable security definer set search_path = public as $$
declare
  d int := greatest(least(coalesce(p_days, 28), 90), 1);
  activos bigint;
  total bigint;
  esp json;
begin
  if p_clave is null or p_clave <> coalesce((select v from private_settings where k = 'stats'), '') then
    raise exception 'clave incorrecta';
  end if;

  select count(distinct i.user_id), count(*) into activos, total
  from ad_impressions i join profiles p on p.id = i.user_id
  where not coalesce(p.is_admin, false) and i.created_at >= now() - make_interval(days => d);

  select coalesce(json_object_agg(space, json_build_object(
           'impresiones', imp,
           'personas', ppl,
           'por_persona_mes', case when activos > 0 then round(imp::numeric / activos * 30 / d, 1) else 0 end
         )), '{}'::json)
    into esp
  from (
    select i.space, count(*) as imp, count(distinct i.user_id) as ppl
    from ad_impressions i join profiles p on p.id = i.user_id
    where not coalesce(p.is_admin, false) and i.created_at >= now() - make_interval(days => d)
    group by i.space
  ) t;

  return json_build_object(
    'dias', d,
    'fecha', to_char(now() at time zone 'America/Argentina/Buenos_Aires', 'DD/MM/YYYY'),
    'registradas', (select count(*) from profiles),
    'activos', activos,
    'impresiones_total', total,
    'espacios', esp
  );
end $$;

revoke all on function public.stats_publicidad(text, int) from public;
grant execute on function public.stats_publicidad(text, int) to anon, authenticated;

-- La clave: se crea sola la primera vez (si ya existe, no se toca).
insert into public.private_settings (k, v)
values ('stats', replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', ''))
on conflict (k) do nothing;

-- Para ver la clave y pegarla en la planilla (menú teca › Configurar clave del panel):
--   select v from public.private_settings where k = 'stats';
-- Para cambiarla (si alguna vez se filtra):
--   update public.private_settings set v = replace(gen_random_uuid()::text, '-', '') || replace(gen_random_uuid()::text, '-', '') where k = 'stats';

-- ===== 52_navidad =====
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

-- ===== 53_ranking_marco =====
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

-- ===== 54_push_solicitudes =====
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


-- 55 · Tope diario de tecoins por tipo: por día suman hasta 2 pelis, 1 libro y 1 serie (día de Argentina).
-- Pasado el tope, el título se guarda igual, va a la teca y cuenta para el ranking: solo da 0 tecoins.
-- items.sin_tecoins dice por qué un título dio 0: 'tope' o 'repetido' (null si sumó). La app lo usa para el aviso.
-- El tope se cuenta en title_awards (no en items), así borrar un título no libera el lugar.
-- Desafíos, bienvenida, links de regalo e importación quedan fuera del tope.
-- Pegar en Supabase › SQL Editor › New query › Run. Se puede correr más de una vez. Necesita el 46 corrido.

alter table public.title_awards add column if not exists coins int not null default 0;
alter table public.items add column if not exists sin_tecoins text;

create or replace function public.tope_tecoins(p_kind text)
returns int language sql immutable as $$
  select case when p_kind = 'movie' then 2 else 1 end
$$;

create or replace function public.tecoins_del_titulo()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  k text := lower(regexp_replace(trim(new.title), '\s+', ' ', 'g'));
  total int := 0;
  filas int;
  hoy int;
begin
  -- Importados: los tecoins son los de la importación (profiles.bonus_coins), no por título
  if new.imported then new.coins := 0; new.en_cartelera := false; new.sin_tecoins := null; return new; end if;

  -- Editar sin cambiar el título ni el tipo: se conservan los tecoins que ya dio
  if tg_op = 'UPDATE' and old.kind = new.kind and lower(regexp_replace(trim(old.title), '\s+', ' ', 'g')) = k then
    new.coins := old.coins; new.en_cartelera := old.en_cartelera; new.sin_tecoins := old.sin_tecoins; return new;
  end if;

  -- Cuánto vale el título (mismos números que COINS en src/lib.js)
  if new.kind = 'book' then
    total := case when coalesce(new.pages, 0) > 250 then 35 else 20 end;
    if new.format = 'papel' then total := total + 5; end if;
    new.en_cartelera := false;
  elsif new.kind = 'movie' then
    total := case when new.year is not null and extract(year from now())::int - new.year < 1 then 10 else 8 end;
    new.en_cartelera := coalesce(new.seen_where = 'cine', false) and public.en_cartelera_ar(new.title, new.year);
    if new.en_cartelera then total := total + 15; end if;
  else
    total := case when coalesce(new.seasons, 0) >= 4 then 35 else 20 end;
    new.en_cartelera := false;
  end if;
  if new.review is not null and char_length(trim(new.review)) > 0 then total := total + 2; end if;

  -- Si ya dio tecoins antes (aunque se haya borrado), este título vale 0
  insert into title_awards (user_id, kind, title_key) values (new.user_id, new.kind, k) on conflict do nothing;
  get diagnostics filas = row_count;
  if filas = 0 then
    new.coins := 0; new.sin_tecoins := 'repetido'; return new;
  end if;

  -- Tope del día (Argentina): cuántos títulos de este tipo ya sumaron tecoins hoy
  select count(*) into hoy from title_awards
   where user_id = new.user_id and kind = new.kind and coins > 0
     and (created_at at time zone 'America/Argentina/Buenos_Aires')::date = (now() at time zone 'America/Argentina/Buenos_Aires')::date;

  if hoy >= public.tope_tecoins(new.kind) then
    new.coins := 0; new.sin_tecoins := 'tope';
  else
    new.coins := total; new.sin_tecoins := null;
    update title_awards set coins = total where user_id = new.user_id and kind = new.kind and title_key = k;
  end if;
  return new;
end $$;

drop trigger if exists items_tecoins_del_titulo on public.items;
create trigger items_tecoins_del_titulo before insert or update on public.items
  for each row execute function public.tecoins_del_titulo();

-- Cuántos títulos de cada tipo ya sumaron tecoins hoy, para la fila "Hoy · Pelis 2/2 · Libros 0/1 · Series 0/1"
create or replace function public.tecoins_hoy()
returns jsonb language sql stable security definer set search_path = public as $$
  select jsonb_build_object(
    'movie', count(*) filter (where kind = 'movie'),
    'book',  count(*) filter (where kind = 'book'),
    'show',  count(*) filter (where kind = 'show'))
  from title_awards
  where user_id = auth.uid() and coins > 0
    and (created_at at time zone 'America/Argentina/Buenos_Aires')::date = (now() at time zone 'America/Argentina/Buenos_Aires')::date
$$;
revoke execute on function public.tecoins_hoy() from public, anon;
grant execute on function public.tecoins_hoy() to authenticated;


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

-- ===================== 57_cargas =====================
-- 57 · Cómo se cargan los títulos (panel › Actividad)
-- Lo de antes sale de lo que ya estaba guardado (items.imported, importar_goodreads/letterboxd, tour_seen).
-- Desde ahora se guarda además:
--   · items.origen: buscador / escrito / guardados / amigo / importado (lo de antes queda sin dato, salvo los importados)
--   · importaciones: cada vez que alguien importa (fuente, desde dónde entró, cuántos cargó, duplicados, error)
-- Pegar en Supabase › SQL Editor › New query › Run. Se puede correr más de una vez.

alter table public.items add column if not exists origen text;
do $$ begin
  alter table public.items add constraint items_origen_chk
    check (origen is null or origen in ('buscador', 'escrito', 'guardados', 'amigo', 'importado'));
exception when duplicate_object then null; end $$;
update public.items set origen = 'importado' where imported and origen is null;

create table if not exists public.importaciones (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  fuente text not null check (fuente in ('goodreads', 'letterboxd')),
  desde text,
  cargados int not null default 0,
  duplicados int not null default 0,
  completados int not null default 0,
  sin_fecha int not null default 0,
  tecoins int not null default 0,
  error text,
  created_at timestamptz not null default now()
);
create index if not exists importaciones_user_idx on public.importaciones (user_id, created_at desc);
alter table public.importaciones enable row level security;
drop policy if exists "registrar mis importaciones" on public.importaciones;
create policy "registrar mis importaciones" on public.importaciones for insert to authenticated with check (user_id = auth.uid());
drop policy if exists "ver importaciones" on public.importaciones;
create policy "ver importaciones" on public.importaciones for select to authenticated using (user_id = auth.uid() or public.has_perm('usuarios'));
grant select, insert on public.importaciones to authenticated;

-- Todo lo que muestra panel › Actividad › Cómo se cargan, en una sola llamada
create or replace function public.admin_cargas()
returns json language sql stable security definer set search_path = public as $$
  select case when not public.has_perm('usuarios') then null else json_build_object(
    'por_tipo', (select coalesce(json_agg(t), '[]') from (
      select kind, imported, count(*) n from items group by kind, imported) t),
    'origen', (select coalesce(json_object_agg(o, n), '{}') from (
      select case when imported then 'importado' else coalesce(origen, 'sin_dato') end o, count(*) n
      from items group by 1) t),
    'origen_desde', (select min(created_at) from items where origen is not null and not imported),
    'embudo', (select json_build_object(
      'personas', count(*),
      'ventana', count(*) filter (where 'importar_ventana' = any(tour_seen)),
      'entraron', count(*) filter (where 'importar1' = any(tour_seen) or importar_hecha),
      'importaron', count(*) filter (where importar_hecha or exists (select 1 from items i where i.user_id = p.id and i.imported)),
      'goodreads', count(*) filter (where exists (select 1 from items i where i.user_id = p.id and i.imported and i.kind = 'book')),
      'letterboxd', count(*) filter (where exists (select 1 from items i where i.user_id = p.id and i.imported and i.kind = 'movie'))
    ) from profiles p),
    'quienes', (select coalesce(json_agg(t order by t.primera desc), '[]') from (
      select i.user_id,
        count(*) filter (where i.imported and i.kind = 'book') libros,
        count(*) filter (where i.imported and i.kind = 'movie') pelis,
        count(*) filter (where not i.imported) a_mano,
        min(i.created_at) filter (where i.imported) primera,
        (select count(*) from importaciones m where m.user_id = i.user_id and m.error is null) veces
      from items i group by i.user_id
      having count(*) filter (where i.imported) > 0) t),
    'registro', (select json_build_object(
      'desde', min(created_at),
      'veces', count(*) filter (where error is null),
      'errores', count(*) filter (where error is not null),
      'duplicados', coalesce(sum(duplicados), 0),
      'ventana', count(*) filter (where desde = 'ventana' and error is null),
      'ajustes', count(*) filter (where desde = 'ajustes' and error is null),
      'ultimos_errores', (select coalesce(json_agg(e), '[]') from (
        select user_id, fuente, error, created_at from importaciones where error is not null order by created_at desc limit 5) e)
    ) from importaciones)
  ) end;
$$;
grant execute on function public.admin_cargas() to authenticated;

notify pgrst, 'reload schema';

-- ===== 58_buscador =====
-- 58 · Buscador de teca: catálogo comunitario, reseñas ordenadas por afinidad y tope anti-abuso IA
create or replace function public.afinidad_par(p_me uuid, p_other uuid)
returns table (en_comun int, afinidad int)
language sql stable security definer set search_path = public as $$
  with mine as (
    select kind, lower(trim(title)) as t, max(stars) as s
    from items where user_id = p_me group by kind, lower(trim(title))
  ),
  theirs as (
    select kind, lower(trim(title)) as t, max(stars) as s
    from items where user_id = p_other group by kind, lower(trim(title))
  ),
  shared as (
    select m.s as s1, th.s as s2
    from mine m join theirs th on th.kind = m.kind and th.t = m.t
  ),
  rated as (
    select s1, s2 from shared where coalesce(s1, 0) > 0 and coalesce(s2, 0) > 0
  )
  select
    (select count(*)::int from shared) as en_comun,
    case
      when (select count(*) from rated) >= 3 then
        greatest(15, least(99, round(
          100.0
          * (select avg(1.0 - abs(s1 - s2) / 4.0) from rated)
          * ((select count(*)::numeric from rated) / ((select count(*)::numeric from rated) + 2.0))
        )::int))
      else null
    end as afinidad;
$$;
revoke all on function public.afinidad_par(uuid, uuid) from public, anon, authenticated;

drop function if exists public.buscar_catalogo_teca(text, text, numeric, boolean, text, int);
create function public.buscar_catalogo_teca(
  p_kind text default null,
  p_genre text default null,
  p_min_stars numeric default null,
  p_only_friends boolean default false,
  p_sort text default 'popular',
  p_limit int default 40
)
returns table (
  kind text, title text, creator text, year int, cover_url text, pages int, seasons int,
  genre text, estreno_ar date, avg_stars numeric, teca_count int, friends_count int,
  last_added_at timestamptz, friend_sample jsonb
)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as uid),
  vis as (
    select i.kind, lower(trim(i.title)) as tkey, i.title, i.creator, i.year, i.cover_url,
      i.pages, i.seasons, i.genre, i.estreno_ar, i.stars, i.user_id, i.created_at,
      public.is_friend(me.uid, i.user_id) as es_amigo,
      p.name as p_name, p.username as p_username, p.color as p_color, p.emoji as p_emoji, p.avatar_url as p_avatar_url
    from items i cross join me join profiles p on p.id = i.user_id
    where i.user_id <> me.uid and not coalesce(p.suspendida, false)
      and (public.is_friend(me.uid, i.user_id) or public.is_public(i.user_id))
      and (p_kind is null or p_kind = 'all' or i.kind = p_kind)
      and (p_genre is null or p_genre = '' or (',' || coalesce(i.genre, '') || ',') like '%,' || p_genre || ',%')
  ),
  agg as (
    select v.kind,
      (array_agg(v.title order by (v.cover_url is not null) desc, v.created_at desc))[1] as title,
      coalesce((array_agg(nullif(trim(v.creator), '') order by (nullif(trim(v.creator), '') is not null) desc, v.created_at desc))[1], '') as creator,
      max(v.year) as year,
      (array_agg(v.cover_url order by (v.cover_url is not null) desc, v.created_at desc))[1] as cover_url,
      max(v.pages) as pages, max(v.seasons) as seasons,
      (array_agg(v.genre order by (nullif(trim(v.genre), '') is not null) desc, v.created_at desc))[1] as genre,
      max(v.estreno_ar) as estreno_ar,
      round(avg(v.stars) filter (where coalesce(v.stars, 0) > 0), 1) as avg_stars,
      count(distinct v.user_id)::int as teca_count,
      count(distinct v.user_id) filter (where v.es_amigo)::int as friends_count,
      max(v.created_at) as last_added_at,
      (array_agg(jsonb_build_object('name', v.p_name, 'username', v.p_username, 'color', v.p_color, 'emoji', v.p_emoji, 'avatar_url', v.p_avatar_url, 'stars', v.stars) order by v.created_at desc) filter (where v.es_amigo))[1] as friend_sample
    from vis v group by v.kind, v.tkey
  )
  select a.kind, a.title, a.creator, a.year, a.cover_url, a.pages, a.seasons, a.genre, a.estreno_ar,
    a.avg_stars, a.teca_count, a.friends_count, a.last_added_at, a.friend_sample
  from agg a
  where (not coalesce(p_only_friends, false) or a.friends_count > 0)
    and (p_min_stars is null or coalesce(a.avg_stars, 0) >= p_min_stars)
  order by
    case when p_sort = 'rating' then ((coalesce(a.avg_stars, 0) * a.teca_count) + (3.8 * 2)) / (a.teca_count + 2) else 0 end desc,
    case when p_sort = 'recent_teca' then extract(epoch from a.last_added_at) else 0 end desc,
    case when p_sort = 'newest_release' then coalesce(a.year, 0) else 0 end desc,
    a.teca_count desc, coalesce(a.avg_stars, 0) desc, a.last_added_at desc
  limit greatest(1, least(coalesce(p_limit, 40), 80));
$$;
grant execute on function public.buscar_catalogo_teca(text, text, numeric, boolean, text, int) to authenticated;

drop function if exists public.resenas_titulo(text, text);
create function public.resenas_titulo(p_kind text, p_title text)
returns table (
  item_id uuid, user_id uuid, username text, name text, emoji text, color text, avatar_url text,
  marco text, primera_edicion boolean, insignia_visible boolean, teca_public boolean,
  stars numeric, review text, seen_where text, platform text, format text, created_at timestamptz,
  es_mio boolean, es_amigo boolean, en_comun int, afinidad int
)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as uid),
  base as (
    select i.id as item_id, i.user_id, p.username, p.name, p.emoji, p.color, p.avatar_url, p.marco,
      p.primera_edicion, p.insignia_visible, coalesce(p.teca_public, false) as teca_public,
      i.stars, i.review, i.seen_where, i.platform, i.format, i.created_at,
      (i.user_id = me.uid) as es_mio, public.is_friend(me.uid, i.user_id) as es_amigo
    from items i cross join me join profiles p on p.id = i.user_id
    where i.kind = p_kind and lower(trim(i.title)) = lower(trim(p_title)) and not coalesce(p.suspendida, false)
      and (i.user_id = me.uid or public.is_friend(me.uid, i.user_id) or public.is_public(i.user_id))
  )
  select b.item_id, b.user_id, b.username, b.name, b.emoji, b.color, b.avatar_url, b.marco,
    b.primera_edicion, b.insignia_visible, b.teca_public, b.stars, b.review, b.seen_where, b.platform, b.format, b.created_at,
    b.es_mio, b.es_amigo,
    case when b.es_mio then 0 else af.en_comun end as en_comun,
    case when b.es_mio then null else af.afinidad end as afinidad
  from base b cross join me left join lateral public.afinidad_par(me.uid, b.user_id) af on not b.es_mio
  order by b.es_mio desc, b.es_amigo desc, af.afinidad desc nulls last, af.en_comun desc nulls last,
    (coalesce(trim(b.review), '') <> '') desc, b.created_at desc
  limit 40;
$$;
grant execute on function public.resenas_titulo(text, text) to authenticated;

drop function if exists public.buscar_personas_afinidad(text, int);
create function public.buscar_personas_afinidad(p_q text default '', p_limit int default 20)
returns table (
  id uuid, username text, name text, emoji text, color text, avatar_url text,
  marco text, primera_edicion boolean, insignia_visible boolean, teca_public boolean,
  es_amigo boolean, en_comun int, afinidad int
)
language sql stable security definer set search_path = public as $$
  with me as (select auth.uid() as uid),
  term as (select lower(regexp_replace(trim(coalesce(p_q, '')), '^@', '')) as t),
  cand as (
    select p.id, p.username, p.name, p.emoji, p.color, p.avatar_url, p.marco,
      p.primera_edicion, p.insignia_visible, coalesce(p.teca_public, false) as teca_public,
      public.is_friend(me.uid, p.id) as es_amigo
    from profiles p cross join me cross join term
    where p.id <> me.uid and not coalesce(p.suspendida, false) and not public.is_blocked(me.uid, p.id)
      and ((term.t <> '' and (lower(p.username) like '%' || term.t || '%' or lower(p.name) like '%' || term.t || '%'))
        or (term.t = '' and (public.is_friend(me.uid, p.id) or coalesce(p.teca_public, false))))
    limit 60
  )
  select c.id, c.username, c.name, c.emoji, c.color, c.avatar_url, c.marco,
    c.primera_edicion, c.insignia_visible, c.teca_public, c.es_amigo,
    case when c.es_amigo or c.teca_public then af.en_comun else 0 end as en_comun,
    case when c.es_amigo or c.teca_public then af.afinidad else null end as afinidad
  from cand c cross join me left join lateral public.afinidad_par(me.uid, c.id) af on (c.es_amigo or c.teca_public)
  order by c.es_amigo desc, af.afinidad desc nulls last, af.en_comun desc nulls last, c.name
  limit greatest(1, least(coalesce(p_limit, 20), 40));
$$;
grant execute on function public.buscar_personas_afinidad(text, int) to authenticated;

create table if not exists public.ia_busquedas (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists ia_busquedas_user_idx on public.ia_busquedas (user_id, created_at desc);
alter table public.ia_busquedas enable row level security;

create or replace function public.registrar_busqueda_ia()
returns boolean language plpgsql security definer set search_path = public as $$
declare n int;
begin
  if auth.uid() is null then return false; end if;
  select count(*)::int into n from ia_busquedas
    where user_id = auth.uid() and created_at > now() - interval '1 hour';
  if n >= 30 then return false; end if;
  insert into ia_busquedas (user_id) values (auth.uid());
  delete from ia_busquedas where created_at < now() - interval '7 days';
  return true;
end;
$$;
grant execute on function public.registrar_busqueda_ia() to authenticated;

notify pgrst, 'reload schema';
