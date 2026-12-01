import { KINDS } from './lib.js'

// Año de cada título: el de la fecha en que se vio o leyó (o el año en curso si no hay fecha).
export const yearOf = (i, cur = new Date().getFullYear()) => Number(String(i.finished_at || i.created_at || '').slice(0, 4)) || cur

// Conteo por tipo, siempre los tres: "0 libros · 4 pelis · 1 serie"
export function countsText(items = []) {
  const n = (k) => items.filter((i) => i.kind === k).length
  const txt = (k) => `${n(k)} ${n(k) === 1 ? KINDS[k].label : KINDS[k].plural}`
  return `${txt('book')} · ${txt('movie')} · ${txt('show')}`
}

// Chips de año, arriba de las pestañas. "Todas" por defecto. No aparecen si hay un solo año.
export function YearChips({ years, yr, setYr, setSel }) {
  if (years.length < 2) return null
  return (
    <div className="pad" style={{ display: 'flex', gap: 6, overflowX: 'auto', marginTop: 10, paddingBottom: 2 }}>
      {['todas', ...years].map((y) => (
        <button key={y} aria-pressed={yr === y} onClick={() => { setYr(y); setSel?.(null) }} style={{ flex: 'none', border: '1.5px solid var(--ink)', borderRadius: 99, padding: '6px 12px', fontWeight: 800, fontSize: 13, background: yr === y ? 'var(--ink)' : 'none', color: yr === y ? 'var(--lim)' : 'var(--ink)' }}>{y === 'todas' ? 'Todas' : y}</button>
      ))}
    </div>
  )
}
