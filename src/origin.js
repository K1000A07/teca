// De dónde llega cada persona que se hace cuenta (lo ve el panel en Usuarios y en Resumen).
// Se guarda la primera vez que entra a teca en este navegador, y al crear la cuenta viaja
// en los datos del usuario de Supabase, así no se pierde si confirma el mail en otro navegador.
//   invitacion: link personal /r/usuario     regalo: link de regalo /regalo/codigo
//   landing: entró por appteca.com.ar         app: desde la app instalada
//   directo: entró directo a /app o al login
const KEY = 'teca.src'
const FUERTES = ['invitacion', 'regalo']

export function saveOrigin(via, code) {
  try {
    const prev = JSON.parse(localStorage.getItem(KEY) || 'null')
    // Un link de invitación o de regalo pesa más que haber entrado antes por la landing
    if (prev && (FUERTES.includes(prev.via) || !FUERTES.includes(via))) return
    let web = ''
    try { const h = new URL(document.referrer).hostname; if (h && h !== location.hostname) web = h.replace(/^www\./, '') } catch {}
    localStorage.setItem(KEY, JSON.stringify({ via, code: code || '', web, at: new Date().toISOString() }))
  } catch {}
}

// Lo que se manda en signUp (options.data). gift y ref también, por si confirma en otro navegador.
export function originForSignup() {
  let o = null
  try { o = JSON.parse(localStorage.getItem(KEY) || 'null') } catch {}
  const d = {}
  if (o?.via) { d.origen = o.via; if (o.code) d.origen_codigo = o.code; if (o.web) d.origen_web = o.web }
  try {
    const gift = localStorage.getItem('teca.gift'); if (gift) d.gift = gift
    const ref = localStorage.getItem('teca.ref'); if (ref) d.ref = ref
  } catch {}
  return d
}
