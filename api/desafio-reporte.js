// Reporte de un desafío por mail al terminar. Lo llama Supabase (run_desafio_reportes en supabase/44_desafio_medicion.sql)
// con los números ya calculados. Se protege con CRON_SECRET y sale por Brevo.
import { reporteHtml } from '../src/desafioReporte.js'

export default async function handler(req, res) {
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
