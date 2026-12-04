import { useEffect, useRef, useState } from 'react'
import { sb } from './supabase.js'

// Avisos de marcas (supabase/43_publicidad.sql). Se cargan y programan en el panel › Publicidad.
// Espacios en la app: 'apertura' (pantalla completa al abrir), 'sumaste' (hoja de carga), 'tecoins' y 'buscador'.
// Si no hay ningún aviso activo para un espacio, no se muestra nada. Nunca interrumpe la app si falla.
const cache = {}
export async function adsFor(place) {
  const c = cache[place]
  if (c && Date.now() - c.at < 120000) return c.list
  try {
    const { data, error } = await sb.rpc('ads_for', { p_place: place })
    const list = error ? [] : data || []
    cache[place] = { at: Date.now(), list }
    return list
  } catch { return [] }
}
// Elige uno al azar según cuánto se muestra cada uno (normal 1, doble 2, triple 3)
export function pick(list) {
  const total = list.reduce((s, a) => s + (a.weight || 1), 0)
  let r = Math.random() * total
  for (const a of list) { r -= a.weight || 1; if (r <= 0) return a }
  return list[0]
}
export function adUrl(link, place, code) {
  if (!link) return null
  try {
    const u = new URL(link)
    if (!/^https?:$/.test(u.protocol)) return null
    if (!u.searchParams.has('utm_source')) { u.searchParams.set('utm_source', 'teca'); u.searchParams.set('utm_medium', place); u.searchParams.set('utm_campaign', code) }
    return u.toString()
  } catch { return null }
}
const log = (ad, kind, place, ms) => sb.rpc('ad_log', { p_ad: ad.id, p_kind: kind, p_place: place, p_ms: ms ?? null }).then(({ data }) => data, () => null)
function open(ad, place) {
  log(ad, 'click', place)
  const url = adUrl(ad.link, place, ad.code)
  if (url) window.open(url, '_blank', 'noopener')
}

// Cuenta una vista cuando el aviso está al menos 1 segundo en pantalla (la mitad visible) y cuánto tiempo estuvo
export function useViewTracking(ref, ad, place) {
  useEffect(() => {
    const el = ref.current
    if (!el || !ad) return
    let since = null, total = 0, viewId = null, logged = false, timer = null
    const flush = () => { if (since) { total += Date.now() - since; since = null } if (viewId && total > 0) sb.rpc('ad_dwell', { p_id: viewId, p_ms: Math.round(total) }).then(() => {}, () => {}) }
    const start = () => {
      if (since || document.hidden) return
      since = Date.now()
      if (!logged) timer = setTimeout(async () => { logged = true; viewId = await log(ad, 'view', place, 1000) }, 1000)
    }
    const stop = () => { clearTimeout(timer); if (since) { total += Date.now() - since; since = null } if (viewId) flush() }
    let visible = false
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting && e.intersectionRatio >= 0.5; visible ? start() : stop() }, { threshold: [0, 0.5, 1] })
    io.observe(el)
    const onVis = () => (document.hidden ? stop() : visible && start())
    document.addEventListener('visibilitychange', onVis)
    return () => { io.disconnect(); document.removeEventListener('visibilitychange', onVis); stop() }
  }, [ad?.id, place])
}

// Banner dentro de una pantalla: chico (350 × 120) o grande (350 × 200)
export function AdSlot({ place, style }) {
  const [ad, setAd] = useState(null)
  const ref = useRef(null)
  useEffect(() => { let on = true; adsFor(place).then((l) => { if (on && l.length) setAd(pick(l)) }); return () => { on = false } }, [place])
  useViewTracking(ref, ad, place)
  if (!ad) return null
  const ratio = ad.format === 'banner_grande' ? '350 / 200' : '350 / 120'
  return (
    <button ref={ref} type="button" onClick={() => open(ad, place)} aria-label={ad.data?.alt || 'Abrir el link'}
      style={{ display: 'block', width: '100%', aspectRatio: ratio, padding: 0, border: 0, borderRadius: 16, overflow: 'hidden', position: 'relative', background: 'var(--cell)', cursor: 'pointer', boxShadow: 'inset 0 0 0 1.5px rgba(20,18,16,.08)', ...style }}>
      <img src={ad.image_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
    </button>
  )
}

// Pantalla de apertura (1080 × 1920): aparece apenas carga la app, entre la portada y la biblioteca.
// Se puede cerrar recién a los 3 segundos. El aviso ya viene elegido desde App.jsx.
export function AperturaAd({ ad, onDone }) {
  const [left, setLeft] = useState(3)
  const ref = useRef(null)
  useEffect(() => { const t = setInterval(() => setLeft((n) => Math.max(0, n - 1)), 1000); return () => clearInterval(t) }, [ad.id])
  useViewTracking(ref, ad, 'apertura')
  return (
    <div ref={ref} style={{ position: 'fixed', inset: 0, zIndex: 300, background: '#141210' }}>
      <button type="button" onClick={() => open(ad, 'apertura')} aria-label={ad.data?.alt || 'Abrir el link'} style={{ position: 'absolute', inset: 0, padding: 0, border: 0, background: 'none', cursor: 'pointer' }}>
        <img src={ad.image_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
      </button>
      <button type="button" disabled={left > 0} onClick={onDone} aria-label="Cerrar"
        style={{ position: 'absolute', right: 16, top: 'calc(env(safe-area-inset-top) + 12px)', width: 40, height: 40, borderRadius: '50%', border: 0, background: 'rgba(255,255,255,.92)', fontWeight: 800, fontSize: left > 0 ? 15 : 20, color: 'var(--ink)', cursor: left > 0 ? 'default' : 'pointer' }}>
        {left > 0 ? left : '×'}
      </button>
    </div>
  )
}

// Desafíos medidos como un aviso propio (formato 'desafio', supabase/44_desafio_medicion.sql)
const desafioAds = {}
export function useDesafioAd(desafioId) {
  const [ad, setAd] = useState(desafioAds[desafioId] || null)
  useEffect(() => {
    if (!desafioId || desafioAds[desafioId]) return
    sb.rpc('desafio_ad_id', { p_desafio: desafioId }).then(({ data }) => { if (data) { desafioAds[desafioId] = { id: data }; setAd(desafioAds[desafioId]) } }, () => {})
  }, [desafioId])
  return ad
}
export function logAdClick(ad, place) { if (ad) log(ad, 'click', place) }
