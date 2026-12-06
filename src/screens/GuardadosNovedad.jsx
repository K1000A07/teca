// Novedad "Guardados": ventana al abrir la app (tag "Nueva función"). Ver lleva a tu teca.
// APAGADA: se prende cuando Cami lo diga (GUARD_NOVEDAD_ON = true). Una vez por cuenta (tour_seen); lógica en App.jsx.
import { NovedadVentana } from './Novedad.jsx'

export const GUARD_NOVEDAD_ON = false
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
