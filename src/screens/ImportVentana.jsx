// Ventana al abrir la app que invita a importar títulos (Goodreads / Letterboxd).
// Se muestra una vez, nunca en una sesión donde haya otro tutorial, y no se muestra a quien ya importó.
export const VENTANA_SEEN = 'importar_ventana'

const logoBox = { background: '#fff', boxShadow: 'inset 0 0 0 1.5px var(--ink)', borderRadius: 14, height: 64, width: 128, display: 'flex', alignItems: 'center', justifyContent: 'center' }

export function ImportVentana({ onImport, onLater }) {
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 90 }} role="dialog" aria-modal="true" aria-label="Importar títulos">
      <div style={{ position: 'fixed', inset: 0, background: 'rgba(20,18,16,.74)' }} onClick={onLater} />
      <div style={{ position: 'fixed', left: 'max(16px, calc(50% - 180px))', right: 'max(16px, calc(50% - 180px))', top: '50%', transform: 'translateY(-50%)', background: '#fff', borderRadius: 28, padding: '18px 20px 14px' }}>
        <span className="light">Nuevo</span>
        <div style={{ marginTop: 12, height: 120, borderRadius: 18, background: 'var(--cell)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>
          <div style={logoBox}><img src="/logos/logo-goodreads.png" alt="Goodreads" style={{ width: 98, height: 'auto', display: 'block' }} /></div>
          <div style={{ fontSize: 18, fontWeight: 800 }}>+</div>
          <div style={logoBox}><img src="/logos/logo-letterboxd.png" alt="Letterboxd" style={{ height: 50, width: 'auto', display: 'block' }} /></div>
        </div>
        <h2 className="h" style={{ fontSize: 26, lineHeight: 1.05, margin: '16px 0 0' }}>Subí lo que <span className="teca">ya viste</span></h2>
        <p className="body" style={{ margin: '8px 0 0', lineHeight: 1.4 }}>Importá tus libros de Goodreads o tus pelis de Letterboxd. Te damos 150 tecoins, una sola vez.</p>
        <button className="btn" style={{ marginTop: 16 }} onClick={onImport}>Importar títulos</button>
        <button className="linkbtn" style={{ display: 'block', margin: '12px auto 2px', fontWeight: 300, fontSize: 12, textDecoration: 'none' }} onClick={onLater}>Ahora no</button>
      </div>
    </div>
  )
}
