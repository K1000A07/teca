import { useLayoutEffect, useState } from 'react'
import { sb } from '../supabase.js'
import { Avatar, Coin, MarcoArt, Sheet, Teca } from '../ui.jsx'
import { MARCOS, MARCOS_ORDEN, MARCO_PRECIO } from '../marcos.js'
import { navidadActiva } from '../navidad.js'
import { buzz, confetti } from '../fx.js'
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

// Hoja que se abre manteniendo apretada tu foto en el Perfil: "Profile frame".
// Tus marcos (sin marco, el estante de primera edición si lo tenés, el de caramelo de regalo y los canjeados)
// y, mientras dure la Navidad, los que quedan para canjear. Diseño en el canvas "teca — Navidad" (Marcos).
const marcoTuyo = (ctx, k) => MARCOS[k] && (MARCOS[k].precio === 0 || (ctx.marcos || []).includes(k))
export function EstanteSheet({ ctx, onClose }) {
  const p = ctx.profile
  const actual = p.marco || (p.primera_edicion && p.insignia_visible ? 'estante' : 'sin')
  const [sel, setSel] = useState(actual)
  const [paso, setPaso] = useState('elegir')
  const [busy, setBusy] = useState(false)
  const tuyos = ['sin', ...(p.primera_edicion ? ['estante'] : []), ...MARCOS_ORDEN.filter((k) => marcoTuyo(ctx, k))]
  const canjear = navidadActiva() ? MARCOS_ORDEN.filter((k) => !marcoTuyo(ctx, k)) : []
  const vista = (k) => ({ ...p, marco: MARCOS[k] ? k : null, insignia_visible: k === 'estante' })
  const nombre = (k) => (k === 'sin' ? 'Sin marco' : k === 'estante' ? 'Estante' : MARCOS[k].name.replace('Bastón de caramelo', 'Caramelo'))
  const esTuyo = (k) => k === 'sin' || k === 'estante' || marcoTuyo(ctx, k)

  async function usar() {
    if (sel === actual) return onClose()
    if (busy) return
    setBusy(true)
    const patch = { marco: MARCOS[sel] ? sel : null, insignia_visible: sel === 'estante' }
    const antes = { marco: p.marco || null, insignia_visible: !!p.insignia_visible }
    ctx.setProfile((x) => ({ ...x, ...patch }))
    const { error } = await sb.from('profiles').update(patch).eq('id', ctx.uid)
    setBusy(false)
    if (error) { ctx.setProfile((x) => ({ ...x, ...antes })); ctx.say(/marco/i.test(error.message || '') && error.code === '42703' ? 'No se guardó: falta actualizar la base de datos' : 'No se pudo guardar'); return }
    onClose()
  }
  async function confirmarCanje() {
    if (busy) return
    setBusy(true)
    const { data, error } = await sb.rpc('canjear_marco', { p_marco: sel })
    setBusy(false)
    if (error) {
      const m = error.message || ''
      ctx.say(m.includes('alcanzan') ? 'No te alcanzan los tecoins' : m.includes('Ya tenés') ? 'Ya tenés ese marco' : m.includes('Navidad') ? 'Los marcos de Navidad ya no se canjean' : /function|does not exist/i.test(m) ? 'No se guardó: falta actualizar la base de datos' : 'No se pudo canjear')
      return
    }
    ctx.setMarcos((xs) => [...xs, sel])
    ctx.setSpent((x) => x + (data || MARCO_PRECIO))
    ctx.setProfile((x) => ({ ...x, marco: sel, insignia_visible: false }))
    buzz(25); confetti()
    ctx.say(`¡Canjeaste el marco ${MARCOS[sel].name}!`)
    onClose()
  }

  if (paso === 'canje') {
    const precio = MARCOS[sel].precio
    return (
      <Sheet onClose={onClose}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
          <div style={{ width: 190, height: 190, borderRadius: 28, background: 'var(--cell)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Avatar p={vista(sel)} s={110} /></div>
          <h2 className="h" style={{ fontSize: 30, marginTop: 18 }}>{MARCOS[sel].name}</h2>
          <div className="row" style={{ gap: 6, marginTop: 10, fontWeight: 800, fontSize: 17 }}><Coin s={20} />{precio}</div>
          <p className="body" style={{ fontSize: 14, marginTop: 8 }}>Te quedan {ctx.coins - precio} tecoins</p>
        </div>
        <button className="btn" style={{ marginTop: 22 }} disabled={busy} onClick={confirmarCanje}>Canjear</button>
        <button className="linkbtn" style={{ display: 'block', margin: '16px auto 0', textDecoration: 'none', fontWeight: 300 }} onClick={() => setPaso('elegir')}>Ahora no</button>
      </Sheet>
    )
  }

  const celda = (k, fila) => {
    const on = sel === k
    const tuyo = esTuyo(k)
    return (
      <button key={k} onClick={() => setSel(k)} aria-pressed={on} style={{ flex: fila ? 'none' : undefined, width: fila ? 104 : undefined, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '10px 0 8px', border: 0, borderRadius: 16, background: on ? '#fff' : 'var(--cell)', boxShadow: on ? 'inset 0 0 0 2px var(--ink)' : 'none' }}>
        <span style={{ height: 64, display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Avatar p={vista(k)} s={44} /></span>
        <span style={{ fontWeight: 800, fontSize: 12, lineHeight: 1.1 }}>{nombre(k)}</span>
        {k === 'sin' ? <span style={{ height: 21 }} />
          : tuyo ? <span style={{ borderRadius: 99, padding: '3px 9px', fontSize: 11.5, fontWeight: 800, background: 'var(--lim)', boxShadow: 'inset 0 0 0 1.5px var(--ink)' }}>{MARCOS[k]?.precio === 0 && !(ctx.marcos || []).includes(k) ? 'Regalo' : 'Tuyo'}</span>
          : <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, borderRadius: 99, padding: '3px 9px 3px 4px', fontSize: 11.5, fontWeight: 800, boxShadow: 'inset 0 0 0 1.5px var(--ink)' }}><Coin s={14} />{MARCOS[k].precio}</span>}
      </button>
    )
  }
  const tuyoSel = esTuyo(sel)
  return (
    <Sheet onClose={onClose}>
      <div style={{ display: 'flex', justifyContent: 'center', padding: '14px 0 30px' }}><Avatar p={vista(sel)} s={110} /></div>
      <h2 className="h" style={{ fontSize: 26 }}>Profile frame</h2>
      <div className="light" style={{ marginTop: 14, fontWeight: 800, color: 'var(--ink)' }}>Tus marcos</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, marginTop: 8 }}>{tuyos.map((k) => celda(k))}</div>
      {canjear.length > 0 && <>
        <div className="between" style={{ marginTop: 16, alignItems: 'baseline' }}><span className="light" style={{ fontWeight: 800, color: 'var(--ink)' }}>Para canjear · Navidad</span><span className="light">hasta el 1 de enero</span></div>
        <div className="row" style={{ gap: 8, marginTop: 8, overflowX: 'auto', scrollbarWidth: 'none', marginRight: -20, paddingRight: 20 }}>{canjear.map((k) => celda(k, true))}</div>
      </>}
      {tuyoSel
        ? <button className="btn" style={{ marginTop: 18 }} disabled={busy} onClick={usar}>{sel === actual ? 'Listo' : 'Usar este'}</button>
        : <button className="btn" style={{ marginTop: 18, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 6 }} onClick={() => { if (ctx.coins < MARCOS[sel].precio) return ctx.say(`Te faltan ${MARCOS[sel].precio - ctx.coins} tecoins`); setPaso('canje') }}>Canjear por <Coin s={18} />{MARCOS[sel].precio}</button>}
    </Sheet>
  )
}

// Aviso de marcos de Navidad: todo oscuro menos tu foto, que se ve con el marco de caramelo (el de regalo).
// Una sola vez (MARCOS_SEEN en tour_seen), al entrar a Perfil. Textos de Cami.
export const MARCOS_SEEN = 'marcos_navidad'
export function MarcosCoach({ ctx, onLater, onVer }) {
  const [r, setR] = useState(null)
  useLayoutEffect(() => {
    let raf
    const measure = () => { const el = document.getElementById('mi-foto'); if (el) setR(el.getBoundingClientRect()); else raf = requestAnimationFrame(measure) }
    measure(); window.addEventListener('resize', measure)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', measure) }
  }, [])
  if (!r) return null
  const s = r.width
  const muestra = ctx.profile.marco ? null : 'caramelo'
  const hole = { left: r.left - s * .25, top: r.top - s * .25, width: s * 1.5, height: s * 1.5 }
  const cardTop = hole.top + hole.height + 14
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 90 }} role="dialog" aria-modal="true" aria-label="Marcos de Navidad">
      {muestra && <div aria-hidden="true" style={{ position: 'fixed', left: r.left, top: r.top, width: s, height: s, zIndex: 1 }}><MarcoArt k={muestra} s={s} /></div>}
      <div onClick={onLater} style={{ position: 'fixed', ...hole, borderRadius: '50%', boxShadow: '0 0 0 200vmax rgba(20,18,16,.72)' }} />
      <div style={{ position: 'fixed', top: cardTop, left: 'max(16px, calc(50% - 204px))', right: 'max(16px, calc(50% - 204px))', background: '#fff', borderRadius: 24, padding: '18px 20px' }}>
        <svg aria-hidden="true" width="22" height="12" viewBox="0 0 22 12" style={{ position: 'absolute', top: -11, left: Math.max(20, hole.left + hole.width / 2 - 27) }}><path d="M0 12H22L11 0Z" fill="#fff" /></svg>
        <h2 className="h" style={{ fontSize: 22, lineHeight: 1.05 }}>Marcos de Navidad</h2>
        <p className="body" style={{ margin: '8px 0 0', lineHeight: 1.4 }}>Papá Noel se adelantó y te regala un marco para tu perfil. Hay cinco más para canjear. Para cambiarlo, mantené apretada tu foto.</p>
        <div className="row" style={{ marginTop: 16, gap: 10 }}>
          <button className="btn white" style={{ flex: 1 }} onClick={onLater}>Ahora no</button>
          <button className="btn" style={{ flex: 1 }} onClick={onVer}>Ver marcos</button>
        </div>
      </div>
    </div>
  )
}
