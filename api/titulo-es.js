// Título en castellano de un libro (para los importados de Goodreads, que vienen en inglés).
// Busca el trabajo en Open Library y mira sus ediciones en español; si no hay, prueba Google Books en castellano.
const norm = (x) => (x || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim()
const UA = { headers: { 'User-Agent': 'teca (appteca.com.ar)' } }

export default async function handler(req, res) {
  const title = String(req.query.title || '').trim()
  const author = String(req.query.author || '').trim()
  if (title.length < 2) return res.status(200).json({ title: null })
  res.setHeader('Cache-Control', 's-maxage=604800, stale-while-revalidate=2592000')
  const lastA = norm(author).split(' ').pop()
  const sameAuthor = (names) => !lastA || (names || []).some((n) => norm(n).includes(lastA))
  try {
    const s = await (await fetch(`https://openlibrary.org/search.json?${new URLSearchParams({ title, ...(author ? { author } : {}), limit: '4', fields: 'key,title,author_name' })}`, UA)).json()
    for (const w of (s.docs || []).filter((d) => sameAuthor(d.author_name)).slice(0, 2)) {
      const e = await (await fetch(`https://openlibrary.org${w.key}/editions.json?limit=100`, UA)).json()
      const es = (e.entries || []).find((x) => x.title && (x.languages || []).some((l) => l.key === '/languages/spa'))
      if (es) return res.status(200).json({ title: es.title })
    }
  } catch {}
  try {
    const key = process.env.GOOGLE_BOOKS_KEY ? `&key=${process.env.GOOGLE_BOOKS_KEY}` : ''
    const q = encodeURIComponent(`intitle:${title}${author ? ` inauthor:${author}` : ''}`)
    const j = await (await fetch(`https://www.googleapis.com/books/v1/volumes?q=${q}&maxResults=10&langRestrict=es${key}`)).json()
    const hit = (j.items || []).map((i) => i.volumeInfo).find((v) => v && v.language === 'es' && sameAuthor(v.authors))
    if (hit) return res.status(200).json({ title: hit.subtitle && hit.title.length < 18 ? `${hit.title}: ${hit.subtitle}` : hit.title })
  } catch {}
  res.status(200).json({ title: null })
}
