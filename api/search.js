// Búsqueda de pelis y series del lado del servidor (Vercel).
// Si hay TMDB_KEY configurada usa TMDB; si no, usa el catálogo público de iTunes (Argentina).
// Con ?tipo=libros busca libros; ?tipo=donde trae plataformas AR; ?tipo=descubrir catálogo TMDB; ?tipo=ia Preguntale a teca (Gemini).
import { handleDonde, handleDescubrir, handleIa } from './_buscador-ia.js'

export default async function handler(req, res) {
  const tipo = req.query?.tipo
  if (tipo === 'libros') return libros(req, res)
  if (tipo === 'donde') return handleDonde(req, res, nowPlaying)
  if (tipo === 'descubrir') return handleDescubrir(req, res)
  if (tipo === 'ia') return handleIa(req, res, nowPlaying)
  const { type = 'movie', q = '', year = '' } = req.query
  const term = String(q).trim()
  const yr = parseInt(year) || null
  res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800')
  if (term.length < 2) return res.status(200).json([])
  try {
    const out = process.env.TMDB_KEY ? await tmdb(type, term, yr) : await itunes(type, term)
    res.status(200).json(out.slice(0, 7))
  } catch (e) {
    res.status(200).json([])
  }
}

const TMDB_GENRES = { 28: ['accion'], 12: ['accion'], 10759: ['accion'], 16: ['animacion'], 35: ['comedia'], 80: ['thriller'], 53: ['thriller'], 99: ['noficcion'], 18: ['drama'], 14: ['fantasia'], 36: ['historia'], 10752: ['historia'], 10768: ['historia'], 27: ['terror'], 9648: ['misterio'], 10749: ['amor'], 878: ['scifi'], 10765: ['scifi', 'fantasia'] }
const fromTmdb = (ids = []) => [...new Set(ids.flatMap((i) => TMDB_GENRES[i] || []))].slice(0, 3)
const WORDS = [['amor', /romance/i], ['scifi', /sci-fi|science fiction/i], ['fantasia', /fantasy/i], ['terror', /horror/i], ['thriller', /thriller|crime/i], ['misterio', /myster/i], ['comedia', /comedy/i], ['accion', /action|adventure/i], ['animacion', /anima|kids/i], ['noficcion', /documentar|reality|non-fiction/i], ['historia', /history|war/i], ['drama', /drama/i]]
const fromWords = (t = '') => WORDS.filter(([, re]) => re.test(t)).map(([k]) => k).slice(0, 3)
const big = (u) => (u ? u.replace(/\/\d+x\d+(bb)?\./, '/600x900bb.') : null)

async function itunes(type, term) {
  const base = 'https://itunes.apple.com/search?country=ar&lang=es_mx&limit=25&term=' + encodeURIComponent(term)
  if (type === 'movie') {
    const j = await (await fetch(base + '&media=movie&entity=movie')).json()
    return (j.results || []).map((r) => ({
      title: r.trackName,
      creator: r.artistName || '',
      year: parseInt((r.releaseDate || '').slice(0, 4)) || null,
      cover_url: big(r.artworkUrl100),
      genres: fromWords(r.primaryGenreName),
    }))
  }
  const j = await (await fetch(base + '&media=tvShow&entity=tvSeason')).json()
  const shows = new Map()
  for (const r of j.results || []) {
    const name = (r.artistName || r.collectionName || '').trim()
    if (!name) continue
    const m = (r.collectionName || '').match(/(?:season|temporada)\s*(\d+)/i)
    const n = m ? parseInt(m[1]) : 1
    const s = shows.get(name) || { title: name, creator: '', year: null, seasons: 0, cover_url: null, genres: fromWords(r.primaryGenreName), _first: 99 }
    s.seasons = Math.max(s.seasons, n)
    const y = parseInt((r.releaseDate || '').slice(0, 4)) || null
    if (n < s._first) { s._first = n; s.year = y; s.cover_url = big(r.artworkUrl100) }
    shows.set(name, s)
  }
  return [...shows.values()].map(({ _first, ...s }) => s)
}

async function tmdb(type, term, year = null) {
  const key = process.env.TMDB_KEY
  const kind = type === 'movie' ? 'movie' : 'tv'
  const yParam = year ? (kind === 'movie' ? `&year=${year}` : `&first_air_date_year=${year}`) : ''
  const j = await (await fetch(`https://api.themoviedb.org/3/search/${kind}?query=${encodeURIComponent(term)}&language=es-AR${yParam}&api_key=${key}`)).json()
  const top = (j.results || []).slice(0, 7)
  const playing = kind === 'movie' ? await nowPlaying(key) : new Set()
  return Promise.all(top.map(async (d) => {
    const det = await (await fetch(`https://api.themoviedb.org/3/${kind}/${d.id}?language=es-AR&append_to_response=credits&api_key=${key}`)).json().catch(() => ({}))
    const director = kind === 'movie' ? (det.credits?.crew || []).find((c) => c.job === 'Director')?.name : (det.created_by || [])[0]?.name
    return {
      tmdb_id: d.id,
      title: d.title || d.name,
      original_title: d.original_title || d.original_name || null,
      creator: director || '',
      year: parseInt((d.release_date || d.first_air_date || '').slice(0, 4)) || null,
      seasons: kind === 'tv' ? det.number_of_seasons || null : null,
      in_theaters: kind === 'movie' ? playing.has(d.id) : undefined,
      genres: fromTmdb(d.genre_ids),
      cover_url: d.poster_path ? `https://image.tmdb.org/t/p/w500${d.poster_path}` : null,
    }
  }))
}

// Pelis en cartelera en Argentina (las primeras 3 páginas alcanzan)
let cache = { at: 0, ids: new Set() }
async function nowPlaying(key) {
  if (Date.now() - cache.at < 6 * 3600e3) return cache.ids
  const ids = new Set()
  for (const page of [1, 2, 3]) {
    const j = await (await fetch(`https://api.themoviedb.org/3/movie/now_playing?region=AR&language=es-AR&page=${page}&api_key=${key}`)).json().catch(() => ({}))
    for (const m of j.results || []) ids.add(m.id)
    if (!j.total_pages || page >= j.total_pages) break
  }
  cache = { at: Date.now(), ids }
  return ids
}

// ?tipo=libros · Búsqueda de libros del lado del servidor, priorizando ediciones en castellano.
// Fuentes: Google Books (en castellano y disponibles en Argentina) + Open Library (pidiendo la edición en castellano).

const norm = (x) => (x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()

async function libros(req, res) {
  const q = String(req.query.q || '').trim()
  const author = String(req.query.author || '').trim()
  res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800')
  if (q.length < 2 && author.length < 2) return res.status(200).json([])
  const many = q.length < 2 // solo autor: traemos muchos títulos
  const [gEs, olEs, gAll] = await Promise.all([
    google(q, author, true, many).catch(() => []),
    openLibrary(q, author, many).catch(() => []),
    google(q, author, false, many).catch(() => []),
  ])
  const es = [...gEs, ...olEs.filter((r) => r.lang === 'es'), ...gAll.filter((r) => r.lang === 'es')]
  const rest = [...olEs.filter((r) => r.lang !== 'es'), ...gAll.filter((r) => r.lang !== 'es')]
  const nq = norm(q)
  const score = (r) => (norm(r.title).startsWith(nq) ? 2 : norm(r.title).includes(nq) ? 1 : 0) + (r.cover_url ? 1 : 0)
  const seen = new Set()
  const out = [...es.sort((a, b) => score(b) - score(a)), ...rest.sort((a, b) => score(b) - score(a))].filter((r) => {
    const k = norm(r.title) + '|' + norm(r.creator).split(' ').pop()
    if (seen.has(k)) return false
    seen.add(k); return true
  })
  res.status(200).json(out.slice(0, many ? 40 : 15))
}

async function google(q, author, spanish, many) {
  const parts = []
  if (q) parts.push(`intitle:${q}`)
  if (author) parts.push(`inauthor:${author}`)
  const key = process.env.GOOGLE_BOOKS_KEY ? `&key=${process.env.GOOGLE_BOOKS_KEY}` : ''
  const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(parts.join(' '))}&maxResults=${many ? 40 : 20}&printType=books&country=AR${spanish ? '&langRestrict=es' : ''}${key}`
  const j = await (await fetch(url)).json()
  return (j.items || []).map(({ volumeInfo: v }) => ({
    title: v.subtitle && v.title.length < 18 ? `${v.title}: ${v.subtitle}` : v.title,
    creator: (v.authors || [])[0] || '',
    year: parseInt((v.publishedDate || '').slice(0, 4)) || null,
    pages: v.pageCount || null,
    cover_url: v.imageLinks?.thumbnail ? v.imageLinks.thumbnail.replace('http://', 'https://').replace('&edge=curl', '') : null,
    lang: v.language || (spanish ? 'es' : null),
    categories: [...(v.categories || []), v.mainCategory || ''].filter(Boolean),
  }))
}

async function openLibrary(q, author, many) {
  const params = new URLSearchParams({
    lang: 'es', limit: many ? '40' : '10',
    fields: 'title,author_name,first_publish_year,cover_i,number_of_pages_median,subject,editions,editions.title,editions.language,editions.cover_i,editions.number_of_pages_median,editions.publish_date',
  })
  if (q) params.set('title', q)
  if (author) params.set('author', author)
  const j = await (await fetch(`https://openlibrary.org/search.json?${params}`, { headers: { 'User-Agent': 'teca (appteca.com.ar)' } })).json()
  return (j.docs || []).map((d) => {
    const ed = d.editions?.docs?.[0]
    const spa = ed && (ed.language || []).includes('spa')
    const cover = (spa && ed.cover_i) || d.cover_i
    return {
      title: spa && ed.title ? ed.title : d.title,
      creator: (d.author_name || [])[0] || '',
      year: d.first_publish_year || null,
      pages: (spa && ed.number_of_pages_median) || d.number_of_pages_median || null,
      cover_url: cover ? `https://covers.openlibrary.org/b/id/${cover}-L.jpg` : null,
      lang: spa ? 'es' : null,
      categories: (d.subject || []).slice(0, 12),
    }
  })
}
