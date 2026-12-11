import { sb } from './supabase.js'

// Cómo se cargó cada título (ver supabase/57_cargas.sql). Si ese SQL todavía no se corrió,
// la base no tiene la columna `origen`: se vuelve a intentar sin ella para no frenar la carga.
const sinOrigen = (rows) => (Array.isArray(rows) ? rows.map(({ origen, ...r }) => r) : (({ origen, ...r }) => r)(rows))
const faltaOrigen = (error) => !!error && /origen/i.test(error.message || '')

export async function insertItems(rows, single = false) {
  const q = (r) => { const b = sb.from('items').insert(r).select(); return single ? b.single() : b }
  const res = await q(rows)
  return faltaOrigen(res.error) ? q(sinOrigen(rows)) : res
}

// Registro de cada importación (si la tabla no existe todavía, no pasa nada)
export function logImport(row) {
  sb.from('importaciones').insert(row).then(() => {}, () => {})
}
