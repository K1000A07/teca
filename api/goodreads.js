// Lee la estantería "read" pública de un perfil de Goodreads (RSS, hasta 100 libros)
const tag = (s, t) => { const m = s.match(new RegExp(`<${t}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${t}>`)); return m ? m[1].trim() : '' }

export default async function handler(req, res) {
  const id = String(req.query.id || '')
  if (!/^\d{1,12}$/.test(id)) return res.status(400).json({ error: 'Link de perfil inválido' })
  try {
    const r = await fetch(`https://www.goodreads.com/review/list_rss/${id}?shelf=read&per_page=100&sort=date_read`, { headers: { 'User-Agent': 'Mozilla/5.0 (teca)' } })
    if (!r.ok) return res.status(404).json({ error: 'No pudimos leer ese perfil. Revisá que sea público.' })
    const xml = await r.text()
    const books = [...xml.matchAll(/<item>([\s\S]*?)<\/item>/g)].map((m) => {
      const it = m[1]
      const pages = parseInt(tag(it, 'num_pages'), 10)
      return {
        title: tag(it, 'title').replace(/\s*\([^)]*#\d+[^)]*\)\s*$/, ''), author: tag(it, 'author_name'), stars: Number(tag(it, 'user_rating')) || 0,
        date: tag(it, 'user_read_at') || '', review: tag(it, 'user_review').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').trim(),
        year: parseInt(tag(it, 'book_published'), 10) || null, pages: pages > 0 ? pages : null, cover: tag(it, 'book_large_image_url') || tag(it, 'book_image_url') || null,
      }
    }).filter((b) => b.title)
    res.setHeader('Cache-Control', 'no-store')
    res.status(200).json({ books })
  } catch {
    res.status(502).json({ error: 'No pudimos leer ese perfil. Probá de nuevo o subí el archivo.' })
  }
}
