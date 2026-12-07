// Ventana de novedad al abrir la app (patrón reutilizable).
// Tarjeta blanca centrada sobre fondo oscuro, con cinta lima "NUEVO" pegada en la esquina de arriba a la derecha.
// Uso: <NovedadVentana media={...} title="..." text="..." cta="Botón" onCta={...} onLater={...} />
// Cuándo mostrarla (una vez, nunca con otros tutoriales en la sesión) se resuelve en App.jsx; ver ImportVentana.jsx.

// Cinta lima inclinada, tipo etiqueta pegada
export function NuevoTag({ children = 'Nuevo' }) {
  return (
    <span aria-hidden="true" style={{ position: 'absolute', right: 0, top: -15, width: 79, height: 25, background: 'var(--lim)', transform: 'rotate(11deg)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 800, letterSpacing: '.16em', textTransform: 'uppercase', color: 'var(--ink)' }}>{children}</span>
  )
}

// banner: imagen a todo el ancho arriba de la tarjeta (en lugar del recuadro de media)
export function NovedadVentana({ tag = 'Nuevo', media, banner, title, text, cta, onCta, onLater, label }) {
  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 90 }} role="dialog" aria-modal="true" aria-label={label || (typeof title === 'string' ? title : 'Novedad')}>
      <div style={{ position: 'fixed', inset: 0, background: 'rgba(20,18,16,.74)' }} onClick={onLater} />
      <div style={{ position: 'fixed', left: 'max(16px, calc(50% - 180px))', right: 'max(16px, calc(50% - 180px))', top: '50%', transform: 'translateY(-50%)', background: '#fff', borderRadius: 28, padding: '18px 20px 14px' }}>
        <NuevoTag>{tag}</NuevoTag>
        {banner && <div style={{ margin: '-18px -20px 0', height: 190, borderRadius: '28px 28px 0 0', overflow: 'hidden', background: 'var(--cell)' }}>{banner}</div>}
        {!banner && media && <div style={{ height: 120, borderRadius: 18, background: 'var(--cell)', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10 }}>{media}</div>}
        <h2 className="h" style={{ fontSize: 26, lineHeight: 1.05, margin: '16px 0 0' }}>{title}</h2>
        <p className="body" style={{ margin: '8px 0 0', lineHeight: 1.4 }}>{text}</p>
        <button className="btn" style={{ marginTop: 16 }} onClick={onCta}>{cta}</button>
        <button className="linkbtn" style={{ display: 'block', margin: '12px auto 2px', fontWeight: 300, fontSize: 12, textDecoration: 'none' }} onClick={onLater}>Ahora no</button>
      </div>
    </div>
  )
}
