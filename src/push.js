import { sb } from './supabase.js'
export const VAPID_PUBLIC = 'BGEwAkOdLwBCGGv7i3gsWZImaz57Poao1-sPK86e7_3-HQpL3eqhIfA6ulYDKLjcMz6O50NSl_ljUq4OoVO51EM'
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
const b64 = (s) => { const p = '='.repeat((4 - (s.length % 4)) % 4); const r = atob((s + p).replace(/-/g, '+').replace(/_/g, '/')); return Uint8Array.from([...r].map((c) => c.charCodeAt(0))) }

export async function pushStatus() {
  if (!pushSupported()) return 'unsupported'
  if (Notification.permission === 'denied') return 'denied'
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  return sub ? 'on' : 'off'
}
export async function enablePush(uid) {
  if (!pushSupported()) throw new Error('unsupported')
  const perm = await Notification.requestPermission()
  if (perm !== 'granted') return false
  const reg = await navigator.serviceWorker.register('/sw.js').then(() => navigator.serviceWorker.ready)
  const sub = (await reg.pushManager.getSubscription()) || (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: b64(VAPID_PUBLIC) }))
  const j = sub.toJSON()
  const { error } = await sb.from('push_subscriptions').upsert({ endpoint: j.endpoint, user_id: uid, p256dh: j.keys.p256dh, auth: j.keys.auth })
  if (error) throw error
  import('./device.js').then((m) => m.reportDevice())
  return true
}
export async function disablePush() {
  const reg = await navigator.serviceWorker.getRegistration()
  const sub = await reg?.pushManager.getSubscription()
  if (!sub) return
  await sb.from('push_subscriptions').delete().eq('endpoint', sub.endpoint)
  await sub.unsubscribe()
  import('./device.js').then((m) => m.reportDevice())
}

// Push a quien recibe una solicitud de amistad (la base decide si corresponde: supabase/54)
export async function avisarSolicitud(to) {
  try {
    const { data } = await sb.auth.getSession()
    const token = data.session?.access_token
    if (!token || !to) return
    fetch('/api/notify-save', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ tipo: 'solicitud', to }) }).catch(() => {})
  } catch {}
}
