// Se llama al terminar de crear el perfil: manda el mail de bienvenida con Brevo
// y, si la persona tildó novedades, la suma a la lista de contactos.
const SUPABASE_URL = 'https://oeppdldydozrraebsquz.supabase.co'
const SUPABASE_KEY = 'sb_publishable_St106bWGOlC32-woOSJipw_bizgRilX'
const BREVO = 'https://api.brevo.com/v3'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Usá POST' })
  const token = (req.headers.authorization || '').replace('Bearer ', '')
  if (!token) return res.status(401).json({ error: 'Falta sesión' })

  // Quién es, según Supabase (no confiamos en lo que mande el cliente)
  const ru = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` } })
  if (!ru.ok) return res.status(401).json({ error: 'Sesión inválida' })
  const user = await ru.json()
  // Gmail: ana.perez@ y anaperez@ son la misma casilla; Brevo las guarda como un solo contacto
  const raw = (user?.email || '').trim().toLowerCase()
  const [uname, dom] = raw.split('@')
  const email = dom === 'gmail.com' || dom === 'googlemail.com' ? `${uname.split('+')[0].replace(/\./g, '')}@gmail.com` : raw
  if (!email) return res.status(400).json({ error: 'Sin mail' })

  // Su perfil (con su propio token, así RLS la deja leer)
  const rp = await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${user.id}&select=name,news_consent`, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` } })
  const [profile] = rp.ok ? await rp.json() : []
  const name = (profile?.name || '').split(' ')[0]

  const key = process.env.BREVO_API_KEY
  if (!key) return res.status(200).json({ ok: false, motivo: 'Falta BREVO_API_KEY' })
  const headers = { 'api-key': key, 'Content-Type': 'application/json', accept: 'application/json' }
  const out = { welcome: false, lista: false }

  // Mail de bienvenida: plantilla transaccional de Brevo (le llega a todas las cuentas nuevas).
  // Se prende con BREVO_WELCOME=on y BREVO_WELCOME_TEMPLATE_ID=<ID de la plantilla> en Vercel.
  const sender = process.env.BREVO_SENDER_EMAIL || 'no-responder@appteca.com.ar'
  const templateId = Number(process.env.BREVO_WELCOME_TEMPLATE_ID)
  if (process.env.BREVO_WELCOME === 'on' && templateId) try {
    const w = await fetch(`${BREVO}/smtp/email`, {
      method: 'POST', headers,
      body: JSON.stringify({ templateId, params: { NOMBRE: name }, sender: { name: 'teca', email: sender }, to: [{ email, name: profile?.name || undefined }], replyTo: { email: 'contactoappteca@gmail.com', name: 'teca' } }),
    })
    out.welcome = w.ok
  } catch {}

  // Lista de novedades, solo si tildó la casilla
  if (profile?.news_consent && process.env.BREVO_LIST_ID) {
    try {
      const c = await fetch(`${BREVO}/contacts`, {
        method: 'POST', headers,
        body: JSON.stringify({ email, attributes: { NOMBRE: profile?.name || '' }, listIds: [Number(process.env.BREVO_LIST_ID)], updateEnabled: true }),
      })
      out.lista = c.ok || c.status === 204
    } catch {}
  }
  res.status(200).json(out)
}
