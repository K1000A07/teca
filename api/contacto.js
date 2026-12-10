// Se llama después de guardar un mensaje del formulario "Escribinos".
// Manda un mail a contactoappteca@gmail.com con Brevo (asunto con "[teca · sugerencias]" para el filtro de Gmail).
// Si falta la clave de Brevo, el mensaje igual queda en el panel (Mensajes).
// Con ?tipo=resuelto hace lo de api/_mail-resuelto.js: avisa a la persona que su mensaje ya se resolvió
// (Panel › Mensajes, con "Avisarle por mail"). Con ?tipo=comercio recibe el formulario de /comercios (sin sesión).
// Juntas así el plan gratis de Vercel cuenta una sola función.
import { mailResuelto, asunto } from './_mail-resuelto.js'

const SUPABASE_URL = 'https://oeppdldydozrraebsquz.supabase.co'
const SUPABASE_KEY = 'sb_publishable_St106bWGOlC32-woOSJipw_bizgRilX'
const MOTIVO = { idea: 'Una idea', error: 'Algo no anda', otra: 'Otra cosa' }
const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

export default async function handler(req, res) {
  if (req.query?.tipo === 'resuelto') return resuelto(req, res)
  if (req.query?.tipo === 'comercio') return comercio(req, res)
  if (req.method !== 'POST') return res.status(405).json({ error: 'Usá POST' })
  const token = (req.headers.authorization || '').replace('Bearer ', '')
  if (!token) return res.status(401).json({ error: 'Falta sesión' })
  const id = req.body?.id
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) return res.status(400).json({ error: 'Falta el mensaje' })

  const h = { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` }
  const ru = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: h })
  if (!ru.ok) return res.status(401).json({ error: 'Sesión inválida' })
  const user = await ru.json()

  // El mensaje se lee con el token de la persona: RLS solo deja leer los propios
  const rm = await fetch(`${SUPABASE_URL}/rest/v1/contact_messages?id=eq.${id}&user_id=eq.${user.id}&select=*`, { headers: h })
  const [m] = rm.ok ? await rm.json() : []
  if (!m) return res.status(404).json({ error: 'No está el mensaje' })
  const rp = await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${user.id}&select=name,username`, { headers: h })
  const [p] = rp.ok ? await rp.json() : []

  const key = process.env.BREVO_API_KEY
  if (!key) return res.status(200).json({ ok: false, motivo: 'Falta BREVO_API_KEY' })
  const to = process.env.CONTACT_TO || 'contactoappteca@gmail.com'
  const sender = process.env.BREVO_SENDER_EMAIL || 'no-responder@appteca.com.ar'
  const quien = p?.username ? `@${p.username}` : user.email
  const fotos = (m.photos || []).map((u) => `<a href="${esc(u)}"><img src="${esc(u)}" alt="" style="width:160px;height:160px;object-fit:cover;border-radius:12px;margin:0 8px 8px 0"></a>`).join('')
  const html = `<div style="font-family:Arial,sans-serif;color:#141210;max-width:560px">
  <p style="display:inline-block;background:#E6F04A;padding:4px 10px;border-radius:99px;font-weight:bold;font-size:13px;margin:0">${esc(MOTIVO[m.motivo] || m.motivo)}</p>
  <p style="font-size:16px;line-height:1.5;white-space:pre-wrap;margin:16px 0">${esc(m.body)}</p>
  ${fotos ? `<div>${fotos}</div>` : ''}
  <hr style="border:0;border-top:1px solid #ddd;margin:20px 0">
  <p style="font-size:13px;color:#666;margin:0">${esc(p?.name || '')} · ${esc(quien)} · ${esc(user.email)}<br>${esc(m.device || '')}<br>Respondé este mail para contestarle. También está en el panel › Mensajes.</p>
</div>`

  try {
    const r = await fetch('https://api.brevo.com/v3/smtp/email', {
      method: 'POST',
      headers: { 'api-key': key, 'Content-Type': 'application/json', accept: 'application/json' },
      body: JSON.stringify({
        sender: { name: 'teca', email: sender },
        to: [{ email: to, name: 'teca' }],
        replyTo: { email: user.email, name: p?.name || quien },
        subject: `[teca · sugerencias] ${MOTIVO[m.motivo] || 'Mensaje'} de ${quien}`,
        htmlContent: html,
        tags: ['sugerencias'],
      }),
    })
    if (r.ok) return res.status(200).json({ ok: true })
    const det = await r.json().catch(() => ({}))
    return res.status(200).json({ ok: false, motivo: `Brevo: ${det.message || det.code || r.status}` })
  } catch {
    return res.status(200).json({ ok: false })
  }
}

// ?tipo=resuelto · Panel › Mensajes: al marcar un mensaje como resuelto con "Avisarle por mail" tildado,
// le manda a la persona el mail de api/_mail-resuelto.js por Brevo y guarda cuándo se avisó.
// Solo lo puede usar alguien del equipo con el permiso "mensajes" (se chequea con su propio token).
async function resuelto(req, res) {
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

// ?tipo=comercio · Formulario de appteca.com.ar/comercios (sin sesión).
// Guarda la solicitud con comercio_solicitar() (supabase/56_comercios.sql), avisa a contactoappteca@gmail.com
// con asunto "[teca · comercios] Nombre" (filtro de Gmail → etiqueta Comercios) y le confirma al comercio.
// Si falta la clave de Brevo, la solicitud igual queda en panel › Comercios.
async function comercio(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Usá POST' })
  const b = req.body || {}
  if (b.web) return res.status(200).json({ ok: true }) // campo trampa: lo completan solo los robots
  const h = { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}`, 'Content-Type': 'application/json' }
  const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/comercio_solicitar`, {
    method: 'POST', headers: h,
    body: JSON.stringify({ p_comercio: b.comercio, p_rubro: b.rubro, p_donde: b.donde, p_instagram: b.instagram, p_nombre: b.nombre, p_whatsapp: b.whatsapp, p_email: b.email, p_idea: b.idea }),
  }).catch(() => null)
  if (!r?.ok) {
    const det = r ? await r.json().catch(() => ({})) : {}
    // Solo se muestran los mensajes propios de comercio_solicitar() (raise exception = P0001); el resto, genérico
    return res.status(400).json({ error: det.code === 'P0001' && det.message ? det.message : 'No se pudo enviar. Probá de nuevo en un rato o escribinos a contactoappteca@gmail.com.' })
  }

  const key = process.env.BREVO_API_KEY
  if (!key) return res.status(200).json({ ok: true, mail: false })
  const sender = { name: 'teca', email: process.env.BREVO_SENDER_EMAIL || 'no-responder@appteca.com.ar' }
  const to = process.env.CONTACT_TO || 'contactoappteca@gmail.com'
  const fila = (k, v) => v ? `<tr><td style="padding:4px 12px 4px 0;color:#666">${k}</td><td style="padding:4px 0"><b>${esc(v)}</b></td></tr>` : ''
  const wa = String(b.whatsapp || '').replace(/\D/g, '')
  const interno = `<div style="font-family:Arial,sans-serif;color:#141210;max-width:560px">
  <p style="display:inline-block;background:#E6F04A;padding:4px 10px;border-radius:99px;font-weight:bold;font-size:13px;margin:0">Comercio nuevo</p>
  <h2 style="margin:14px 0 10px">${esc(b.comercio)}</h2>
  <table style="font-size:15px;border-collapse:collapse">${fila('Rubro', b.rubro)}${fila('Dónde', b.donde)}${fila('Instagram', b.instagram)}${fila('Contacto', b.nombre)}${fila('WhatsApp', b.whatsapp)}${fila('Mail', b.email)}${fila('Idea de beneficio', b.idea)}</table>
  ${wa ? `<p style="margin:18px 0"><a href="https://wa.me/${wa.length <= 10 ? '549' + wa : wa}" style="background:#141210;color:#fff;padding:10px 16px;border-radius:99px;text-decoration:none;font-weight:bold">Escribir por WhatsApp</a></p>` : ''}
  <p style="font-size:13px;color:#666">También está en el panel › Comercios. Respondé este mail para escribirle.</p>
</div>`
  const confirma = `<div style="font-family:Arial,sans-serif;color:#141210;max-width:520px;margin:0 auto;padding:24px">
  <p style="font-family:Georgia,serif;font-style:italic;font-size:34px;margin:0">teca</p>
  <h1 style="font-size:28px;margin:24px 0 10px">¡Ya te anotamos!</h1>
  <p style="font-size:16px;line-height:1.5">Hola${b.nombre ? ' ' + esc(String(b.nombre).split(' ')[0]) : ''}, recibimos los datos de <b>${esc(b.comercio)}</b>. Te escribimos por WhatsApp en los próximos días para armar tu beneficio juntos.</p>
  <p style="font-size:16px;line-height:1.5">Sumarte a teca es sin cargo: vos ponés un beneficio y la gente lo canjea con los tecoins que junta usando la app.</p>
  <p style="font-size:14px;color:#666;margin-top:28px">Si tenés alguna duda, respondé este mail.</p>
</div>`
  const send = (body) => fetch('https://api.brevo.com/v3/smtp/email', { method: 'POST', headers: { 'api-key': key, 'Content-Type': 'application/json', accept: 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
  await Promise.all([
    send({ sender, to: [{ email: to, name: 'teca' }], replyTo: { email: b.email, name: b.nombre || b.comercio }, subject: `[teca · comercios] ${String(b.comercio).slice(0, 80)}`, htmlContent: interno, tags: ['comercios'] }),
    send({ sender, to: [{ email: b.email, name: b.nombre || undefined }], replyTo: { email: 'contactoappteca@gmail.com', name: 'teca' }, subject: 'Ya te anotamos en teca', htmlContent: confirma, tags: ['comercios-confirmacion'] }),
  ])
  res.status(200).json({ ok: true })
}
