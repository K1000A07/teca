// Navidad 2026: decos navideñas en la tienda, luces en los estantes, marcos de perfil y ventana de novedad.
// Todo se apaga solo el 1 de enero de 2027 a las 00:00 de Argentina (lo canjeado queda).
// Para probar fuera de fecha: ?navidad=1 en la dirección (o ?navidad=0 para verla apagada).
// La misma fecha está en la base: navidad_hasta() en supabase/52_navidad.sql.
export const NAVIDAD_HASTA = Date.parse('2027-01-01T00:00:00-03:00')

export function navidadActiva(now = Date.now()) {
  const f = typeof location !== 'undefined' && new URLSearchParams(location.search).get('navidad')
  if (f === '1') return true
  if (f === '0') return false
  return now < NAVIDAD_HASTA
}

// Ícono navideño (muérdago) en la pestaña del navegador mientras dure la Navidad.
// En la app ya instalada en el inicio del celu el ícono no cambia (iPhone nunca; Android solo si la persona acepta).
export function iconoNavidad() {
  if (typeof document === 'undefined' || !navidadActiva()) return
  document.querySelectorAll('link[rel="icon"]').forEach((l) => { l.href = '/icons/navidad/favicon-64.png'; l.type = 'image/png'; l.removeAttribute('sizes') })
}
