import { NovedadVentana } from './Novedad.jsx'

// Ventana al abrir la app que invita a volver a cargar el CSV de Goodreads cuando hay libros importados sin fecha de lectura.
// Se muestra una vez por cuenta, nunca junto a otra ventana o tutorial, y solo con libros "sin fecha efectiva" (lógica en App.jsx / importar.js).
export const FECHAS_SEEN = 'goodreads_fechas1'

function Dibujo() {
  return (
    <svg width="220" height="100" viewBox="0 0 220 100" aria-hidden="true">
      {/* base */}
      <rect x="14" y="82" width="112" height="6" rx="3" fill="#141210" />
      {/* tres libros de pie */}
      <rect x="22" y="30" width="22" height="52" rx="3" fill="#E6F04A" stroke="#141210" strokeWidth="2" />
      <rect x="48" y="18" width="24" height="64" rx="3" fill="#A9C6F2" stroke="#141210" strokeWidth="2" />
      <rect x="76" y="36" width="20" height="46" rx="3" fill="#fff" stroke="#141210" strokeWidth="2" />
      <path d="M28 42h10M54 30h12M81 48h10" stroke="#141210" strokeWidth="2" strokeLinecap="round" />
      {/* calendario con tilde */}
      <rect x="132" y="22" width="70" height="62" rx="9" fill="#fff" stroke="#141210" strokeWidth="2" />
      <path d="M132 31a9 9 0 0 1 9-9h52a9 9 0 0 1 9 9v10h-70z" fill="#E6F04A" stroke="#141210" strokeWidth="2" />
      <path d="M149 16v12M185 16v12" stroke="#141210" strokeWidth="3" strokeLinecap="round" />
      <path d="M150 63l10 10 18-20" fill="none" stroke="#141210" strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function GoodreadsFechasVentana({ onImport, onLater }) {
  return (
    <NovedadVentana
      tag="Aviso"
      media={<Dibujo />}
      title="Revisá las fechas de tus libros"
      text="Algunos libros que importaste de Goodreads pueden haber quedado con una fecha que no es la de lectura. Si ves algún error, volvé a cargar tu archivo CSV y lo corregimos, sin repetir ningún título."
      cta="Volver a cargar el CSV" onCta={onImport} onLater={onLater} />
  )
}
