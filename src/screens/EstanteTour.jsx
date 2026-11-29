import { useLayoutEffect, useState } from 'react'
import { sb } from '../supabase.js'
import { Avatar, Sheet, Teca } from '../ui.jsx'
import { Estante } from '../estante.jsx'

// Estante de primera edición: tutorial de una sola vez y hoja para sacarlo o ponerlo.
// Visto = 'estante1' en tour_seen.
export const ESTANTE_SEEN = 'estante1'

// Tutorial: todo oscuro menos tu foto con su estante (se mide la foto del Perfil, id "mi-foto")
// Viene apagado: el tutorial muestra cómo queda y se prende desde acá
export function EstanteCoach({ ctx, onDone }) {
  const [r, setR] = useState(null)
  useLayoutEffect(() => {
    let raf
    const measure = () => { const el = document.getElementById('mi-foto'); if (el) setR(el.getBoundingClientRect()); else raf = requestAnimationFrame(measure) }
    measure(); window.addEventListener('resize', measure)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', measure) }
  }, [])
  if (!r) return null
  const on = ctx.profile.insignia_visible === true
  const s = r.width
  // El hueco abarca la foto y el estante, que se sale un 14 % por los costados y un 6 % por abajo
  const hole = { left: r.left - s * .2, top: r.top - s * .08, width: s * 1.4, height: s * 1.22 }
  const cardTop = hole.top + hole.height + 16
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 90 }} role="dialog" aria-modal="true" aria-label="Tu lugar en el estante">
      {!on && <div aria-hidden="true" style={{ position: 'fixed', left: r.left, top: r.top, width: s, height: s, zIndex: 1 }}><Estante s={s} /></div>}
      <div onClick={onDone} style={{ position: 'fixed', ...hole, borderRadius: `${s * .7}px ${s * .7}px ${s * .28}px ${s * .28}px`, boxShadow: '0 0 0 200vmax rgba(20,18,16,.72)' }} />
      <div style={{ position: 'fixed', top: cardTop, left: 'max(16px, calc(50% - 204px))', right: 'max(16px, calc(50% - 204px))', background: '#fff', borderRadius: 24, padding: '18px 20px' }}>
        <svg aria-hidden="true" width="22" height="12" viewBox="0 0 22 12" style={{ position: 'absolute', top: -11, left: Math.max(20, hole.left + hole.width / 2 - 27) }}><path d="M0 12H22L11 0Z" fill="#fff" /></svg>
        <h2 className="h" style={{ fontSize: 22, lineHeight: 1.05 }}>Tenés tu lugar en el estante</h2>
        <p className="body" style={{ margin: '8px 0 0', lineHeight: 1.4 }}>Es para quienes llegaron a <Teca /> desde el principio. Cuando quieras activarlo o desactivarlo, mantené apretada tu foto.</p>
        <div className="row" style={{ marginTop: 16, gap: 10 }}>
          <button className="btn white" style={{ flex: 1 }} onClick={onDone}>Ahora no</button>
          <button className="btn" style={{ flex: 1 }} onClick={() => { prender(ctx); onDone() }}>Activarlo</button>
        </div>
      </div>
    </div>
  )
}

async function prender(ctx) {
  ctx.setProfile((p) => ({ ...p, insignia_visible: true }))
  const { error } = await sb.from('profiles').update({ insignia_visible: true }).eq('id', ctx.uid)
  if (error) { ctx.setProfile((p) => ({ ...p, insignia_visible: false })); ctx.say('No se pudo guardar') }
}

// Hoja que se abre manteniendo apretada tu foto en el Perfil
export function EstanteSheet({ ctx, onClose }) {
  const on = ctx.profile.insignia_visible === true
  const [busy, setBusy] = useState(false)
  async function toggle() {
    if (busy) return
    setBusy(true)
    const v = !on
    ctx.setProfile((p) => ({ ...p, insignia_visible: v }))
    const { error } = await sb.from('profiles').update({ insignia_visible: v }).eq('id', ctx.uid)
    setBusy(false)
    if (error) { ctx.setProfile((p) => ({ ...p, insignia_visible: on })); ctx.say('No se pudo guardar') }
  }
  return (
    <Sheet onClose={onClose}>
      <div style={{ display: 'flex', justifyContent: 'center', padding: '10px 0 30px' }}><Avatar p={ctx.profile} s={130} /></div>
      <h2 className="h" style={{ fontSize: 26 }}>Profile frame</h2>
      {/* Más adelante, acá van las variantes por fechas especiales */}
      <button onClick={toggle} role="switch" aria-checked={on} className="between" style={{ width: '100%', marginTop: 18, padding: '14px 16px', borderRadius: 16, border: 0, background: 'var(--cell)', textAlign: 'left' }}>
        <span style={{ fontWeight: 800, fontSize: 16, letterSpacing: '-0.02em' }}>Mostrar</span>
        <span style={{ width: 44, height: 26, borderRadius: 99, background: on ? 'var(--lim)' : '#DDD9D2', boxShadow: 'inset 0 0 0 1.5px var(--ink)', position: 'relative', flex: 'none' }}><span style={{ position: 'absolute', top: 3, [on ? 'right' : 'left']: 3, width: 20, height: 20, borderRadius: '50%', background: 'var(--ink)' }} /></span>
      </button>
      <button className="btn" style={{ marginTop: 14 }} onClick={onClose}>Listo</button>
    </Sheet>
  )
}
