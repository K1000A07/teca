// Avisos automáticos: lo llama Supabase cada 15 minutos (supabase/33_avisos_automaticos.sql)
// con la lista de celus a los que les toca una regla. Se protege con la clave CRON_SECRET de Vercel.
import * as webpush from 'web-push'
const SUPABASE_URL = 'https://oeppdldydozrraebsquz.supabase.co'
const SUPABASE_KEY = 'sb_publishable_St106bWGOlC32-woOSJipw_bizgRilX'
const VAPID_PUBLIC = 'BGEwAkOdLwBCGGv7i3gsWZImaz57Poao1-sPK86e7_3-HQpL3eqhIfA6ulYDKLjcMz6O50NSl_ljUq4OoVO51EM'

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Usá POST' })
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
