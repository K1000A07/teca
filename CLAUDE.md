# teca — contexto para seguir trabajando

Este archivo resume todo lo que hay que saber para retomar teca en otra conversación con Claude.
Si sos Claude: leelo entero antes de tocar algo.

## Qué es teca
App social (PWA) de Cami (Camila Manucci, directora de arte, Buenos Aires) para registrar libros, pelis y series en estanterías realistas — biblioteca, filmoteca y videoteca — y compartirlas con amigos. Tiene estrellas (con medias), reseñas, feed "¿En qué andan?", guardar para después, ranking, tecoins, decoraciones para el estante y clubes (pendiente).

Cami escribe en castellano rioplatense (vos), prefiere respuestas directas, sin vueltas ni lenguaje corporativo, con poco formato. Es diseñadora: le importa mucho cómo se ve y se siente cada cosa.

## Dónde está todo
- App en vivo: https://appteca.com.ar (dominio comprado en NIC Argentina el 20/11/2026; también responde https://teca-tau.vercel.app). Panel de admin en /admin, usuario admin: k1000a (fundadora: acceso total y única que da permisos al equipo, desde Usuarios › clic derecho; ver supabase/23)
- Landing: `src/screens/Landing.jsx` + `src/landing/celu.html` y `compu.html` (sacados del brandbook L1/L2). La ve solo quien entra sin sesión desde el navegador a `/`; la app instalada, los links /r/ y /regalo/ y `/?entrar` van directo al login.
- Código: https://github.com/K1000A07/teca (rama main; Vercel publica solo en cada push)
- Base de datos y login: Supabase, proyecto `oeppdldydozrraebsquz`
- Hosting y funciones: Vercel, proyecto k1000a07/teca
- Brandbook y diseño de pantallas: artifact de Claude "teca — Brandbook" (páginas: Brandbook, Decoraciones, Estantería, App, Recorrido)

Claves: la publishable key de Supabase y la clave pública VAPID están en el código (son públicas). Las secretas están en Vercel → Environment Variables: `VAPID_PRIVATE_KEY`, `TMDB_KEY`, `GOOGLE_BOOKS_KEY`. Nunca pedir ni guardar la service_role key ni la contraseña de la base.

## Stack
- Vite + React 18 (JavaScript), sin router: navegación propia con un stack de pantallas en `src/App.jsx`.
- Supabase JS v2: auth por mail y contraseña, Postgres con RLS, Storage (bucket `avatars`, también para tapas y fotos de portarretratos).
- Funciones en `/api` (Vercel, ESM): son 9 y el plan gratis permite máximo 12. Ojo: cada archivo que no empieza con `_` cuenta como función. `search.js` (pelis y series con TMDB, con iTunes de respaldo; con `?tipo=libros` busca libros en Google Books + Open Library), `links.js` (vista previa de links de regalo y de invitación; `vercel.json` manda `/regalo/` y `/r/` acá), `contacto.js` (mail de "Escribinos"; con `?tipo=resuelto` avisa que se resolvió, usando `_mail-resuelto.js`), `alta.js` (bienvenida), `titulo-es.js`, `places.js`, `push.js` (notificaciones del admin), `push-auto.js` (avisos automáticos y reporte del desafío con `?tipo=reporte`), `notify-save.js` (aviso cuando alguien guarda algo tuyo).
- PWA: `public/manifest.webmanifest`, `public/sw.js` (push), íconos en `public/icons`.
- Marca: lima #E6F04A, celeste #A9C6F2, celda #E3EDFB, tinta #141210. Tipografías Bricolage Grotesque (300/800) e Instrument Serif itálica (la palabra "teca" siempre en serif itálica minúscula).

## Archivos clave
- `src/App.jsx`: estado global (ctx), carga de datos, tutorial y novedades, hojas.
- `src/shelf.jsx`: estantería con lugar libre (shelf_row/shelf_x), pilas de libros acostados, decos arriba de pilas, arrastrar y soltar.
- `src/deco/art.js`: librería de decoraciones en SVG (plantas, velas, gatos, tazas, objetos, cuadros). La misma que usa el brandbook.
- `src/decos.jsx`: catálogo, precios y dibujo de decos. `src/screens/Arrange.jsx`: modo acomodar y tienda.
- `src/browse.jsx`: buscador, filtro y vista lista. `src/save.js`: guardar para después (+2 tecoins al dueño).
- `src/screens/Detail.jsx`: tarjeta del título (deslizar a los costados entre títulos, para abajo para cerrar).
- `src/screens/Tutorial.jsx`: tutorial de 8 pasos y novedades (`NEWS_KEY`).
- `src/screens/Admin.jsx` + `Kanban.jsx` + `Work.jsx` + `Board.jsx`: panel con "La app" (resumen, usuarios, actividad, notificaciones, links de regalo) y "Tablero de trabajo" (tareas tipo Trello, contenido para redes con reporte, presupuesto y gastos, documentos, versión anterior).
- `supabase/`: un archivo SQL por cambio (02 al 23). `ACTUALIZAR.sql` junta del 11 al 23 y se puede correr más de una vez.

## Cómo se trabaja
- Cambios de base de datos: un SQL nuevo en `supabase/NN_nombre.sql` (idempotente: `if not exists`, `drop ... if exists`) y sumarlo a `ACTUALIZAR.sql`. Cami lo pega en el SQL Editor de Supabase. Avisarle siempre qué correr.
- Probar antes de subir: `npm run build`, `npx vite preview` y Playwright con Supabase simulado (interceptar `*.supabase.co` y poner la sesión en localStorage `sb-oeppdldydozrraebsquz-auth-token`).
- Tarjetas que suben desde abajo (canje, detalle, regalos, etc.): siempre con `<Sheet>` de `src/ui.jsx`, que se cierra deslizando para abajo. No usar `confirm()` del navegador para confirmar canjes.
- Novedades al abrir la app: usar `<NovedadVentana>` de `src/screens/Novedad.jsx` (tarjeta centrada con cinta lima "NUEVO" inclinada, imagen/logos arriba, título, texto, botón lima y "Ahora no"). Ejemplo: `src/screens/ImportVentana.jsx`. Cuándo se muestra se resuelve en `App.jsx` (clave nueva en `tour_seen`; una vez; nunca en una sesión con otro tutorial: `sessionStorage teca.tutoSesion`; no a quien ya hizo la acción).
- Subir: commit y push a main. Vercel publica en un par de minutos.

## Estado al 20/11/2026
- Marca "teca" presentada en el INPI el 20/11/2026: denominativa, a nombre de Camila Manucci, clases 9 y 45. e-Recauda 202600176665. Pagado $84.086. La clase 42 no se presentó porque existe "Tecas" (arquitectura, con algo de software) vigente en la 42.
- Ya se puede usar teca™. La ® recién cuando se otorgue.
- Pendiente que Cami corra `supabase/ACTUALIZAR.sql` (decoraciones nuevas, lugar libre, catálogo de libros, teca principal, premio por guardar, tablero, tareas, contenido, presupuesto, gastos y documentos).
- Próximos pasos (están en el tablero del panel): Gmail de teca, reservar usuarios en redes, dominio teca.com.ar / teca.ar, AAIP, términos y condiciones, juntar 15 testers, empezar a publicar contenido. App para tiendas (Capacitor, Google Play USD 25, Apple USD 99/año) desde marzo 2027.
- Decos de regalo teca (29/11/2026): claqueta, pochoclos y casete (`src/deco/art.js` GIFTS, kinds `regalo/...`, precio 0, no están en la tienda). Las da la base con `reclamar_regalo_teca()` mientras `now() < regalo_teca_hasta()`: desde el 31 no tiene fecha de fin (infinity) hasta que Cami diga; la fecha se cambia en `supabase/31_primera_edicion.sql`. Moñito hasta la primera vez que se pone en el estante (columna `estrenada`). Tarjeta de la tienda una sola vez (`regalo_tienda` en tour_seen). Las decos se arrastran desde la bandeja al estante (también se ponen con un toque). Tutorial aparte en `src/screens/GiftTour.jsx` (visto = `regalo1` en tour_seen): cuentas existentes al abrir, nuevas al cargar su primer título. En los textos de la app nunca se dice "beta".
- Estante de primera edición (29/11/2026): estantito con libros y plantita debajo de la foto de quienes llegaron desde el principio (por ahora todas las cuentas, mientras `regalo_teca_hasta()` no tenga fecha). Columnas `primera_edicion` (la pone la base, no se puede cambiar desde la app) e `insignia_visible` (apagado por defecto: se prende desde el tutorial con "Activarlo" o desde la hoja) en `supabase/31_primera_edicion.sql`; el ranking las devuelve. Dibujo en `src/estante.jsx`; las versiones por fecha están apagadas (`FECHAS_ON = false`) hasta tener los diseños finales (las de prueba se ven con `?estante=navidad`). Lo dibuja `<Avatar>` (no en fotos de menos de 28 px ni con `plain`). Tutorial una sola vez al entrar a Perfil (`estante1` en tour_seen, nunca en la misma sesión que el tutorial de estantes) y hoja "Profile frame" (solo el interruptor Mostrar; después van las variantes por fecha) manteniendo apretada la foto, en `src/screens/EstanteTour.jsx`.
- Escribinos (29/11/2026): botón en Perfil y en Ajustes › La app → `src/screens/Contact.jsx` (motivo, mensaje, hasta 3 fotos en el bucket avatars). Se guarda en `contact_messages` (`supabase/32_contacto.sql`) y `api/contacto.js` manda el mail a contactoappteca@gmail.com por Brevo con asunto "[teca · sugerencias] ..." (en Gmail se filtra a la etiqueta Sugerencias). Panel › Mensajes (`src/screens/Messages.jsx`, permiso `mensajes`): abrir pasa a Leído; Resuelto con casilla opcional "Avisarle por mail" → `api/contacto.js?tipo=resuelto` con el diseño de `api/_mail-resuelto.js` (vista en `mail/mail-resuelto.html`).
- Avisos automáticos (30/11/2026): panel › Notificaciones › Automáticas (`src/screens/AutoPush.jsx`). Reglas en `push_rules` con piezas combinables (cuándo: alta / inactivo / fecha; a quién: origen, celu, títulos, amigos). Supabase revisa cada 15 min con pg_cron (`run_push_rules()`) y llama a `api/push-auto.js` con la clave `CRON_SECRET` (en Vercel y en `private_settings` de Supabase; nunca en el repo). Cada persona recibe cada regla una vez (`push_rule_sends`). También se mide celu, app instalada y estado de avisos (`set_device`, `src/device.js`) y se ve en Resumen y Usuarios. SQL: `supabase/33_avisos_automaticos.sql`.
- Desafíos (2/12/2026): primero "Finde largo en teca" (se anota desde el 2/12, cuenta del sáb 5 al mar 8 de diciembre). Quién lo ve se elige con la palabra 'yo' / 'todos' en la línea del desafío de `supabase/40_desafios.sql` (cambiarla y volver a correr el archivo). 250 tecoins: 4 días × 10, 1 libro o serie 50, 3 pelis × 20, sumar a alguien con tu link 50 (la primera persona; esa no da los 30 de invitación, las demás sí), bonus 50 al 100%. El % sale de las 4 tareas. La base marca el día y da los tecoins en `desafio_actual()`; ranking con `desafio_ranking()` (empate: primero quien terminó antes). App: `src/screens/Desafio.jsx` (tarjeta en Conecta, pantalla, ventana al abrir con `desafio_<id>` en tour_seen, avance animado al cargar un título y festejo con `desafio_ok_<id>`). Diseño en el artifact "teca — Desafíos". Banners con foto y frase ("finde largo y tu cuerpo lo sabe", Bricolage 800, interletrado −0,1em, interlineado 0,82, en blanco, alineada con el texto de la tarjeta/pantalla) en `BANNERS` de `Desafio.jsx`, fotos ya recortadas en `public/desafio/` (Safari no soporta object-view-box); diseño en el artifact "teca — Banners del desafío". Un desafío sin banner usa la ilustración. Toda la tarjeta de Conecta abre el desafío.
- Publicidad (3/12/2026): panel › Publicidad (`src/screens/Ads.jsx`, permiso `impresiones`) con Avisos (8 formatos del doc "teca — Espacios publicitarios"; ID tipo BN-0001; fechas, peso 1-3, tope por día, pausa), Estadísticas (vistas ≥1 s en pantalla, personas, toques, CTR, tiempo, por día/ubicación/edad/zona/celu; reporte PDF) y Pantallas (impresiones de siempre). Base `supabase/43_publicidad.sql` (tablas `ads`, `ad_events`, bucket `ads`). App: `src/ads.jsx` — `AdSlot` en hoja de carga (`sumaste`), Tecoins y buscador (hoja Agregar); `AperturaAd` aparece apenas carga la app, entre la portada y la biblioteca, sin importar tutoriales, se cierra a los 3 s (App.jsx busca el aviso mientras se ve la portada, hasta 2,5 s). Los avisos NO llevan etiqueta "Publicidad" ni "Patrocinado" (decisión de Cami). Promo, evento, beneficio y «Conseguilo en…» se cargan y programan pero todavía no se muestran (Próximamente).
- Desafío medido como aviso (3/12/2026): cada desafío tiene su aviso formato `desafio` (DS-xxxx, se crea solo con un trigger) en Publicidad › Avisos. La app mide vistas y toques de la ventana, la tarjeta de Conecta y la pantalla (`useDesafioAd` + `useViewTracking` de `src/ads.jsx`). Estadísticas muestra embudo, retener, atraer y títulos (`admin_desafio_stats` / `desafio_stats_core`). Al terminar, pg_cron (todos los días 10:07) manda el reporte por mail con `api/push-auto.js?tipo=reporte` (a /api/desafio-reporte lo redirige vercel.json; HTML en `src/desafioReporte.js`; el plan Hobby de Vercel permite como mucho 12 funciones en /api) a `private_settings.reporte_mail` (contactoappteca@gmail.com). SQL: `supabase/44_desafio_medicion.sql` (también arregla el permiso de la secuencia `ad_code_seq` que hacía fallar al guardar avisos).
- Ideas con fecha: decos de Navidad (8/12), tu año en teca / top 3 (15/12), la caja 2026 al pasar de año (1/1), prode de los Oscar, Feria del Libro, Día del Libro, Día del Amigo, Halloween.
- Para programar después: (1) panel de banners de marcas en /admin (subir JPG, marca, link, ubicación, fecha de inicio/fin, frecuencia, pausar, vistas y toques por banner; tabla nueva + bucket de Storage; reutiliza ad_impressions). (2) Sección "Marcas" en la landing ("Tu marca en teca", próximamente, "¿Querés aparecer en teca? Escribinos", más una línea de Empresas); falta definir mail o WhatsApp de contacto. (3) Teca para empresas (club privado de la empresa, premios propios, reporte agregado): a definir, ver conversación.
- Ideas sin fecha: compartir la teca en historias, clubes de lectura, escanear código de barras, Biblioteca Nacional de España como fuente de libros, aviso cuando un amigo termina algo que guardaste, desafío de lectura del año.

## Equipo y flujo de trabajo
Quien lee esto en la sesión principal es la coordinadora. Los especialistas están en `.claude/agents/`: diseno, programacion, contenido y comercial. Cami solo corrige y da ok; no tiene que copiar ni pasar cosas a mano.

Flujo por defecto para un pedido que toca la app (ej. "necesito un mail"):
1. La coordinadora entiende el pedido y se lo pasa al agente de **diseno** (o **contenido** si es solo texto).
2. Muestra el resultado a Cami (imagen o vista previa) y espera su ok. Si corrige, vuelve al paso 1.
3. Con el ok, pasa el trabajo a **programacion** con lo aprobado.
4. Revisa lo que entregó programacion (build, que se vea como se aprobó) y le cuenta a Cami en pocas líneas.
5. Subir a main (push) y cualquier cosa que se publique o envíe a otras personas: solo con el ok de Cami.

Tareas comerciales: **comercial** redacta, **diseno** arma lo visual, Cami aprueba, y recién ahí se envía.
Si un agente devuelve una duda, la coordinadora se la pasa a Cami en una sola pregunta clara.
