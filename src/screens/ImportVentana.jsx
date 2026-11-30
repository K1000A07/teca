import { NovedadVentana } from './Novedad.jsx'

// Ventana al abrir la app que invita a importar títulos (Goodreads / Letterboxd).
// Se muestra una vez, nunca en una sesión donde haya otro tutorial, y no se muestra a quien ya importó (lógica en App.jsx).
export const VENTANA_SEEN = 'importar_ventana'

const logoBox = { background: '#fff', boxShadow: 'inset 0 0 0 1.5px var(--ink)', borderRadius: 14, height: 64, width: 128, display: 'flex', alignItems: 'center', justifyContent: 'center' }

export function ImportVentana({ onImport, onLater }) {
  return (
    <NovedadVentana
      media={<>
        <div style={logoBox}><img src="/logos/logo-goodreads.png" alt="Goodreads" style={{ width: 98, height: 'auto', display: 'block' }} /></div>
        <div style={{ fontSize: 18, fontWeight: 800 }}>+</div>
        <div style={logoBox}><img src="/logos/logo-letterboxd.png" alt="Letterboxd" style={{ height: 50, width: 'auto', display: 'block' }} /></div>
      </>}
      title="Importá títulos"
      text="Importá tus libros de Goodreads o tus pelis de Letterboxd. Te damos 150 tecoins, una sola vez."
      cta="Importar títulos" onCta={onImport} onLater={onLater} />
  )
}
