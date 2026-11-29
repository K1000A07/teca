// Se llama después de guardar un mensaje del formulario "Escribinos".
// Manda un mail a contactoappteca@gmail.com con Brevo (asunto con "[teca · sugerencias]" para el filtro de Gmail).
// Si falta la clave de Brevo, el mensaje igual queda en el panel (Mensajes).
const SUPABASE_URL = 'https://oeppdldydozrraebsquz.supabase.co'
const SUPABASE_KEY = 'sb_publishable_St106bWGOlC32-woOSJipw_bizgRilX'
const MOTIVO = { idea: 'Una idea', error: 'Algo no anda', otra: 'Otra cosa' }
const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

export default async function handler(req, res) {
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
