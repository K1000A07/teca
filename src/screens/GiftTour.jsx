import { useEffect, useLayoutEffect, useState } from 'react'
import { DecoArt, GiftIcon, GIFT_KINDS, SHELF_STYLES, isGift } from '../decos.jsx'

// Tutorial de las decos de regalo teca (2 pasos, aparte del tutorial de inicio).
// Cuentas que ya existían: lo ven la próxima vez que abren la app.
// Cuentas nuevas: lo ven al cargar su primer título.
export const GIFT_SEEN = 'regalo1'

const COPY = {
  primero: { title: 'Llegaste primero', text: 'Decoraciones especiales que solo tienen quienes estuvieron desde el principio.' },
  nuevo: { title: 'Primer título, primer regalo', text: 'Decoraciones especiales que solo tienen quienes estuvieron desde el principio.' },
}

function Dots({ on }) {
  return <div className="pagedots" style={{ margin: 0 }}>{[0, 1].map((k) => <span key={k} className={k === on ? 'on' : ''} />)}</div>
}

const card = { position: 'fixed', left: 'max(16px, calc(50% - 204px))', right: 'max(16px, calc(50% - 204px))', background: '#fff', borderRadius: 28, padding: '18px 20px' }

// Paso 1: el regalo
export function GiftWelcome({ variant, onLater, onUse }) {
  const c = COPY[variant] || COPY.primero
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 90 }} role="dialog" aria-modal="true" aria-label="Regalo teca">
      <div style={{ position: 'fixed', inset: 0, background: 'rgba(20,18,16,.74)' }} onClick={onLater} />
      <div style={{ ...card, bottom: 'max(24px, env(safe-area-inset-bottom))' }}>
        <div className="between"><span className="light">1 de 2</span><button className="linkbtn" style={{ fontWeight: 300, fontSize: 13 }} onClick={onLater}>Después</button></div>
        <div aria-hidden="true" style={{ marginTop: 12, height: 150, borderRadius: 18, background: 'var(--cell)', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', overflow: 'hidden' }}>
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'flex-end', gap: 18 }}>{GIFT_KINDS.map((k) => <DecoArt key={k} d={{ kind: k }} s={1.4} />)}</div>
          <div style={{ height: 12, background: SHELF_STYLES.madera.plank }} />
        </div>
        <div className="light row" style={{ gap: 6, marginTop: 14, color: 'var(--ink)', fontWeight: 800 }}><GiftIcon s={12} />Regalo teca</div>
        <h2 className="h" style={{ fontSize: 26, marginTop: 6, lineHeight: 1.05 }}>{c.title}</h2>
        <p className="body" style={{ margin: '8px 0 0', lineHeight: 1.4 }}>{c.text}</p>
        <div className="between" style={{ marginTop: 16 }}>
          <Dots on={0} />
          <button className="chip lim" style={{ padding: '11px 18px', fontSize: 15 }} onClick={onUse}>Ponerlas en mi estante</button>
        </div>
      </div>
    </div>
  )
}

// Paso 2: en modo acomodar, oscurece todo menos la bandeja de decos
export function GiftCoach({ decos, onDone }) {
  const [top, setTop] = useState(null)
  useLayoutEffect(() => {
    let raf
    const measure = () => { const el = document.querySelector('.tray'); if (el) setTop(el.getBoundingClientRect().top); else raf = requestAnimationFrame(measure) }
    measure(); window.addEventListener('resize', measure)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', measure) }
  }, [])
  // Cuando pone una deco de regalo en el estante, el paso ya se cumplió
  const placed = decos.filter((d) => isGift(d.kind) && d.teca).length
  const [start] = useState(placed)
  useEffect(() => { if (placed > start) onDone() }, [placed])
  if (top == null) return null
  const H = window.innerHeight
  return (
    <div role="dialog" aria-label="Regalo teca, paso 2">
      <div style={{ position: 'fixed', left: 0, right: 0, top: 0, height: top, zIndex: 47, background: 'rgba(20,18,16,.62)' }} onClick={onDone} />
      <div style={{ ...card, borderRadius: 24, bottom: H - top + 16, zIndex: 48 }}>
        <div className="between"><span className="light">2 de 2</span><button className="linkbtn" style={{ fontWeight: 300, fontSize: 13 }} onClick={onDone}>Saltar</button></div>
        <h2 className="h" style={{ fontSize: 22, marginTop: 8 }}>Elegí dónde van</h2>
        <p className="body" style={{ margin: '6px 0 0', lineHeight: 1.4 }}>Mantené apretada una deco y soltala en el estante.</p>
        <div className="between" style={{ marginTop: 12 }}>
          <Dots on={1} />
          <button className="chip lim" style={{ padding: '9px 16px', fontSize: 14 }} onClick={onDone}>Usar regalo</button>
        </div>
        <svg aria-hidden="true" width="22" height="12" viewBox="0 0 22 12" style={{ position: 'absolute', left: 44, bottom: -11 }}><path d="M0 0H22L11 12Z" fill="#fff" /></svg>
      </div>
    </div>
  )
}
