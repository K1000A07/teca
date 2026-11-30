import { sb } from './supabase.js'
import { pushStatus } from './push.js'
import { isStandalone } from './screens/Tutorial.jsx'

// Qué celu usa cada persona, si tiene la app instalada y cómo están sus avisos (panel › Resumen y Usuarios).
// Se manda al abrir la app y al prender o apagar los avisos. Si falla, no pasa nada.
export function deviceKind() {
  const ua = navigator.userAgent
  if (/iphone|ipad|ipod/i.test(ua) || (/macintosh/i.test(ua) && navigator.maxTouchPoints > 1)) return 'ios'
  if (/android/i.test(ua)) return 'android'
  return 'desktop'
}
export async function reportDevice() {
  try {
    const st = await pushStatus()
    const push = st === 'off' ? 'default' : st
    await sb.rpc('set_device', { p_device: deviceKind(), p_installed: isStandalone(), p_push: push })
  } catch {}
}
