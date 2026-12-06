// Novedad "Guardados": ventana al abrir la app (tag "Nueva función") y tres avisos cortos que guían.
// Se muestra una vez por cuenta (tour_seen). Cuándo aparece la ventana se resuelve en App.jsx.
import { NovedadVentana } from './Novedad.jsx'

export const GUARD_NOVEDAD_SEEN = 'guardados_novedad'

const estante = [['#A9C6F2', 78], ['#141210', 92], ['#E6F04A', 70], ['#A9C6F2', 86], ['#141210', 64]]

export function GuardadosNovedadVentana({ onVer, onLater }) {
  return (
    <NovedadVentana
      tag="Nueva función"
      media={<div style={{ display: 'flex', alignItems: 'flex-end', gap: 5, height: 100 }}>
        {estante.map(([c, h], i) => <div key={i} style={{ width: 22, height: h, background: c, boxShadow: 'inset 0 0 0 1.5px var(--ink)' }} />)}
      </div>}
      title="Guardados"
      text="Ahora también podés guardar tus avances y ver lo que guardan tus amigos en su perfil."
      cta="Ver" onCta={onVer} onLater={onLater} label="Nueva función: Guardados" />
  )
}

export const GUARD_PASOS = {
  1: { text: 'Tus guardados están acá. Los de tus amigos también.', next: 'Siguiente' },
  2: { text: 'Guardá lo que quieras de la suya.', next: 'Siguiente' },
  3: { text: 'Antes de cargar un título, elegí cómo va.', next: 'Listo' },
}

// Aviso corto que se apoya abajo de la pantalla. Se va con "Siguiente" o "Listo".
export function GuardCoach({ paso, onNext }) {
  const p = GUARD_PASOS[paso]
  if (!p) return null
  return (
    <div role="dialog" aria-label="Aviso de guardados" style={{ position: 'fixed', left: 16, right: 16, bottom: 'calc(96px + env(safe-area-inset-bottom))', zIndex: 80, background: 'var(--ink)', color: '#fff', borderRadius: 20, padding: '14px 14px 14px 18px', display: 'flex', alignItems: 'center', gap: 12, boxShadow: '0 10px 24px rgba(0,0,0,.25)' }}>
      <p style={{ flex: 1, margin: 0, fontWeight: 300, fontSize: 15, lineHeight: 1.35 }}>{p.text}</p>
      <button onClick={onNext} style={{ flex: 'none', border: 0, background: 'var(--lim)', color: 'var(--ink)', borderRadius: 12, padding: '10px 14px', fontWeight: 800, fontSize: 14 }}>{p.next}</button>
    </div>
  )
}
