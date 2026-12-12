// Helpers de servidor para el Buscador: Dónde verla (TMDB AR), Descubrir por género y Preguntale a teca (Gemini 2.5 Flash-Lite).
// Empieza con "_" así NO cuenta como función extra en el límite de 12 de Vercel Hobby.

const SUPABASE_URL = 'https://oeppdldydozrraebsquz.supabase.co'
const SUPABASE_KEY = 'sb_publishable_St106bWGOlC32-woOSJipw_bizgRilX'

const TMDB_GENRES = { 28: ['accion'], 12: ['accion'], 10759: ['accion'], 16: ['animacion'], 35: ['comedia'], 80: ['thriller'], 53: ['thriller'], 99: ['noficcion'], 18: ['drama'], 14: ['fantasia'], 36: ['historia'], 10752: ['historia'], 10768: ['historia'], 27: ['terror'], 9648: ['misterio'], 10749: ['amor'], 878: ['scifi'], 10765: ['scifi', 'fantasia'] }
const GENRE_TO_TMDB = {
  movie: { amor: 10749, drama: 18, comedia: 35, thriller: 53, misterio: 9648, terror: 27, scifi: 878, fantasia: 14, accion: 28, historia: 36, animacion: 16, noficcion: 99 },
  tv: { amor: 10749, drama: 18, comedia: 35, thriller: 80, misterio: 9648, terror: 9648, scifi: 10765, fantasia: 10765, accion: 10759, historia: 10768, animacion: 16, noficcion: 99 },
}
const fromTmdb = (ids = []) => [...new Set(ids.flatMap((i) => TMDB_GENRES[i] || []))].slice(0, 3)
const norm = (x) => (x || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()

const PLAT_MAP = [
  [/netflix/i, 'Netflix'],
  [/amazon prime|prime video/i, 'Prime Video'],
  [/^max$|hbo max/i, 'Max'],
  [/disney/i, 'Disney+'],
  [/apple tv/i, 'Apple TV+'],
  [/mubi/i, 'Mubi'],
  [/paramount/i, 'Paramount+'],
  [/mercado play/i, 'Mercado Play'],
  [/flow/i, 'Flow'],
  [/star\+/i, 'Disney+'],
  [/google play/i, 'Google Play'],
]
function cleanProvider(p) {
  const raw = p.provider_name || ''
  const hit = PLAT_MAP.find(([re]) => re.test(raw))
  return {
    name: hit ? hit[1] : raw,
    logo: p.logo_path ? `https://image.tmdb.org/t/p/w92${p.logo_path}` : null,
  }
}
function dedupeProviders(list = []) {
  const seen = new Set()
  const out = []
  for (const p of list) {
    const c = cleanProvider(p)
    if (!c.name || seen.has(c.name)) continue
    seen.add(c.name)
    out.push(c)
  }
  return out
}

// ----- 1) Dónde verla + ficha detallada (Argentina, TMDB) -----
async function itunesPoster(kind, title) {
  if (!title) return null
  try {
    const media = kind === 'show' || kind === 'tv' ? '&media=tvShow&entity=tvSeason' : '&media=movie&entity=movie'
    const j = await fetch(`https://itunes.apple.com/search?country=ar&lang=es_mx&limit=3&term=${encodeURIComponent(title)}${media}`).then((r) => r.json())
    const art = (j.results || []).find((r) => r.artworkUrl100)?.artworkUrl100
    return art ? art.replace(/\/\d+x\d+(bb)?\./, '/600x900bb.') : null
  } catch {
    return null
  }
}

const getTmdbKey = () => (process.env.TMDB_KEY || process.env.TMDB_API_KEY || process.env.TMDB_TOKEN || process.env.TMDB_ACCESS_TOKEN || '').trim()

async function tmdbJson(path, key) {
  const isBearer = key.length > 45 || key.includes('.')
  const url = isBearer
    ? `https://api.themoviedb.org/3${path}`
    : `https://api.themoviedb.org/3${path}${path.includes('?') ? '&' : '?'}api_key=${encodeURIComponent(key)}`
  const r = await fetch(url, isBearer ? { headers: { Authorization: `Bearer ${key}` } } : undefined)
  if (!r.ok) return {}
  return r.json().catch(() => ({}))
}

export async function handleDonde(req, res, nowPlaying) {
  const key = getTmdbKey()
  if (!key) {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(200).json({ providers: { flatrate: [], rent: [], buy: [] }, no_tmdb: true })
  }

  const kindParam = req.query.kind === 'show' || req.query.kind === 'tv' ? 'tv' : 'movie'
  let tmdbId = parseInt(req.query.id) || null
  const title = String(req.query.title || '').trim()
  const year = parseInt(req.query.year) || null

  try {
    if (!tmdbId && title) {
      const yParam = year ? (kindParam === 'movie' ? `&year=${year}` : `&first_air_date_year=${year}`) : ''
      const s = await tmdbJson(`/search/${kindParam}?query=${encodeURIComponent(title)}&language=es-AR${yParam}`, key)
      const first = (s.results || [])[0]
      if (!first && year) {
        const s2 = await tmdbJson(`/search/${kindParam}?query=${encodeURIComponent(title)}&language=es-AR`, key)
        tmdbId = (s2.results || [])[0]?.id || null
      } else {
        tmdbId = first?.id || null
      }
    }
    if (!tmdbId) {
      res.setHeader('Cache-Control', 'no-store')
      return res.status(200).json({ providers: { flatrate: [], rent: [], buy: [] } })
    }

    const [det, playing] = await Promise.all([
      tmdbJson(`/${kindParam}/${tmdbId}?language=es-AR&append_to_response=watch/providers,credits`, key),
      kindParam === 'movie' ? nowPlaying(key).catch(() => new Set()) : Promise.resolve(new Set()),
    ])

    const ar = det?.['watch/providers']?.results?.AR || {}
    const director = kindParam === 'movie'
      ? (det.credits?.crew || []).find((c) => c.job === 'Director')?.name
      : (det.created_by || [])[0]?.name

    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800')
    return res.status(200).json({
      tmdb_id: tmdbId,
      title: det.title || det.name || title,
      creator: director || '',
      year: parseInt((det.release_date || det.first_air_date || '').slice(0, 4)) || year || null,
      overview: det.overview || '',
      runtime: det.runtime || (det.episode_run_time || [])[0] || null,
      seasons: kindParam === 'tv' ? det.number_of_seasons || null : null,
      genres: (det.genres || []).flatMap((g) => TMDB_GENRES[g.id] || []).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3),
      cover_url: det.poster_path ? `https://image.tmdb.org/t/p/w500${det.poster_path}` : null,
      in_theaters: kindParam === 'movie' ? playing.has(tmdbId) : false,
      providers: {
        flatrate: dedupeProviders([...(ar.flatrate || []), ...(ar.free || []), ...(ar.ads || [])]),
        rent: dedupeProviders(ar.rent),
        buy: dedupeProviders(ar.buy),
      },
    })
  } catch {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(200).json({ providers: { flatrate: [], rent: [], buy: [] } })
  }
}

// ----- 2) Descubrir en catálogo global TMDB por género/orden (respaldo cuando hay pocos en teca) -----
export async function handleDescubrir(req, res) {
  const key = getTmdbKey()
  if (!key) {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(200).json([])
  }
  const kind = req.query.kind === 'show' ? 'tv' : 'movie'
  const genre = String(req.query.genre || '').trim()
  const sort = req.query.sort === 'newest_release'
    ? (kind === 'movie' ? 'primary_release_date.desc' : 'first_air_date.desc')
    : req.query.sort === 'rating' ? 'vote_average.desc' : 'popularity.desc'
  const gid = GENRE_TO_TMDB[kind]?.[genre]
  const minVotes = sort === 'vote_average.desc' ? '&vote_count.gte=250' : '&vote_count.gte=40'
  const today = new Date().toISOString().slice(0, 10)
  const dateCap = kind === 'movie' ? `&primary_release_date.lte=${today}` : `&first_air_date.lte=${today}`
  try {
    const j = await tmdbJson(`/discover/${kind}?language=es-AR&watch_region=AR&sort_by=${sort}${gid ? `&with_genres=${gid}` : ''}${minVotes}${dateCap}`, key)
    const out = (j.results || []).slice(0, 12).map((d) => ({
      tmdb_id: d.id,
      kind: kind === 'tv' ? 'show' : 'movie',
      title: d.title || d.name,
      creator: '',
      year: parseInt((d.release_date || d.first_air_date || '').slice(0, 4)) || null,
      genres: fromTmdb(d.genre_ids),
      cover_url: d.poster_path ? `https://image.tmdb.org/t/p/w500${d.poster_path}` : null,
      overview: d.overview || '',
    }))
    if (out.length) res.setHeader('Cache-Control', 's-maxage=43200, stale-while-revalidate=86400')
    else res.setHeader('Cache-Control', 'no-store')
    return res.status(200).json(out)
  } catch {
    res.setHeader('Cache-Control', 'no-store')
    return res.status(200).json([])
  }
}

// ----- 3) Preguntale a teca (IA con Gemini 2.5 Flash-Lite + verificación real en TMDB / Libros) -----
async function checkRateLimit(token) {
  if (!token) return true
  try {
    const r = await fetch(`${SUPABASE_URL}/rest/v1/rpc/registrar_busqueda_ia`, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
      body: '{}',
    })
    if (!r.ok) return true // fail-open si todavía no corrieron SQL 58
    const ok = await r.json()
    return ok !== false
  } catch {
    return true
  }
}

async function verifyMovieOrShow(cand, key, playing) {
  const kind = cand.kind === 'show' ? 'tv' : 'movie'
  const tryQueries = [cand.original_title, cand.title].filter(Boolean)
  let hit = null
  for (const q of tryQueries) {
    const yParam = cand.year ? (kind === 'movie' ? `&year=${cand.year}` : `&first_air_date_year=${cand.year}`) : ''
    const j = await tmdbJson(`/search/${kind}?query=${encodeURIComponent(q)}&language=es-AR${yParam}`, key)
    hit = (j.results || [])[0]
    if (!hit && yParam) {
      const j2 = await tmdbJson(`/search/${kind}?query=${encodeURIComponent(q)}&language=es-AR`, key)
      hit = (j2.results || [])[0]
    }
    if (hit) break
  }
  if (!hit) {
    const k = kind === 'tv' ? 'show' : 'movie'
    const cover_url = await itunesPoster(k, cand.original_title || cand.title) || (cand.original_title ? await itunesPoster(k, cand.title) : null)
    return {
      kind: k,
      title: cand.title,
      original_title: cand.original_title || null,
      creator: cand.creator || '',
      year: cand.year || null,
      cover_url,
      genres: [],
      providers: { flatrate: [], rent: [] },
      reason: cand.reason || '',
    }
  }

  const det = await tmdbJson(`/${kind}/${hit.id}?language=es-AR&append_to_response=watch/providers,credits`, key)
  const ar = det?.['watch/providers']?.results?.AR || {}
  const director = kind === 'movie'
    ? (det.credits?.crew || []).find((c) => c.job === 'Director')?.name
    : (det.created_by || [])[0]?.name

  const posterPath = det.poster_path || hit.poster_path
  const cover_url = posterPath
    ? `https://image.tmdb.org/t/p/w500${posterPath}`
    : await itunesPoster(kind, cand.original_title || cand.title)

  return {
    tmdb_id: hit.id,
    kind: kind === 'tv' ? 'show' : 'movie',
    title: det.title || det.name || hit.title || hit.name || cand.title,
    original_title: hit.original_title || hit.original_name || cand.original_title || null,
    creator: director || cand.creator || '',
    year: parseInt((hit.release_date || hit.first_air_date || '').slice(0, 4)) || cand.year || null,
    seasons: kind === 'tv' ? det.number_of_seasons || null : null,
    runtime: det.runtime || (det.episode_run_time || [])[0] || null,
    genres: fromTmdb(hit.genre_ids),
    cover_url,
    overview: det.overview || '',
    in_theaters: kind === 'movie' ? playing.has(hit.id) : false,
    providers: {
      flatrate: dedupeProviders([...(ar.flatrate || []), ...(ar.free || []), ...(ar.ads || [])]),
      rent: dedupeProviders(ar.rent),
    },
    reason: cand.reason || '',
  }
}

async function openLibCover(title, creator) {
  try {
    const q = `${title} ${creator || ''}`.trim()
    const j = await fetch(`https://openlibrary.org/search.json?q=${encodeURIComponent(q)}&limit=4&fields=cover_i`).then((r) => r.json())
    const id = (j.docs || []).find((d) => d.cover_i)?.cover_i
    return id ? `https://covers.openlibrary.org/b/id/${id}-M.jpg` : null
  } catch {
    return null
  }
}

async function verifyBook(cand) {
  const gKey = process.env.GOOGLE_BOOKS_KEY ? `&key=${process.env.GOOGLE_BOOKS_KEY}` : ''
  const qParts = [`intitle:${cand.title}`]
  if (cand.creator) qParts.push(`inauthor:${cand.creator.split(' ').pop()}`)
  const url = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(qParts.join(' '))}&maxResults=5&printType=books&country=AR&langRestrict=es${gKey}`
  let j = await fetch(url).then((r) => r.json()).catch(() => ({}))
  if (!(j.items || []).length) {
    const url2 = `https://www.googleapis.com/books/v1/volumes?q=${encodeURIComponent(`${cand.title} ${cand.creator || ''}`.trim())}&maxResults=5&printType=books&country=AR${gKey}`
    j = await fetch(url2).then((r) => r.json()).catch(() => ({}))
  }
  const best = (j.items || []).find((x) => x.volumeInfo?.imageLinks?.thumbnail) || (j.items || [])[0]
  if (!best) {
    const cover_url = await openLibCover(cand.title, cand.creator)
    return {
      kind: 'book',
      title: cand.title,
      creator: cand.creator || '',
      year: cand.year || null,
      pages: null,
      cover_url,
      genres: [],
      overview: '',
      reason: cand.reason || '',
    }
  }
  const v = best.volumeInfo || {}
  const gbCover = v.imageLinks?.thumbnail ? v.imageLinks.thumbnail.replace('http://', 'https://').replace('&edge=curl', '') : null
  const cover_url = gbCover || await openLibCover(v.title || cand.title, (v.authors || [])[0] || cand.creator)
  return {
    kind: 'book',
    title: v.title || cand.title,
    creator: (v.authors || [])[0] || cand.creator || '',
    year: parseInt((v.publishedDate || '').slice(0, 4)) || cand.year || null,
    pages: v.pageCount || null,
    cover_url,
    genres: [],
    overview: v.description || '',
    reason: cand.reason || '',
  }
}

let geminiModelCache = { at: 0, list: [], winner: null }

async function getGeminiModels(apiKey) {
  if (process.env.GEMINI_MODEL) return [process.env.GEMINI_MODEL.replace(/^models\//, '')]
  const fresh = Date.now() - geminiModelCache.at < 6 * 3600e3
  if (fresh && geminiModelCache.winner) {
    return [geminiModelCache.winner, ...geminiModelCache.list.filter((m) => m !== geminiModelCache.winner)].slice(0, 4)
  }
  if (fresh && geminiModelCache.list.length) return geminiModelCache.list.slice(0, 4)

  const fallback = ['gemini-flash-lite-latest', 'gemini-3.5-flash-lite', 'gemini-3.1-flash-lite', 'gemini-3.8-flash', 'gemini-flash-latest']
  try {
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?pageSize=100&key=${encodeURIComponent(apiKey)}`)
    if (!r.ok) return fallback
    const j = await r.json()
    const bad = /(embedding|imagen|veo|tts|audio|live|image|robotics|computer-use|deep-research|aqa|gemma|learnlm|lyria|exp|001$|1\.0|1\.5|2\.0)/i
    const candidates = (j.models || [])
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((id) => /^gemini-/i.test(id) && /flash/i.test(id) && !bad.test(id))

    const score = (id) => {
      const isLite = /flash-lite/i.test(id) ? 1000 : 0
      const isStable = !/preview/i.test(id) ? 20 : 0
      const verMatch = id.match(/gemini-(\d+(?:\.\d+)?)/i)
      const ver = verMatch ? parseFloat(verMatch[1]) * 10 : (/latest$/i.test(id) ? 34 : 0)
      return isLite + isStable + ver
    }

    const sorted = [...new Set(candidates)].sort((a, b) => score(b) - score(a))
    const list = sorted.length ? sorted : fallback
    geminiModelCache = { at: Date.now(), list, winner: geminiModelCache.winner }
    return list.slice(0, 4)
  } catch {
    return fallback
  }
}

const PROMPT_GENRES = [
  ['terror', /terror|horror|miedo|sustos?|slasher|zombis?|vampiros?/i],
  ['comedia', /comedia|gracios|divertid|re[ií]r|humor|risa/i],
  ['amor', /amor|rom[aá]ntic|romance|enamor|novi[oa]s?|pareja/i],
  ['drama', /drama|emotiv|llorar|sensible|triste/i],
  ['thriller', /thriller|suspenso|tensi[oó]n|policial|crimen|asesin/i],
  ['misterio', /misterio|detective|enigma|whodunit/i],
  ['scifi', /ciencia ficci|sci-?fi|futuro|espacio|distop/i],
  ['fantasia', /fantas[ií]|magia|drag[oó]n|hechic/i],
  ['accion', /acci[oó]n|aventura|superh[eé]roe|pelea/i],
  ['historia', /hist[oó]ric|guerra|[eé]poca|biograf/i],
  ['animacion', /animaci[oó]n|animad|anime|pixar|ghibli/i],
  ['noficcion', /documental|no ficci|hechos reales|true crime/i],
]

const PROMPT_COUNTRIES = [
  ['AR', /argentin[oa]s?|argentina|porte[ñn][oa]s?|buenos aires/i],
  ['ES', /espa[ñn]ol[ae]?s?|espa[ñn]a/i],
  ['MX', /mexican[oa]s?|m[eé]xico/i],
  ['BR', /brasile[ñn][oa]s?|brasil/i],
  ['UY', /uruguay[oa]s?|uruguay/i],
  ['CL', /chilen[oa]s?|chile/i],
  ['CO', /colombian[oa]s?|colombia/i],
  ['KR', /corean[oa]s?|corea|k-?drama/i],
  ['JP', /japon[eé]s|japones[ae]s?|jap[oó]n/i],
  ['FR', /franc[eé]s|frances[ae]s?|francia/i],
  ['IT', /italian[oa]s?|italia/i],
  ['GB', /brit[aá]nic[oa]s?|ingles[ae]s?|reino unido|inglaterra/i],
  ['DE', /alem[aá]n|aleman[ae]s?|alemania/i],
]

function detectPromptKind(prompt) {
  const wantsBook = /\blibros?\b|\bnovelas?\b|\bleer\b|\bcuentos?\b/i.test(prompt)
  const wantsMovie = /\bpelis?\b|\bpel[ií]culas?\b|\bcine\b/i.test(prompt)
  const wantsShow = /\bseries?\b|\bminiseries?\b|\bmaratonear\b|\btemporadas?\b/i.test(prompt)
  if (wantsBook && !wantsMovie && !wantsShow) return 'book'
  if (wantsShow && !wantsMovie && !wantsBook) return 'show'
  if (wantsMovie && !wantsShow && !wantsBook) return 'movie'
  return null
}

function detectRecency(prompt, newestFilter, curYear) {
  const clean = (prompt || '').replace(/\b(nueva\s+york|nuevo\s+m[eé]xico|nueva\s+zelanda|nueva\s+orleans|nueva\s+jersey|nueva\s+inglaterra|nuevo\s+mundo|nueva\s+vida|nueva\s+casa|nueva\s+familia|nueva\s+escuela)\b/gi, '')
  const wantsThisYear = new RegExp(`\\beste a[ñn]o\\b|\\b${curYear}\\b|\\ben cines\\b|\\bcartelera\\b|reci[eé]n estrenad|\\bestrenos?\\b`, 'i').test(clean)
  const promptWantsRecent = wantsThisYear || /\b(nuevas?|nuevos?|recientes?|actuales?|últimas?|ultimas?|últimos?|ultimos?)\b/i.test(clean)
  const wantsRecent = promptWantsRecent || !!newestFilter
  return { wantsThisYear, promptWantsRecent, wantsRecent }
}

async function fetchFreshTmdbContext(prompt, newestFilter, tmdbKey, curYear, today) {
  const pKind = detectPromptKind(prompt)
  if (!tmdbKey || pKind === 'book') return ''

  const country = PROMPT_COUNTRIES.find(([, re]) => re.test(prompt))?.[0] || null
  const { wantsThisYear, promptWantsRecent } = detectRecency(prompt, newestFilter, curYear)
  // Solo inyectamos estrenos genéricos de TMDB si el usuario pidió actualidad/estrenos en su texto o un país concreto
  // (no cuando solo tocó el chip "Más nuevas" sobre un tema específico como "Navidad en Nueva York")
  if (!promptWantsRecent && !country) return ''
  const wantsRecent = promptWantsRecent || !!newestFilter

  const kind = pKind === 'show' ? 'tv' : 'movie'
  const dateField = kind === 'movie' ? 'primary_release_date' : 'first_air_date'
  const genres = PROMPT_GENRES.filter(([, re]) => re.test(prompt)).map(([k]) => GENRE_TO_TMDB[kind]?.[k]).filter(Boolean)
  const uniqGids = [...new Set(genres)]
  const cParam = country ? `&with_origin_country=${country}` : ''
  // El cine local/argentino tiene menos votos globales en TMDB que Hollywood: bajamos el umbral
  const lowVotes = country ? 1 : 5
  const midVotes = country ? 2 : 15

  const jobs = []
  if (country) {
    const gParam = uniqGids.length ? `&with_genres=${uniqGids.join(',')}` : ''
    if (wantsRecent) {
      jobs.push(tmdbJson(`/discover/${kind}?language=es-AR&sort_by=popularity.desc${cParam}${gParam}&${dateField}.gte=${curYear}-01-01&${dateField}.lte=${today}&vote_count.gte=${lowVotes}`, tmdbKey))
      jobs.push(tmdbJson(`/discover/${kind}?language=es-AR&sort_by=popularity.desc${cParam}${gParam}&${dateField}.gte=${curYear - 1}-01-01&${dateField}.lte=${today}&vote_count.gte=${midVotes}`, tmdbKey))
      jobs.push(tmdbJson(`/discover/${kind}?language=es-AR&sort_by=${dateField}.desc${cParam}${gParam}&${dateField}.gte=${curYear - 1}-01-01&${dateField}.lte=${today}&vote_count.gte=${lowVotes}`, tmdbKey))
    } else {
      jobs.push(tmdbJson(`/discover/${kind}?language=es-AR&sort_by=popularity.desc${cParam}${gParam}&${dateField}.lte=${today}&vote_count.gte=${midVotes}`, tmdbKey))
      jobs.push(tmdbJson(`/discover/${kind}?language=es-AR&sort_by=popularity.desc${cParam}${gParam}&${dateField}.gte=${curYear - 2}-01-01&${dateField}.lte=${today}&vote_count.gte=${lowVotes}`, tmdbKey))
    }
  } else if (uniqGids.length >= 2) {
    jobs.push(tmdbJson(`/discover/${kind}?language=es-AR&sort_by=popularity.desc&with_genres=${uniqGids.slice(0, 3).join(',')}&${dateField}.gte=${curYear}-01-01&${dateField}.lte=${today}&vote_count.gte=3`, tmdbKey))
    jobs.push(tmdbJson(`/discover/${kind}?language=es-AR&sort_by=popularity.desc&with_genres=${uniqGids.slice(0, 2).join(',')}&${dateField}.gte=${curYear - 1}-01-01&${dateField}.lte=${today}&vote_count.gte=10`, tmdbKey))
    jobs.push(tmdbJson(`/discover/${kind}?language=es-AR&sort_by=popularity.desc&with_genres=${uniqGids.join('|')}&${dateField}.gte=${curYear}-01-01&${dateField}.lte=${today}&vote_count.gte=15`, tmdbKey))
  } else if (uniqGids.length === 1) {
    jobs.push(tmdbJson(`/discover/${kind}?language=es-AR&sort_by=popularity.desc&with_genres=${uniqGids[0]}&${dateField}.gte=${curYear}-01-01&${dateField}.lte=${today}&vote_count.gte=8`, tmdbKey))
    jobs.push(tmdbJson(`/discover/${kind}?language=es-AR&sort_by=popularity.desc&with_genres=${uniqGids[0]}&${dateField}.gte=${curYear - 1}-01-01&${dateField}.lte=${today}&vote_count.gte=25`, tmdbKey))
  } else {
    jobs.push(tmdbJson(`/discover/${kind}?language=es-AR&sort_by=popularity.desc&${dateField}.gte=${curYear}-01-01&${dateField}.lte=${today}&vote_count.gte=20`, tmdbKey))
  }
  if (kind === 'movie' && wantsThisYear && !country) {
    jobs.push(tmdbJson(`/movie/now_playing?region=AR&language=es-AR&page=1`, tmdbKey))
  }

  const batches = await Promise.all(jobs.map((p) => p.catch(() => ({}))))
  const seenIds = new Set()
  const lines = []
  for (const b of batches) {
    for (const d of (b.results || [])) {
      if (!d?.id || seenIds.has(d.id)) continue
      seenIds.add(d.id)
      const title = d.title || d.name
      const orig = d.original_title || d.original_name || ''
      const yr = parseInt((d.release_date || d.first_air_date || '').slice(0, 4)) || ''
      if (!title || !yr) continue
      const g = fromTmdb(d.genre_ids).join(', ')
      const ov = (d.overview || '').replace(/\s+/g, ' ').trim().slice(0, 110)
      lines.push(`- ${title}${orig && orig !== title ? ` (${orig})` : ''} [${yr}${g ? ` · ${g}` : ''}]${ov ? `: ${ov}` : ''}`)
      if (lines.length >= 36) break
    }
    if (lines.length >= 36) break
  }
  return lines.join('\n')
}

async function fetchTecaCommunityContext(token, prompt) {
  if (!token) return ''
  const pKind = detectPromptKind(prompt)
  const rpc = (p_sort) => fetch(`${SUPABASE_URL}/rest/v1/rpc/buscar_catalogo_teca`, {
    method: 'POST',
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ p_kind: pKind, p_genre: null, p_min_stars: null, p_only_friends: false, p_sort, p_limit: 24 }),
  }).then((r) => (r.ok ? r.json() : [])).catch(() => [])

  const [newest, recent] = await Promise.all([rpc('newest_release'), rpc('recent_teca')])
  const seenKey = new Set()
  const lines = []
  for (const x of [...(Array.isArray(newest) ? newest : []), ...(Array.isArray(recent) ? recent : [])]) {
    if (!x?.title) continue
    const k = `${x.kind}|${norm(x.title)}`
    if (seenKey.has(k)) continue
    seenKey.add(k)
    const parts = [x.year, x.kind === 'book' ? 'libro' : x.kind === 'show' ? 'serie' : 'peli', x.genre, x.creator ? `de ${x.creator}` : ''].filter(Boolean)
    lines.push(`- ${x.title} [${parts.join(' · ')}]`)
    if (lines.length >= 30) break
  }
  return lines.join('\n')
}

export async function handleIa(req, res, nowPlaying) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Usá POST' })
  res.setHeader('Cache-Control', 'no-store')

  const apiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || process.env.GEMINI_KEY || process.env.GOOGLE_AI_KEY || '').trim()
  if (!apiKey) {
    const envTag = [process.env.VERCEL_ENV, (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7)].filter(Boolean).join(' · ')
    return res.status(503).json({ error: `Falta activar GEMINI_API_KEY en Vercel${envTag ? ` (${envTag})` : ''}` })
  }

  const token = (req.headers.authorization || '').replace('Bearer ', '')
  const allowed = await checkRateLimit(token)
  if (!allowed) return res.status(429).json({ error: 'Hiciste muchas búsquedas seguidas. Probá de nuevo en un rato.' })

  const body = req.body || {}
  const prompt = String(body.prompt || '').trim().slice(0, 500)
  if (prompt.length < 3) return res.status(400).json({ error: 'Escribí o decí qué tenés ganas de ver o leer.' })

  const excludeTeca = body.excludeTeca !== false
  const seen = Array.isArray(body.seen) ? body.seen.slice(0, 180) : []
  const saved = Array.isArray(body.saved) ? body.saved.slice(0, 80) : []
  const favs = Array.isArray(body.favs) ? body.favs.slice(0, 20) : []
  const prevShown = Array.isArray(body.exclude) ? body.exclude.slice(0, 80) : []
  const prevIds = new Set((Array.isArray(body.excludeIds) ? body.excludeIds : []).map((x) => Number(x)).filter(Boolean))
  const refine = String(body.refine || '').trim()
  const filters = body.filters && typeof body.filters === 'object' ? body.filters : {}
  const filterNewest = !!(filters.newest || refine === 'newest')
  const filterNetflix = !!(filters.netflix || refine === 'netflix')
  const wantsAlt = !!(body.alt || refine === 'alt' || prevShown.length > 0)

  const now = new Date()
  const curYear = now.getFullYear()
  const today = now.toISOString().slice(0, 10)
  const tmdbKey = getTmdbKey()
  const country = PROMPT_COUNTRIES.find(([, re]) => re.test(prompt))?.[0] || null
  const { wantsThisYear, promptWantsRecent, wantsRecent } = detectRecency(prompt, filterNewest, curYear)
  const [freshCatalog, tecaCatalog] = await Promise.all([
    fetchFreshTmdbContext(prompt, filterNewest, tmdbKey, curYear, today).catch(() => ''),
    (promptWantsRecent || country === 'AR') ? fetchTecaCommunityContext(token, prompt).catch(() => '') : Promise.resolve(''),
  ])

const PROMPT_PLATFORMS = [
  ['Netflix', /\bnetflix\b/i],
  ['Prime Video', /\b(?:prime\s*video|amazon\s*prime|en\s+prime)\b/i],
  ['Disney+', /\bdisney\+?\b/i],
  ['Max', /\b(?:hbo\s*max|en\s+max|hbo)\b/i],
  ['Apple TV+', /\bapple\s*tv\+?\b/i],
  ['Mubi', /\bmubi\b/i],
  ['Paramount+', /\bparamount\+?\b/i],
  ['Flow', /\ben\s+flow\b/i],
  ['Mercado Play', /\bmercado\s*play\b/i],
]

  const wantedPlatform = PROMPT_PLATFORMS.find(([, re]) => re.test(prompt))?.[0] || (filterNetflix ? 'Netflix' : null)
  const wantCount = (wantedPlatform || wantsAlt) ? 12 : 8
  const filterRules = []
  if (filterNewest) {
    filterRules.push(`FILTRO "MÁS NUEVAS" ACTIVO: entre títulos que CUMPLAN AL 100% con la temática, lugar y clima pedidos por el usuario, elegí los más recientes posibles (preferentemente ${curYear - 5}–${curYear}). NUNCA sacrifiques ni cambies el tema pedido solo para meter un estreno de ${curYear}.`)
  }
  if (wantedPlatform) {
    filterRules.push(`PLATAFORMA PEDIDA ("${wantedPlatform}"): priorizá títulos disponibles en ${wantedPlatform} Argentina que cumplan con el pedido.`)
  }
  if (wantsAlt && prevShown.length) {
    filterRules.push('BOTÓN "DAME OTRAS" ACTIVO: el usuario quiere opciones COMPLETAMENTE DISTINTAS a las anteriores. Buscá joyas menos obvias, otros directores/autores y otros títulos que encajen igual de bien con el pedido.')
  }

  const systemPrompt = [
    'Sos el curador cultural de teca (app argentina de libros, películas y series). Hablás en castellano rioplatense cálido y conciso.',
    `FECHA ACTUAL: ${today} (año en curso: ${curYear}). Cuando el usuario diga "este año", "actual", "en cines" o "recién estrenada", se refiere estrictamente a ${curYear}.`,
    'Devolvé SIEMPRE un JSON válido con el formato: {"items":[{"kind":"movie"|"show"|"book","title":"título en español o conocido en Argentina","original_title":"título original si difiere","creator":"director o autor","year":2024,"reason":"1 sola frase corta (máx 115 caracteres), cálida y sin spoilers de por qué encaja"}]}.',
    `Devolvé exactamente ${wantCount} opciones reales que existan (NUNCA inventes títulos), ordenadas de mejor a menor coincidencia con lo pedido.`,
    'REGLA NÚMERO 1 (FIDELIDAD TEMÁTICA): cada recomendación TIENE que cumplir realmente con el tema, lugar, época o clima que pidió la persona (por ejemplo, si pidió Navidad en Nueva York, todas deben transcurrir en Navidad y/o Nueva York). Jamás metas títulos populares que no tengan nada que ver.',
    'Si el usuario pide pelis, devolvé solo "movie". Si pide series, solo "show". Si pide libros, solo "book". Si no aclara, podés mezclar.',
    wantsThisYear
      ? `REGLA ESTRICTA DE AÑO: el usuario pidió títulos de ${curYear}. Priorizá primero títulos reales estrenados en ${curYear}. Solo si no existen suficientes de ${curYear} que encajen con el pedido, completá con ${curYear - 1} aclarando brevemente en el motivo que es del año pasado (NUNCA recomiendes 2022–2023 si pidió este año).`
      : promptWantsRecent
        ? `REGLA DE ACTUALIDAD: el usuario pidió títulos nuevos/recientes. Priorizá ${curYear} y ${curYear - 1} por encima de años más viejos, siempre respetando el tema pedido.`
        : !filterNewest
          ? 'REGLA DE RELEVANCIA: el usuario NO pidió que sean nuevas. Priorizá estrictamente qué mejor encaja con la trama, clima o gusto pedido, sin importar el año (pueden ser clásicos, de los 2000, de hace unos años o recientes). No ordenes por fecha.'
          : '',
    ...filterRules,
    freshCatalog ? `ESTRENOS RECIENTES VERIFICADOS EN TMDB (SOLO usalos si encajan 100% con el tema/lugar/género pedido por el usuario; si no coinciden con el tema, IGNORÁ esta lista por completo y recomendá de tu conocimiento):\n${freshCatalog}` : '',
    tecaCatalog ? `TÍTULOS QUE LA COMUNIDAD DE TECA (ARGENTINA) ESTÁ CARGANDO AHORA (SOLO incluilos si encajan 100% con el pedido):\n${tecaCatalog}` : '',
    excludeTeca && seen.length ? `NO recomiendes ninguno de estos títulos que la persona ya vio/leyó: ${seen.join('; ')}.` : '',
    prevShown.length ? `PROHIBIDO REPETIR estos títulos ya mostrados antes (devolvé otros completamente distintos): ${prevShown.join('; ')}.` : '',
    favs.length ? `Referencia de gusto de la persona (sus favoritos): ${favs.join('; ')}.` : '',
  ].filter(Boolean).join('\n')

  try {
    const models = await getGeminiModels(apiKey)
    const payload = JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: prompt }] }],
      generationConfig: {
        responseMimeType: 'application/json',
        temperature: wantsAlt ? 0.88 : 0.72,
        maxOutputTokens: 2600,
      },
    })

    let gRes = null
    let lastStatus = 0
    let lastMsg = ''
    for (const model of models) {
      const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`
      gRes = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: payload,
      })
      if (gRes.ok) { geminiModelCache.winner = model; break }
      lastStatus = gRes.status
      const errTxt = await gRes.text().catch(() => '')
      try { lastMsg = JSON.parse(errTxt)?.error?.message || errTxt } catch { lastMsg = errTxt }
      console.error('Gemini error', model, lastStatus, lastMsg.slice(0, 300))
      if (![400, 404, 429, 500, 503].includes(lastStatus)) break
    }

    if (!gRes || !gRes.ok) {
      const detail = String(lastMsg || '').replace(/AIza[0-9A-Za-z_-]+/g, '[key]').slice(0, 140)
      return res.status(502).json({
        error: `No pudimos consultar a la IA (${lastStatus}${detail ? `: ${detail}` : ''})`,
      })
    }

    const gJson = await gRes.json()
    const parts = gJson?.candidates?.[0]?.content?.parts || []
    const rawText = (parts.find((p) => !p.thought && p.text) || parts[parts.length - 1])?.text || '{}'
    let parsed = {}
    try { parsed = JSON.parse(rawText) } catch {
      const m = rawText.match(/\{[\s\S]*\}/)
      parsed = m ? JSON.parse(m[0]) : {}
    }

    const candidates = Array.isArray(parsed.items) ? parsed.items.slice(0, wantCount) : []
    const playing = tmdbKey ? await nowPlaying(tmdbKey).catch(() => new Set()) : new Set()

    const seenSet = new Set(seen.map((t) => norm(String(t).replace(/\s*\(\d{4}\)$/, ''))))
    const savedSet = new Set(saved.map((t) => norm(String(t))))
    const prevSet = new Set(prevShown.map((t) => norm(String(t))))

    const verified = (await Promise.all(candidates.map(async (c) => {
      if (!c?.title) return null
      if (c.kind === 'book') return verifyBook(c)
      if (!tmdbKey) {
        const k = c.kind === 'show' ? 'show' : 'movie'
        const cover_url = await itunesPoster(k, c.original_title || c.title) || (c.original_title ? await itunesPoster(k, c.title) : null)
        return { kind: k, title: c.title, original_title: c.original_title || null, creator: c.creator || '', year: c.year || null, cover_url, genres: [], providers: { flatrate: [], rent: [] }, reason: c.reason || '' }
      }
      return verifyMovieOrShow(c, tmdbKey, playing)
    }))).filter(Boolean)

    // Filtro final en código para garantizar 0 duplicados, 0 repetidos en "Dame otras" y exclusión real de tu teca
    const uniq = new Set()
    const out = []
    for (const it of verified) {
      const nTitle = norm(it.title)
      const nOrig = it.original_title ? norm(it.original_title) : ''
      const k = `${it.kind}|${nTitle}`
      if (uniq.has(k)) continue
      if (prevSet.has(nTitle) || (nOrig && prevSet.has(nOrig)) || (it.tmdb_id && prevIds.has(Number(it.tmdb_id)))) continue
      const inTeca = seenSet.has(nTitle) || (nOrig && seenSet.has(nOrig))
      if (excludeTeca && inTeca) continue
      uniq.add(k)
      const isSaved = savedSet.has(nTitle) || (nOrig && savedSet.has(nOrig))
      const onWanted = wantedPlatform && it.kind !== 'book' && (it.providers?.flatrate || []).some((p) => p.name === wantedPlatform)
      if (wantedPlatform && it.kind !== 'book' && !onWanted) {
        it._deprioritize = true
      }
      out.push({ ...it, in_teca: !!inTeca, is_saved: !!isSaved })
    }

    // Si pidió una plataforma en el texto (ej. "en Max", "en Netflix") y TMDB confirmó títulos ahí en AR, priorizamos solo esos
    const platHits = wantedPlatform ? out.filter((x) => !x._deprioritize) : []
    const pool = (wantedPlatform && platHits.length > 0) ? platHits : out

    pool.sort((a, b) => {
      if (!!a._deprioritize !== !!b._deprioritize) return !!a._deprioritize - !!b._deprioritize
      if (wantsRecent) {
        if ((a.year || 0) !== (b.year || 0)) return (b.year || 0) - (a.year || 0)
      }
      return !!b.is_saved - !!a.is_saved
    })
    const finalItems = pool.slice(0, 6).map(({ _deprioritize, ...x }) => x)
    return res.status(200).json({ items: finalItems })
  } catch (e) {
    console.error('IA handler error', e)
    return res.status(500).json({ error: 'Algo falló al buscar opciones. Probá de nuevo.' })
  }
}
