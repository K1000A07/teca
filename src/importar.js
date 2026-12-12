import { unzipSync, strFromU8 } from 'fflate'
import { searchTitles } from './lib.js'

// Lectura de lo que se importa desde Letterboxd (.zip o .csv) y Goodreads (.csv).
// Año de cada título = año de la fecha en que se vio / leyó. Sin fecha: año en curso.

export const IMPORT_COINS = 150
export const THIS_YEAR = () => new Date().getFullYear()

// CSV con comillas, comas y saltos de línea dentro de los campos
export function parseCSV(text) {
  const s = text.replace(/^﻿/, '')
  const rows = []
  let row = [], cur = '', q = false
  for (let i = 0; i < s.length; i++) {
    const c = s[i]
    if (q) {
      if (c === '"') { if (s[i + 1] === '"') { cur += '"'; i++ } else q = false } else cur += c
    } else if (c === '"') q = true
    else if (c === ',') { row.push(cur); cur = '' }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some((x) => x !== '')) rows.push(row); row = [] }
    else cur += c
  }
  if (cur !== '' || row.length) { row.push(cur); if (row.some((x) => x !== '')) rows.push(row) }
  if (!rows.length) return []
  const head = rows[0].map((h) => h.trim())
  return rows.slice(1).map((r) => Object.fromEntries(head.map((h, i) => [h, (r[i] ?? '').trim()])))
}

// Fechas: 2023-05-14, 2023/05/14, "Sun, 14 May 2023 ..." → '2023-05-14' (o null)
export function normDate(v) {
  if (!v) return null
  const m = String(v).match(/(\d{4})[-/](\d{1,2})[-/](\d{1,2})/)
  if (m) return `${m[1]}-${m[2].padStart(2, '0')}-${m[3].padStart(2, '0')}`
  const d = new Date(v)
  if (isNaN(d)) return null
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
}

// Columnas mínimas de las exportaciones reales (si no están, el archivo no es de ahí)
const LB_COLS = ['Date', 'Name', 'Year', 'Letterboxd URI']
const GR_COLS = ['Book Id', 'Title', 'Author', 'My Rating', 'Date Added', 'Exclusive Shelf']
const tiene = (rows, cols) => rows.length > 0 && cols.every((c) => c in rows[0])
const LB_URI = /^https:\/\/(boxd\.it|letterboxd\.com)\//
export const MIN_TITULOS_BONO = 2

// Huella del archivo (SHA-256): el mismo archivo no da tecoins dos veces
export async function huellaArchivo(file) {
  const buf = await crypto.subtle.digest('SHA-256', await file.arrayBuffer())
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

function stars(v) {
  const n = Number(String(v || '').replace(',', '.'))
  if (!n || n < 0.5 || n > 5) return null
  return Math.round(n * 2) / 2
}
const num = (v) => { const n = parseInt(v, 10); return n > 0 ? n : null }
const clip = (s, n) => (s || '').slice(0, n)

// Letterboxd: del zip usamos watched (todas), ratings, reviews y diary (fecha en que la viste)
function fromLetterboxd(files) {
  const by = new Map()
  // Se une por título + año: la dirección (URI) del diario y de las reseñas es la de la entrada, no la de la película
  const key = (r) => `${norm(r.Name)}|${String(r.Year || '').trim()}`
  const get = (r) => { const k = key(r); if (!by.has(k)) by.set(k, { title: r.Name, year: num(r.Year) }); const o = by.get(k); if (!o.uri && LB_URI.test(r['Letterboxd URI'] || '')) o.uri = r['Letterboxd URI']; return o }
  for (const r of files.watched || []) if (r.Name) { const o = get(r); if (!o.fallback) o.fallback = normDate(r.Date) }
  for (const r of files.ratings || []) if (r.Name) { const o = get(r); o.stars = stars(r.Rating); if (!o.fallback) o.fallback = normDate(r.Date) }
  for (const r of files.reviews || []) if (r.Name) { const o = get(r); if (r.Review) o.review = clip(r.Review, 2000); if (!o.stars) o.stars = stars(r.Rating); const d = normDate(r['Watched Date']); if (d) o.date = d }
  for (const r of files.diary || []) if (r.Name) { const o = get(r); if (!o.stars) o.stars = stars(r.Rating); const d = normDate(r['Watched Date']) || normDate(r.Date); if (d && (!o.date || d > o.date)) o.date = d }
  return [...by.values()].filter((o) => o.title && o.uri).map((o) => ({ kind: 'movie', uri: o.uri, title: o.title, creator: null, year: o.year, stars: o.stars || null, review: o.review || null, date: o.date || o.fallback || null, real: !!o.date, cover_url: null, pages: null }))
}

const NO_LB = 'Este archivo no es una exportación de Letterboxd. Bajalo de nuevo desde la web.'
const NO_GR = 'Este archivo no es una exportación de Goodreads. Bajalo de nuevo desde la web.'

export async function readLetterboxd(file) {
  const files = {}
  if (/\.zip$/i.test(file.name) || file.type.includes('zip')) {
    const z = unzipSync(new Uint8Array(await file.arrayBuffer()))
    for (const [path, data] of Object.entries(z)) {
      // Solo los archivos principales: las carpetas deleted/, orphaned/, likes/ y lists/ traen otras cosas con los mismos nombres
      if (/(^|\/)(deleted|orphaned|likes|lists|watchlist)\//i.test(path) || path.startsWith('__MACOSX/')) continue
      const base = path.split('/').pop().toLowerCase()
      if (['diary.csv', 'watched.csv', 'ratings.csv', 'reviews.csv'].includes(base)) {
        const rows = parseCSV(strFromU8(data))
        if (rows.length && !tiene(rows, LB_COLS)) throw new Error(NO_LB)
        files[base.replace('.csv', '')] = rows
      }
    }
    if (!files.watched && !files.diary && !files.ratings) throw new Error(NO_LB)
  } else {
    const rows = parseCSV(await file.text())
    if (!tiene(rows, LB_COLS)) throw new Error(NO_LB)
    const h = Object.keys(rows[0])
    files[h.includes('Review') ? 'reviews' : h.includes('Watched Date') ? 'diary' : h.includes('Rating') ? 'ratings' : 'watched'] = rows
  }
  const out = fromLetterboxd(files)
  if (!out.length) throw new Error('No encontramos películas en ese archivo')
  return out
}

export async function readGoodreads(file) {
  const rows = parseCSV(await file.text())
  if (!tiene(rows, GR_COLS)) throw new Error(NO_GR)
  const out = rows
    .filter((r) => r.Title && /^\d+$/.test(r['Book Id'] || '') && (r['Exclusive Shelf'] ? r['Exclusive Shelf'] === 'read' : !!r['Date Read']))
    .map((r) => ({ kind: 'book', book_id: r['Book Id'], title: r.Title.replace(/\s*\([^)]*#\d+[^)]*\)\s*$/, ''), creator: r.Author || null, year: num(r['Original Publication Year']) || num(r['Year Published']), stars: stars(r['My Rating']),
      review: r['My Review'] ? clip(r['My Review'].replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ''), 2000) : null, date: normDate(r['Date Read']) || normDate(r['Date Added']), real: !!normDate(r['Date Read']), fromAdded: !normDate(r['Date Read']) && !!normDate(r['Date Added']), cover_url: null, pages: num(r['Number of Pages']), translate: true }))
  if (!out.length) throw new Error('No encontramos libros leídos en ese archivo')
  return out
}

const norm = (s) => String(s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, ' ').trim()

// Libro importado cuya fecha no es de lectura real: marcado sin_fecha, o con finished_at a ≤1 día de created_at (el día de la importación; 1 día de tolerancia por zona horaria)
export function sinFechaEfectiva(item) {
  if (!item || !item.imported || item.kind !== 'book') return false
  if (item.sin_fecha) return true
  const f = String(item.finished_at || '').slice(0, 10), c = String(item.created_at || '').slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(f) || !/^\d{4}-\d{2}-\d{2}$/.test(c)) return false
  return Math.abs(Date.parse(f) - Date.parse(c)) <= 864e5
}

// Arma las filas a guardar y descarta duplicados (mismo título y mismo año de visto/leído, contra lo que ya está y dentro del archivo)
export function prepare(list, existing, uid) {
  const cur = THIS_YEAR()
  const d0 = new Date()
  const hoy = `${d0.getFullYear()}-${String(d0.getMonth() + 1).padStart(2, '0')}-${String(d0.getDate()).padStart(2, '0')}` // sin fecha: el día en que se cargó
  const byKey = new Map(existing.map((i) => [`${i.kind}|${norm(i.title)}|${String(i.finished_at || '').slice(0, 4)}`, i]))
  // Lo que se importó antes sin fecha: si ahora llega con fecha, se le pone la fecha en vez de duplicarlo
  // Lo que ya se importó antes: si ahora llega con la fecha real de visto/leído y es otra, se corrige la fecha en vez de duplicar
  const imp = new Map(existing.filter((i) => i.imported).map((i) => [`${i.kind}|${norm(i.title)}`, i]))
  const undated = new Map(existing.filter((i) => i.sin_fecha || sinFechaEfectiva(i)).map((i) => [`${i.kind}|${norm(i.title)}`, i]))
  const rows = [], fixes = []
  const fixed = new Set()
  // Completa lo que le faltaba a un título que ya estaba (reseña, estrellas) sin pisar nada
  const fill = (it, o, patch = {}) => {
    if (o.review && !it.review) patch.review = o.review
    if (o.stars && !it.stars) patch.stars = o.stars
    return patch
  }
  const addFix = (it, patch) => { if (!Object.keys(patch).length) return false; fixes.push({ id: it.id, patch }); fixed.add(it.id); return true }
  let dup = 0, sinFecha = 0, deAgregado = 0
  for (const o of list) {
    const nk = `${o.kind}|${norm(o.title)}`
    const ia = imp.get(nk)
    if (o.real && o.date && ia && !fixed.has(ia.id) && String(ia.finished_at).slice(0, 10) !== o.date) {
      if (addFix(ia, fill(ia, o, { finished_at: o.date, sin_fecha: false }))) { undated.delete(nk); continue }
    }
    const u = undated.get(nk)
    if (u && !fixed.has(u.id) && (o.date || o.review || o.stars)) {
      const cambia = o.date && (u.sin_fecha || String(u.finished_at).slice(0, 10) !== o.date)
      const patch = fill(u, o, cambia ? { finished_at: o.date, sin_fecha: false } : {})
      if (addFix(u, patch)) {
        undated.delete(nk)
        if (o.date && o.fromAdded) deAgregado++
        else if (!o.date) sinFecha++
        continue
      }
      if (o.date) { dup++; continue } // ya tiene esa misma fecha: nada que corregir
    }
    // La fecha de agregado nunca pisa ni duplica un libro ya importado (que ya tiene su fecha)
    if (o.fromAdded && ia && !sinFechaEfectiva(ia) && !fixed.has(ia.id)) {
      if (!addFix(ia, fill(ia, o))) dup++
      continue
    }
    const date = o.date || hoy
    const k = `${nk}|${date.slice(0, 4)}`
    const it = byKey.get(k)
    if (it) {
      if (it.user_id && !it.id) { Object.assign(it, fill(it, o)); continue } // repetido dentro del mismo archivo: se completa la fila
      if (!fixed.has(it.id) && addFix(it, fill(it, o))) continue
      dup++; continue
    }
    const row = { user_id: uid, kind: o.kind, title: clip(o.title, 200), creator: o.creator ? clip(o.creator, 200) : null, year: o.year || null, cover_url: o.cover_url || null, pages: o.pages || null,
      stars: o.stars || null, review: o.review || null, genre: null, sin_fecha: !o.date, finished_at: date, imported: true, tilt: 0,
      seen_where: null, format: null, uri: o.uri || null, book_id: o.book_id || null }
    byKey.set(k, row)
    rows.push(row)
    if (!o.date) sinFecha++
    else if (o.fromAdded) deAgregado++
  }
  return { rows, dup, fixes, sinFecha, deAgregado }
}

// Busca tapa (y datos que falten) de cada título nuevo en los mismos buscadores que usa "Sumar un título".
// Solo se acepta un resultado cuyo título coincide; si no aparece, el título entra igual (con tapa generada).
export async function enrich(rows, onProgress, conc = 6) {
  let done = 0, next = 0
  const todo = rows.filter((r) => !r.cover_url)
  async function worker() {
    while (next < todo.length) {
      const r = todo[next++]
      try {
        const lim = () => new Promise((res) => setTimeout(() => res([]), 12000))
        const n = norm(r.title)
        const byName = (f) => norm(f.title) === n || norm(f.original_title) === n
        let found = await Promise.race([searchTitles(r.kind, r.title, r.kind === 'book' ? r.creator : ''), lim()])
        // Goodreads trae los títulos en inglés: se pide el título en castellano de la edición en español
        if (r.translate) {
          try {
            const q = new URLSearchParams({ title: r.title, ...(r.creator ? { author: r.creator } : {}) })
            const t = await Promise.race([fetch(`/api/titulo-es?${q}`).then((x) => x.json()), lim().then(() => ({}))])
            if (t?.title) r.title = clip(t.title, 200)
          } catch {}
        }
        let m = found.find((f) => f.cover_url && byName(f) && (r.kind !== 'movie' || !r.year || (f.year && Math.abs(f.year - r.year) <= 1)))
        if (!m && r.kind === 'movie' && r.year) {
          // Título en otro idioma (ej. el original): se busca con el año y se acepta el resultado de ese año.
          found = await Promise.race([searchTitles(r.kind, r.title, '', r.year), lim()])
          m = found.find((f) => f.cover_url && (byName(f) || f.year === r.year))
        }
        if (m) {
          r.cover_url = m.cover_url
          if (!r.creator && m.creator) r.creator = clip(m.creator, 200)
          if (!r.year && m.year) r.year = m.year
          if (!r.pages && r.kind === 'book' && m.pages) r.pages = m.pages
          if (m.genres?.length) r.genre = m.genres.join(',')
        }
      } catch {}
      onProgress?.(++done, todo.length)
    }
  }
  await Promise.all(Array.from({ length: Math.min(conc, todo.length) }, worker))
  return rows
}
