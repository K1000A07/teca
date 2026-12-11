import { useLayoutEffect, useState } from 'react'
import { Icon, Teca } from '../ui.jsx'
import { NovedadVentana } from './Novedad.jsx'

// 1) Aviso una sola vez al entrar a Conecta: señala el ícono de Ranking arriba junto a la campana.
// No menciona el buscador (eso tiene su propia ventana).
export const RANKING_COACH_SEEN = 'ranking_conecta'

export function RankingCoach({ onDone, onVer }) {
  const [r, setR] = useState(null)
  useLayoutEffect(() => {
    let raf
    const measure = () => {
      const el = document.getElementById('rank-header-btn')
      if (el) setR(el.getBoundingClientRect())
      else raf = requestAnimationFrame(measure)
    }
    measure()
    window.addEventListener('resize', measure)
    return () => { cancelAnimationFrame(raf); window.removeEventListener('resize', measure) }
  }, [])
  if (!r) return null
  const pad = 6
  const hole = { left: r.left - pad, top: r.top - pad, width: r.width + pad * 2, height: r.height + pad * 2 }
  const cardTop = hole.top + hole.height + 16
  const cardLeft = Math.max(16, window.innerWidth / 2 - 204)
  const arrowLeft = Math.max(20, Math.min(window.innerWidth - cardLeft * 2 - 42, hole.left + hole.width / 2 - cardLeft - 11))
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 90 }} role="dialog" aria-modal="true" aria-label="El ranking ahora está acá">
      <div onClick={onDone} style={{ position: 'fixed', ...hole, borderRadius: '50%', boxShadow: '0 0 0 200vmax rgba(20,18,16,.72)' }} />
      <div style={{ position: 'fixed', top: cardTop, left: 'max(16px, calc(50% - 204px))', right: 'max(16px, calc(50% - 204px))', background: '#fff', borderRadius: 24, padding: '18px 20px' }}>
        <svg aria-hidden="true" width="22" height="12" viewBox="0 0 22 12" style={{ position: 'absolute', top: -11, left: arrowLeft }}><path d="M0 12H22L11 0Z" fill="#fff" /></svg>
        <h2 className="h" style={{ fontSize: 22, lineHeight: 1.05 }}>El ranking ahora está acá</h2>
        <p className="body" style={{ margin: '8px 0 0', lineHeight: 1.4 }}>Tocá las barritas para ver el podio y tu puesto.</p>
        <div className="row" style={{ marginTop: 16, gap: 10 }}>
          <button className="btn white" style={{ flex: 1, padding: 12, fontSize: 15 }} onClick={onVer}>Ver ranking</button>
          <button className="btn" style={{ flex: 1, padding: 12, fontSize: 15 }} onClick={onDone}>Entendido</button>
        </div>
      </div>
    </div>
  )
}

// 2) Ventana de novedad del Buscador: una sola vez para cuentas que ya existen.
export const BUSCADOR_VENTANA_SEEN = 'buscador_ventana'

export function BuscadorVentana({ onGo, onLater }) {
  return (
    <NovedadVentana
      media={
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, padding: '4px 8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#fff', borderRadius: 14, padding: '8px 10px 8px 12px', boxShadow: 'inset 0 0 0 1.5px var(--ink)', width: 226 }}>
            <Icon n="search" s={16} c="#6B6862" />
            <span style={{ flex: 1, fontSize: 13, fontWeight: 300, color: 'var(--gris)', textAlign: 'left' }}>Título, autor o @...</span>
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, background: 'var(--lim)', boxShadow: 'inset 0 0 0 1.5px var(--ink)', borderRadius: 99, padding: '3px 8px', fontSize: 11, fontWeight: 800 }}>
              <Icon n="spark" s={12} /> IA
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <span className="chip" style={{ padding: '4px 10px', fontSize: 11.5 }}>Dónde verla</span>
            <span className="chip lim" style={{ padding: '4px 10px', fontSize: 11.5 }}>Por afinidad</span>
          </div>
        </div>
      }
      title="Llegó el buscador"
      text={<>Buscá libros, pelis o series, mirá dónde verlos, leé reseñas de gente afín y probá Preguntale a <Teca />.</>}
      cta="Probar ahora"
      onCta={onGo}
      onLater={onLater}
    />
  )
}
