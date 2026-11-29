// Panel › Mensajes: al marcar un mensaje como resuelto con "Avisarle por mail" tildado,
// le manda a la persona el mail de api/_mail-resuelto.js por Brevo y guarda cuándo se avisó.
// Solo lo puede usar alguien del equipo con el permiso "mensajes" (se chequea con su propio token).
import { mailResuelto, asunto } from './_mail-resuelto.js'

const SUPABASE_URL = 'https://oeppdldydozrraebsquz.supabase.co'
const SUPABASE_KEY = 'sb_publishable_St106bWGOlC32-woOSJipw_bizgRilX'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Usá POST' })
  const token = (req.headers.authorization || '').replace('Bearer ', '')
  if (!token) return res.status(401).json({ error: 'Falta sesión' })
  const id = req.body?.id
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: 'Falta el mensaje' })
  const h = { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' }

  const rpc = await fetch(`${SUPABASE_URL}/rest/v1/rpc/has_perm`, { method: 'POST', headers: h, body: JSON.stringify({ p: 'mensajes' }) })
  if (!rpc.ok || (await rpc.json()) !== true) return res.status(403).json({ error: 'Sin permiso' })

  const rm = await fetch(`${SUPABASE_URL}/rest/v1/contact_messages?id=eq.${id}&select=*`, { headers: h })
  const [m] = rm.ok ? await rm.json() : []
  if (!m) return res.status(404).json({ error: 'No está el mensaje' })
  if (m.notified_at) return res.status(200).json({ ok: true, ya: true })
  if (!m.email) return res.status(200).json({ ok: false, motivo: 'El mensaje no tiene mail' })

  const key = process.env.BREVO_API_KEY
  // Diagnóstico: largo y comienzo de la clave que ve Vercel (nunca la clave completa)
  if (!key) return res.status(200).json({ ok: false, motivo: 'Falta BREVO_API_KEY' })
  const pista = `clave: ${key.length} caracteres, empieza con "${key.slice(0, 8)}"`
  const rp = await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${m.user_id}&select=name`, { headers: h })
  const [p] = rp.ok ? await rp.json() : []
  const nombre = (p?.name || '').split(' ')[0]

  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': key, 'Content-Type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: 'teca', email: process.env.BREVO_SENDER_EMAIL || 'no-responder@appteca.com.ar' },
      to: [{ email: m.email, name: p?.name || undefined }],
      replyTo: { email: 'contactoappteca@gmail.com', name: 'teca' },
      subject: asunto(m.motivo),
      htmlContent: mailResuelto({ nombre, motivo: m.motivo, mensaje: m.body }),
      tags: ['sugerencias-resuelto'],
    }),
  }).catch(() => null)
  if (!r?.ok) {
    // Devolver lo que dice Brevo (ej. remitente sin verificar) para verlo en el panel
    const det = r ? await r.json().catch(() => ({})) : {}
    return res.status(200).json({ ok: false, motivo: `Brevo: ${det.message || det.code || (r ? r.status : 'sin respuesta')} (${pista})` })
  }

  await fetch(`${SUPABASE_URL}/rest/v1/contact_messages?id=eq.${id}`, { method: 'PATCH', headers: h, body: JSON.stringify({ notified_at: new Date().toISOString() }) })
  res.status(200).json({ ok: true })
}
