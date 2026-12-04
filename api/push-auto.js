// También manda el reporte de un desafío por mail (/api/desafio-reporte se redirige acá con ?tipo=reporte,
// porque el plan gratis de Vercel permite como mucho 12 funciones).
// Avisos automáticos: lo llama Supabase cada 15 minutos (supabase/33_avisos_automaticos.sql)
// con la lista de celus a los que les toca una regla. Se protege con la clave CRON_SECRET de Vercel.
import * as webpush from 'web-push'
import { reporteHtml } from '../src/desafioReporte.js'
const SUPABASE_URL = 'https://oeppdldydozrraebsquz.supabase.co'
const SUPABASE_KEY = 'sb_publishable_St106bWGOlC32-woOSJipw_bizgRilX'
const VAPID_PUBLIC = 'BGEwAkOdLwBCGGv7i3gsWZImaz57Poao1-sPK86e7_3-HQpL3eqhIfA6ulYDKLjcMz6O50NSl_ljUq4OoVO51EM'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Usá POST' })
  if (req.query?.tipo === 'reporte') return reporte(req, res)
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers['x-cron-secret'] !== secret) return res.status(401).json({ error: 'No autorizado' })
  if (!process.env.VAPID_PRIVATE_KEY) return res.status(500).json({ error: 'Falta VAPID_PRIVATE_KEY' })
  const items = Array.isArray(req.body?.items) ? req.body.items : []
  webpush.setVapidDetails('mailto:contactoappteca@gmail.com', VAPID_PUBLIC, process.env.VAPID_PRIVATE_KEY)
  let sent = 0, gone = 0
  await Promise.all(items.map(async (s) => {
    const payload = JSON.stringify({ title: String(s.title || 'teca').slice(0, 80), body: String(s.body || '').slice(0, 200), url: s.url || '/app' })
    try { await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, payload, { TTL: 86400 }); sent++ }
    catch (e) {
      if (e.statusCode === 404 || e.statusCode === 410) {
        gone++
        await fetch(`${SUPABASE_URL}/rest/v1/rpc/cron_push_remove`, { method: 'POST', headers: { apikey: SUPABASE_KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p_secret: secret, p_endpoint: s.endpoint }) }).catch(() => {})
      }
    }
  }))
  res.status(200).json({ sent, gone, total: items.length })
}

// Reporte de un desafío al terminar (lo llama run_desafio_reportes en supabase/44_desafio_medicion.sql)
async function reporte(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Usá POST' })
  const secret = process.env.CRON_SECRET
  if (!secret || req.headers['x-cron-secret'] !== secret) return res.status(401).json({ error: 'No autorizado' })
  const key = process.env.BREVO_API_KEY
  if (!key) return res.status(200).json({ ok: false, motivo: 'Falta BREVO_API_KEY' })
  const { to, stats } = req.body || {}
  if (!stats?.titulo) return res.status(400).json({ error: 'Faltan los datos' })
  const sender = process.env.BREVO_SENDER_EMAIL || 'no-responder@appteca.com.ar'
  const r = await fetch('https://api.brevo.com/v3/smtp/email', {
    method: 'POST',
    headers: { 'api-key': key, 'Content-Type': 'application/json', accept: 'application/json' },
    body: JSON.stringify({
      sender: { name: 'teca', email: sender },
      to: [{ email: to || 'contactoappteca@gmail.com', name: 'teca' }],
      subject: `[teca · reporte] ${stats.titulo}`,
      htmlContent: reporteHtml(stats),
      tags: ['reporte-desafio'],
    }),
  }).catch(() => null)
  if (r?.ok) return res.status(200).json({ ok: true })
  const det = r ? await r.json().catch(() => ({})) : {}
  return res.status(200).json({ ok: false, motivo: `Brevo: ${det.message || det.code || r?.status || 'sin respuesta'}` })
}
