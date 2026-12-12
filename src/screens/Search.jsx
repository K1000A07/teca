import { useEffect, useMemo, useRef, useState } from 'react'
import { sb } from '../supabase.js'
import { Avatar, Cover, Icon, Sheet, Stars, Teca } from '../ui.jsx'
import { TopBar } from './Home.jsx'
import { Marcador, RoundBtn } from '../guardados.jsx'
import { avisarSolicitud } from '../push.js'
import { GENRES, KINDS, estrenoPendiente, fmtEstreno, genreLabels, searchTitles, timeAgo } from '../lib.js'
import { useImpression } from '../track.js'

const norm = (s) => (s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim()
const fmtStars = (n) => (n ? `★ ${String(Number(n).toFixed(1)).replace('.0', '').replace('.', ',')}` : '')

const SORT_OPTS = [
  ['popular', 'Más populares en teca', 'Los más subidos y reseñados'],
  ['rating', 'Mejor puntuadas', 'Promedio de estrellas más alto'],
  ['recent_teca', 'Recién subidas a teca', 'Lo último que cargó la comunidad'],
  ['newest_release', 'Más nuevas (estreno)', 'Por año de lanzamiento más reciente'],
]
const SORT_SHORT = { popular: 'Popular', rating: 'Nota', recent_teca: 'Recientes', newest_release: 'Estreno' }

const AI_IDEAS = [
  { label: 'Amor navideño en NY (nueva)', q: 'Quiero ver una peli de amor que suceda en Navidad en Nueva York y sea bastante nueva porque ya vi todas' },
  { label: 'Libro corto para el finde', q: 'Recomendame un libro corto para leer este finde que te atrape rápido' },
  { label: 'Serie liviana en Netflix', q: 'Quiero una serie corta y divertida para maratonear en Netflix' },
  { label: 'Algo parecido a Aftersun', q: 'Busco una peli emotiva y sensible parecida a Aftersun' },
]

// Helpers para saber si ya lo tenés en tu teca o en tus guardados (saved / pendientes)
function useMisEstados(ctx) {
  const tengo = (it) =>
    ctx.saved.some((s) => s.kind === it.kind && norm(s.title) === norm(it.title)) ||
    ctx.pend.some((p) => p.kind === it.kind && norm(p.title) === norm(it.title))
  const terminado = (it) =>
    ctx.items.find((m) => m.kind === it.kind && norm(m.title) === norm(it.title)) || null

  async function toggleParaDespues(it) {
    const mioPend = ctx.pend.find((p) => p.kind === it.kind && norm(p.title) === norm(it.title))
    if (mioPend) {
      await sb.from('pendientes').delete().eq('id', mioPend.id)
      ctx.setPend((xs) => xs.filter((p) => p.id !== mioPend.id))
      return ctx.say('Lo sacaste de tus guardados')
    }
    const mioSaved = ctx.saved.find((s) => s.kind === it.kind && norm(s.title) === norm(it.title))
    if (mioSaved) {
      await sb.from('saved').delete().eq('user_id', ctx.uid).eq('item_id', mioSaved.id)
      ctx.setSaved((xs) => xs.filter((s) => s.id !== mioSaved.id))
      return ctx.say('Lo sacaste de tus guardados')
    }
    const genre = Array.isArray(it.genres) ? it.genres.join(',') : (it.genre || null)
    const row = {
      user_id: ctx.uid, estado: 'quiero', kind: it.kind, title: it.title,
      creator: it.creator || null, year: it.year ? Number(it.year) : null,
      cover_url: it.cover_url || null, pages: it.kind === 'book' ? (it.pages || null) : null,
      seasons: it.kind === 'show' ? (it.seasons || null) : null, genre,
    }
    const { data, error } = await sb.from('pendientes').insert(row).select().single()
    if (error) return ctx.say('No se pudo guardar')
    ctx.setPend((xs) => [data, ...xs])
    ctx.say('Guardado para después')
  }

  function marcarTerminado(it, before) {
    const ya = terminado(it)
    if (ya) { before?.(); setTimeout(() => ctx.openSheet({ t: 'detail', it: ya }), 40); return }
    before?.()
    const genre = Array.isArray(it.genres) ? it.genres.join(',') : (it.genre || '')
    setTimeout(() => ctx.openSheet({
      t: 'add', origen: 'buscador',
      prefill: { kind: it.kind, title: it.title, creator: it.creator || '', year: it.year || null, cover_url: it.cover_url || null, pages: it.pages || null, seasons: it.seasons || null, genre },
    }), 50)
  }

  return { tengo, terminado, toggleParaDespues, marcarTerminado }
}

// ---------- Fila horizontal scrolleable de tapas ----------
function HorizontalRow({ title, items, mode = 'rating', meta, onOpen, estados }) {
  if (!items || !items.length) return null
  return (
    <div style={{ marginTop: 18 }}>
      <div className="between pad" style={{ alignItems: 'baseline', marginBottom: 8 }}>
        <h2 className="h" style={{ fontSize: 18 }}>{title}</h2>
        {meta && <span className="light" style={{ fontSize: 10 }}>{meta}</span>}
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 11, overflowX: 'auto', padding: '2px 20px 6px', scrollbarWidth: 'none' }}>
        {items.map((it, idx) => {
          const ya = estados.terminado(it)
          const guard = !ya && estados.tengo(it)
          const fs = it.friend_sample
          return (
            <button key={`${it.kind}-${it.title}-${idx}`} onClick={() => onOpen(it)} style={{ width: 104, flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'flex-start', border: 0, background: 'none', padding: 0, textAlign: 'left', color: 'inherit' }}>
              <div style={{ position: 'relative', width: 104 }}>
                <Cover it={it} w={104} />
                {(ya || guard) && (
                  <span style={{ position: 'absolute', top: 6, right: 6, background: 'var(--lim)', color: 'var(--ink)', boxShadow: 'inset 0 0 0 1.2px var(--ink)', borderRadius: 99, padding: '2px 6px', fontSize: 9.5, fontWeight: 800 }}>
                    {ya ? 'En tu teca' : 'Guardada'}
                  </span>
                )}
              </div>
              <div style={{ height: 30, marginTop: 6, width: '100%', overflow: 'hidden' }}>
                <div className="clamp" style={{ WebkitLineClamp: 2, fontWeight: 800, fontSize: 12.5, lineHeight: '15px' }}>{it.title}</div>
              </div>
              <div style={{ fontSize: 11, color: 'var(--gris)', fontWeight: 600, marginTop: 4, height: 18, display: 'flex', alignItems: 'center', gap: 4, width: '100%' }}>
                {mode === 'friend' && fs ? (
                  <><Avatar p={fs} s={16} plain /><span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{fs.name}{fs.stars ? ` · ${fmtStars(fs.stars)}` : ''}</span></>
                ) : mode === 'year' ? (
                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{[it.year, it.avg_stars ? fmtStars(it.avg_stars) : null].filter(Boolean).join(' · ')}</span>
                ) : (
                  <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.avg_stars ? fmtStars(it.avg_stars) : (it.year || KINDS[it.kind]?.label)}</span>
                )}
              </div>
            </button>
          )
        })}
      </div>
    </div>
  )
}

// ---------- Ficha Universal del Título (<Sheet>) ----------
function CatalogDetailSheet({ ctx, item, onClose, estados }) {
  const [extra, setExtra] = useState(null)
  const [loadingExtra, setLoadingExtra] = useState(item.kind !== 'book' && !item.providers)
  const [reviews, setReviews] = useState(null)
  const [fullSyn, setFullSyn] = useState(false)

  useEffect(() => {
    let alive = true
    if (item.kind !== 'book' && (!item.providers || !item.overview)) {
      setLoadingExtra(true)
      const params = new URLSearchParams({ tipo: 'donde', kind: item.kind, title: item.title })
      if (item.tmdb_id) params.set('id', String(item.tmdb_id))
      if (item.year) params.set('year', String(item.year))
      fetch(`/api/search?${params}`).then((r) => (r.ok ? r.json() : null)).then((d) => {
        if (alive) { setExtra(d); setLoadingExtra(false) }
      }).catch(() => { if (alive) setLoadingExtra(false) })
    } else {
      setLoadingExtra(false)
    }
    sb.rpc('resenas_titulo', { p_kind: item.kind, p_title: item.title }).then(({ data }) => {
      if (alive) setReviews(Array.isArray(data) ? data : [])
    }).catch(() => { if (alive) setReviews([]) })
    return () => { alive = false }
  }, [item.kind, item.title, item.tmdb_id])

  const merged = {
    ...item,
    creator: item.creator || extra?.creator || '',
    year: item.year || extra?.year || null,
    cover_url: item.cover_url || extra?.cover_url || null,
    overview: item.overview || extra?.overview || '',
    runtime: item.runtime || extra?.runtime || null,
    seasons: item.seasons || extra?.seasons || null,
    in_theaters: item.in_theaters ?? extra?.in_theaters ?? false,
    providers: extra?.providers || item.providers || { flatrate: [], rent: [] },
    genres: (item.genres?.length ? item.genres : extra?.genres) || (item.genre ? item.genre.split(',').filter(Boolean) : []),
  }

  const ya = estados.terminado(merged)
  const guard = estados.tengo(merged)
  const estreno = estrenoPendiente(merged)

  const friendRevs = (reviews || []).filter((r) => !r.es_mio && r.es_amigo)
  const pubRevs = (reviews || []).filter((r) => !r.es_mio && !r.es_amigo)
  const ratedAll = (reviews || []).filter((r) => Number(r.stars) > 0)
  const avg = ratedAll.length ? (ratedAll.reduce((a, r) => a + Number(r.stars), 0) / ratedAll.length) : merged.avg_stars
  const metaParts = [KINDS[merged.kind]?.label, merged.year, merged.kind === 'book' && merged.pages ? `${merged.pages} págs.` : null, merged.kind === 'movie' && merged.runtime ? `${Math.floor(merged.runtime / 60)}h ${merged.runtime % 60}m` : null, merged.kind === 'show' && merged.seasons ? `${merged.seasons} temp.` : null].filter(Boolean)

  const flatrate = merged.providers?.flatrate || []
  const rent = merged.providers?.rent || []
  const openPerson = (r) => {
    onClose()
    ctx.go('friend', { person: { id: r.user_id, username: r.username, name: r.name, emoji: r.emoji, color: r.color, avatar_url: r.avatar_url, marco: r.marco, primera_edicion: r.primera_edicion, insignia_visible: r.insignia_visible, teca_public: r.teca_public } })
  }

  return (
    <Sheet onClose={onClose}>
      <div className="row" style={{ alignItems: 'flex-start', gap: 14 }}>
        <Cover it={merged} w={96} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <h2 className="h" style={{ fontSize: 22, lineHeight: 1.05 }}>{merged.title}</h2>
          {merged.creator && <div className="light" style={{ marginTop: 6, letterSpacing: '.1em' }}>{merged.creator}</div>}
          <div style={{ fontSize: 12.5, color: 'var(--gris)', marginTop: 4, fontWeight: 300 }}>{metaParts.join(' · ')}</div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 5, marginTop: 8 }}>
            {genreLabels(merged.genres.join(',')).map((g) => (
              <span key={g} style={{ background: 'var(--cell)', borderRadius: 99, padding: '3px 9px', fontSize: 11, fontWeight: 800 }}>{g}</span>
            ))}
            {estreno && <span style={{ background: 'var(--cel)', borderRadius: 99, padding: '3px 9px', fontSize: 11, fontWeight: 800 }}>Estreno AR · {fmtEstreno(estreno)}</span>}
          </div>
        </div>
      </div>

      {merged.overview && (
        <div style={{ marginTop: 12 }}>
          <p className={`body ${fullSyn ? '' : 'clamp'}`} style={{ margin: 0, fontSize: 13.5, WebkitLineClamp: fullSyn ? undefined : 3 }}>{merged.overview}</p>
          {merged.overview.length > 150 && (
            <button className="linkbtn" style={{ fontSize: 12, marginTop: 4 }} onClick={() => setFullSyn(!fullSyn)}>{fullSyn ? 'Ver menos' : 'Leer más'}</button>
          )}
        </div>
      )}

      {/* Acciones del usuario */}
      {ya ? (
        <div className="between" style={{ marginTop: 14, padding: '10px 14px', borderRadius: 16, background: 'var(--lim)', boxShadow: 'inset 0 0 0 1.5px var(--ink)' }}>
          <span style={{ fontWeight: 800, fontSize: 13.5 }}>✓ En tu {KINDS[merged.kind].teca}teca{ya.stars ? ` · ${fmtStars(ya.stars)}` : ''}</span>
          <button className="linkbtn" style={{ fontSize: 12.5 }} onClick={() => { onClose(); setTimeout(() => ctx.openSheet({ t: 'detail', it: ya }), 40) }}>Ver mi ficha</button>
        </div>
      ) : (
        <div className="row" style={{ gap: 8, marginTop: 14 }}>
          <button className={`btn ${guard ? '' : 'white'}`} style={{ flex: 1, padding: '11px 12px', fontSize: 14 }} onClick={() => estados.toggleParaDespues(merged)}>
            <Marcador on={guard} s={16} />{guard ? 'Guardada' : 'Para después'}
          </button>
          <button className="btn" style={{ flex: 1, padding: '11px 12px', fontSize: 14 }} onClick={() => estados.marcarTerminado(merged, onClose)}>
            <Icon n="dtick" s={18} w={2.1} />{merged.kind === 'book' ? 'Ya lo leí' : 'Ya la vi'}
          </button>
        </div>
      )}

      {/* Dónde verla (solo pelis y series, sin etiqueta JustWatch) */}
      {merged.kind !== 'book' && (
        <div style={{ marginTop: 16, padding: '12px 14px', borderRadius: 18, background: 'var(--cell)' }}>
          <div className="light" style={{ fontWeight: 800, color: 'var(--ink)', marginBottom: 8 }}>Dónde verla</div>
          {loadingExtra ? (
            <div style={{ fontSize: 13, color: 'var(--gris)', fontWeight: 300 }}>Buscando plataformas…</div>
          ) : (merged.in_theaters || flatrate.length > 0 || rent.length > 0) ? (
            <>
              <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
                {merged.in_theaters && (
                  <span className="chip lim">En cines</span>
                )}
                {flatrate.map((p) => (
                  <span key={p.name} className="chip">{p.name}</span>
                ))}
              </div>
              {rent.length > 0 && (
                <div style={{ fontSize: 11.5, color: 'var(--gris)', marginTop: 8, fontWeight: 300 }}>
                  {flatrate.length ? 'También en alquiler: ' : 'Para alquilar en '}
                  {rent.slice(0, 3).map((r) => r.name).join(' · ')}
                </div>
              )}
            </>
          ) : (
            <div style={{ fontSize: 13, color: 'var(--gris)', fontWeight: 300 }}>No figura en plataformas de Argentina por ahora.</div>
          )}
        </div>
      )}

      {/* Reseñas en teca: amigos primero, comunidad pública por afinidad */}
      <div className="between" style={{ marginTop: 18 }}>
        <h3 className="h" style={{ fontSize: 19 }}>Reseñas en <Teca /></h3>
        {avg > 0 && (
          <span style={{ background: 'var(--lim)', boxShadow: 'inset 0 0 0 1.2px var(--ink)', borderRadius: 99, padding: '3px 10px', fontSize: 12, fontWeight: 800 }}>
            {fmtStars(avg)}{reviews?.length ? ` · ${reviews.length}` : ''}
          </span>
        )}
      </div>

      {reviews === null ? (
        <p className="body muted" style={{ fontSize: 13.5, marginTop: 10 }}>Cargando reseñas…</p>
      ) : (friendRevs.length === 0 && pubRevs.length === 0) ? (
        <div style={{ marginTop: 10, padding: '14px', borderRadius: 16, background: 'var(--cell)', textAlign: 'center' }}>
          <div style={{ fontSize: 13.5, fontWeight: 300, color: 'var(--gris)' }}>Todavía nadie dejó reseña en <Teca />.</div>
          {!ya && <button className="chip lim" style={{ marginTop: 10 }} onClick={() => estados.marcarTerminado(merged, onClose)}>Sé el primero</button>}
        </div>
      ) : (
        <>
          {friendRevs.length > 0 && (
            <div style={{ marginTop: 10 }}>
              <div className="light" style={{ marginBottom: 6 }}>Tus amigos</div>
              {friendRevs.map((r) => (
                <div key={r.item_id} style={{ padding: '11px 13px', borderRadius: 16, background: 'var(--cell)', marginBottom: 8 }}>
                  <div className="between">
                    <button onClick={() => openPerson(r)} className="row" style={{ gap: 8, border: 0, background: 'none', padding: 0, textAlign: 'left', minWidth: 0 }}>
                      <Avatar p={r} s={28} plain />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ fontWeight: 800, fontSize: 13.5 }}>{r.name}</div>
                        <div className="light" style={{ fontSize: 9.5 }}>{timeAgo(r.created_at)}</div>
                      </div>
                    </button>
                    {Number(r.stars) > 0 && <Stars n={r.stars} s={13} />}
                  </div>
                  {r.review && <p className="body" style={{ margin: '7px 0 0', fontSize: 13.5 }}>{r.review}</p>}
                </div>
              ))}
            </div>
          )}

          {pubRevs.length > 0 && (
            <div style={{ marginTop: 12 }}>
              <div className="light" style={{ marginBottom: 6 }}>Comunidad · por afinidad</div>
              {pubRevs.map((r) => (
                <div key={r.item_id} style={{ padding: '11px 13px', borderRadius: 16, background: '#fff', boxShadow: 'inset 0 0 0 1.2px #E6E2DA', marginBottom: 8 }}>
                  <div className="between">
                    <button onClick={() => openPerson(r)} className="row" style={{ gap: 8, border: 0, background: 'none', padding: 0, textAlign: 'left', minWidth: 0 }}>
                      <Avatar p={r} s={28} plain />
                      <div style={{ minWidth: 0 }}>
                        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 800, fontSize: 13.5 }}>{r.name}</span>
                          {r.afinidad != null ? (
                            <span style={{ background: r.afinidad >= 80 ? 'var(--lim)' : 'var(--cel)', boxShadow: 'inset 0 0 0 1.2px var(--ink)', borderRadius: 99, padding: '1px 7px', fontSize: 10.5, fontWeight: 800 }}>{r.afinidad}% afinidad</span>
                          ) : r.en_comun > 0 ? (
                            <span style={{ background: 'var(--cell)', borderRadius: 99, padding: '1px 7px', fontSize: 10.5, fontWeight: 800 }}>{r.en_comun} en común</span>
                          ) : null}
                        </div>
                        <div className="light" style={{ fontSize: 9.5, marginTop: 1 }}>@{r.username} · {timeAgo(r.created_at)}</div>
                      </div>
                    </button>
                    {Number(r.stars) > 0 && <Stars n={r.stars} s={13} />}
                  </div>
                  {r.review && <p className="body" style={{ margin: '7px 0 0', fontSize: 13.5 }}>{r.review}</p>}
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </Sheet>
  )
}

// ---------- Pantalla principal del Buscador ----------
export function Search({ ctx }) {
  useImpression('buscador', ctx.uid)
  const estados = useMisEstados(ctx)

  const [mode, setMode] = useState('classic') // 'classic' | 'ai'
  const [q, setQ] = useState('')
  const [tipo, setTipo] = useState('all') // 'all' | 'book' | 'movie' | 'show' | 'people'
  const [genre, setGenre] = useState(null)
  const [minStars, setMinStars] = useState(null) // 4.8 | 4.5 | null
  const [onlyFriends, setOnlyFriends] = useState(false)
  const [sort, setSort] = useState('popular')

  // Datos catálogo teca + catálogo TMDB respaldo + búsqueda directa + personas
  const [tecaCat, setTecaCat] = useState([])
  const [tmdbFallback, setTmdbFallback] = useState([])
  const [loadingCat, setLoadingCat] = useState(true)
  const [textRes, setTextRes] = useState([])
  const [searchingText, setSearchingText] = useState(false)
  const [peopleRes, setPeopleRes] = useState([])
  const [loadingPeople, setLoadingPeople] = useState(false)

  // Hojas
  const [sheet, setSheet] = useState(null) // 'filters' | 'sort' | null
  const [detailItem, setDetailItem] = useState(null)

  // Modo IA (Preguntale a teca)
  const [aiText, setAiText] = useState('')
  const [aiActiveQ, setAiActiveQ] = useState('')
  const [aiExcludeTeca, setAiExcludeTeca] = useState(true)
  const [aiLoading, setAiLoading] = useState(false)
  const [aiStep, setAiStep] = useState(0)
  const [aiResults, setAiResults] = useState([])
  const [aiError, setAiError] = useState('')
  const [aiNewest, setAiNewest] = useState(false)
  const [aiNetflix, setAiNetflix] = useState(false)
  const aiShownRef = useRef({ titles: [], ids: [] })
  const [listening, setListening] = useState(false)
  const recogRef = useRef(null)
  const runAiRef = useRef(null)
  runAiRef.current = runAi

  useEffect(() => () => {
    try {
      if (recogRef.current) {
        recogRef.current.onstart = recogRef.current.onresult = recogRef.current.onerror = recogRef.current.onend = null
        recogRef.current.abort()
        recogRef.current = null
      }
    } catch {}
  }, [])

  // 1) Cargar catálogo comunitario de teca cuando cambian filtros/orden
  useEffect(() => {
    if (tipo === 'people') return
    let alive = true
    setLoadingCat(true)
    sb.rpc('buscar_catalogo_teca', {
      p_kind: tipo === 'all' ? null : tipo,
      p_genre: genre,
      p_min_stars: minStars,
      p_only_friends: onlyFriends,
      p_sort: sort,
      p_limit: 40,
    }).then(({ data }) => {
      if (alive) { setTecaCat(Array.isArray(data) ? data : []); setLoadingCat(false) }
    }).catch(() => { if (alive) { setTecaCat([]); setLoadingCat(false) } })
    return () => { alive = false }
  }, [tipo, genre, minStars, onlyFriends, sort])

  // 2) Respaldo catálogo TMDB cuando filtrás pelis/series/todo sin filtro exclusivo de estrellas/amigos
  useEffect(() => {
    if (tipo === 'book' || tipo === 'people' || onlyFriends || minStars) { setTmdbFallback([]); return }
    let alive = true
    const k = tipo === 'show' ? 'show' : 'movie'
    const params = new URLSearchParams({ tipo: 'descubrir', kind: k, sort })
    if (genre) params.set('genre', genre)
    fetch(`/api/search?${params}`).then((r) => (r.ok ? r.json() : [])).then((d) => {
      if (alive) setTmdbFallback(Array.isArray(d) ? d : [])
    }).catch(() => { if (alive) setTmdbFallback([]) })
    return () => { alive = false }
  }, [tipo, genre, sort, onlyFriends, minStars])

  // 3) Búsqueda directa por texto
  useEffect(() => {
    const term = q.trim()
    if (tipo === 'people' || term.length < 2) { setTextRes([]); setSearchingText(false); return }
    let alive = true
    setSearchingText(true)
    const t = setTimeout(async () => {
      try {
        const jobs = []
        if (tipo === 'all' || tipo === 'movie') jobs.push(searchTitles('movie', term).then((xs) => (xs || []).map((x) => ({ ...x, kind: 'movie' }))).catch(() => []))
        if (tipo === 'all' || tipo === 'show') jobs.push(searchTitles('show', term).then((xs) => (xs || []).map((x) => ({ ...x, kind: 'show' }))).catch(() => []))
        if (tipo === 'all' || tipo === 'book') jobs.push(searchTitles('book', term).then((xs) => (xs || []).map((x) => ({ ...x, kind: 'book' }))).catch(() => []))
        const chunks = await Promise.all(jobs)
        if (!alive) return
        const merged = []
        const maxLen = Math.max(...chunks.map((c) => c.length), 0)
        for (let i = 0; i < maxLen; i++) for (const c of chunks) if (c[i]) merged.push(c[i])
        setTextRes(merged.slice(0, 24))
      } catch {
        if (alive) setTextRes([])
      }
      if (alive) setSearchingText(false)
    }, 340)
    return () => { alive = false; clearTimeout(t) }
  }, [q, tipo])

  // 4) Búsqueda de personas con afinidad
  useEffect(() => {
    if (tipo !== 'people') return
    let alive = true
    setLoadingPeople(true)
    const t = setTimeout(() => {
      sb.rpc('buscar_personas_afinidad', { p_q: q.trim(), p_limit: 25 }).then(({ data }) => {
        if (alive) { setPeopleRes(Array.isArray(data) ? data : []); setLoadingPeople(false) }
      }).catch(() => { if (alive) { setPeopleRes([]); setLoadingPeople(false) } })
    }, q.trim() ? 280 : 0)
    return () => { alive = false; clearTimeout(t) }
  }, [q, tipo])

  // 5) Preguntale a teca (IA con Gemini)
  async function runAi(customPrompt, opts = {}) {
    const prompt = (customPrompt ?? aiText).trim()
    if (prompt.length < 3) return ctx.say('Contame qué tenés ganas de ver o leer')
    const isFreshPrompt = opts.fresh ?? (!opts.alt && opts.newest === undefined && opts.netflix === undefined && opts.excludeTeca === undefined)
    const nextNewest = isFreshPrompt ? false : (opts.newest ?? aiNewest)
    const nextNetflix = isFreshPrompt ? false : (opts.netflix ?? aiNetflix)
    const excl = opts.excludeTeca !== undefined ? opts.excludeTeca : aiExcludeTeca

    if (isFreshPrompt || opts.newest !== undefined || opts.netflix !== undefined) {
      aiShownRef.current = { titles: [], ids: [] }
    } else if (opts.alt) {
      const addTitles = aiResults.flatMap((x) => [x.title, x.original_title].filter(Boolean))
      const addIds = aiResults.map((x) => x.tmdb_id).filter(Boolean)
      aiShownRef.current = {
        titles: [...new Set([...aiShownRef.current.titles, ...addTitles])].slice(-60),
        ids: [...new Set([...aiShownRef.current.ids, ...addIds])].slice(-60),
      }
    }

    setMode('ai')
    setAiText(prompt)
    setAiActiveQ(prompt)
    setAiNewest(nextNewest)
    setAiNetflix(nextNetflix)
    setAiError('')
    setAiLoading(true)
    setAiStep(0)

    const s1 = setTimeout(() => setAiStep(1), 850)
    const s2 = setTimeout(() => setAiStep(2), 1700)
    try {
      const { data: sess } = await sb.auth.getSession()
      const token = sess?.session?.access_token
      const seen = ctx.items.slice(0, 180).map((i) => (i.year ? `${i.title} (${i.year})` : i.title))
      const favs = ctx.items.filter((i) => Number(i.stars) >= 4.5).slice(0, 18).map((i) => i.title)
      const savedTitles = [...ctx.saved.map((s) => s.title), ...ctx.pend.map((p) => p.title)].slice(0, 80)

      const r = await fetch('/api/search?tipo=ia', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify({
          prompt,
          seen,
          favs,
          saved: savedTitles,
          exclude: opts.alt ? aiShownRef.current.titles : [],
          excludeIds: opts.alt ? aiShownRef.current.ids : [],
          excludeTeca: excl,
          filters: { newest: nextNewest, netflix: nextNetflix },
          alt: !!opts.alt,
        }),
      })
      const j = await r.json().catch(() => ({}))
      if (!r.ok) throw new Error(j.error || 'No se pudo buscar ahora')
      setAiResults(Array.isArray(j.items) ? j.items : [])
      if (!j.items?.length) setAiError('No encontramos más opciones nuevas con estos filtros. Probá sacando algún filtro o cambiando el pedido.')
    } catch (e) {
      setAiError(e.message || 'Algo falló al buscar opciones.')
      setAiResults([])
    } finally {
      clearTimeout(s1); clearTimeout(s2)
      setAiLoading(false)
    }
  }

  // Dictado por voz nativo (Web Speech API es-AR · USD 0) con limpieza segura para iOS Safari
  function cleanupRecog(abort = false) {
    const old = recogRef.current
    recogRef.current = null
    if (!old) return
    old.onstart = old.onresult = old.onerror = old.onend = null
    try { if (abort) old.abort(); else old.stop() } catch {}
  }

  function toggleVoice() {
    if (listening) {
      try { recogRef.current?.stop() } catch { cleanupRecog(true) }
      setListening(false)
      return
    }
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition
    if (!SR) return ctx.say('Tu navegador no soporta dictado por voz. Escribilo acá.')
    cleanupRecog(true)
    try {
      const rec = new SR()
      rec.lang = 'es-AR'
      rec.interimResults = true
      rec.continuous = false
      rec.maxAlternatives = 1
      let finalTxt = ''
      let done = false
      setAiText('')
      setListening(true)
      rec.onstart = () => setListening(true)
      rec.onresult = (ev) => {
        let cur = ''
        for (let i = 0; i < ev.results.length; i++) cur += ev.results[i][0]?.transcript || ''
        finalTxt = cur.trim()
        if (finalTxt) setAiText(finalTxt)
      }
      rec.onerror = (ev) => {
        if (done) return
        done = true
        cleanupRecog(false)
        setListening(false)
        const code = ev?.error
        if (code === 'aborted') return
        if (code === 'not-allowed' || code === 'service-not-allowed') return ctx.say('Activá el permiso de micrófono para dictar')
        ctx.say('No te pudimos escuchar. Probá de nuevo.')
      }
      rec.onend = () => {
        if (done) return
        done = true
        cleanupRecog(false)
        setListening(false)
        if (finalTxt.length >= 3) {
          setTimeout(() => runAiRef.current?.(finalTxt), 80)
        } else {
          ctx.say('No se detectó voz. Tocá el micrófono y hablá de nuevo.')
        }
      }
      recogRef.current = rec
      rec.start()
    } catch {
      cleanupRecog(true)
      setListening(false)
      ctx.say('No se pudo activar el micrófono')
    }
  }

  async function pedirAmistad(p) {
    const { error } = await sb.from('friendships').insert({ requester: ctx.uid, addressee: p.id })
    if (error) return ctx.say(error.code === '23505' ? 'Ya hay una solicitud entre ustedes' : 'No se pudo mandar')
    avisarSolicitud(p.id)
    ctx.say(`Le mandaste solicitud a ${p.name}`)
    ctx.reload()
  }

  const activeFilters = (genre ? 1 : 0) + (minStars ? 1 : 0) + (onlyFriends ? 1 : 0)
  const hasRefinement = activeFilters > 0 || sort !== 'popular'
  const clearFilters = () => { setGenre(null); setMinStars(null); setOnlyFriends(false); setSort('popular') }
  const relOf = (id) => ctx.friendships.find((f) => f.requester === id || f.addressee === id)

  // Filas horizontales organizadas para el modo clásico (portada y filtros)
  const rows = useMemo(() => {
    const friendsList = [...tecaCat.filter((x) => x.friends_count > 0)]
      .sort((a, b) => new Date(b.last_added_at || 0) - new Date(a.last_added_at || 0))
    const popularList = [...tecaCat].sort((a, b) => b.teca_count - a.teca_count || (b.avg_stars || 0) - (a.avg_stars || 0))
    const newestList = [...tecaCat].sort((a, b) => (b.year || 0) - (a.year || 0) || (b.avg_stars || 0) - (a.avg_stars || 0))
    const byKind = (k) => tecaCat.filter((x) => x.kind === k)
    return { friendsList, popularList, newestList, movies: byKind('movie'), books: byKind('book'), shows: byKind('show') }
  }, [tecaCat])

  const tipoLabel = tipo === 'book' ? ' · Libros' : tipo === 'movie' ? ' · Pelis' : tipo === 'show' ? ' · Series' : ''
  const loadMsgs = ['Buscando en el catálogo…', 'Sacando lo que ya viste…', 'Chequeando dónde verlas…']

  // =========================================================================
  // RENDER MODO IA ("Preguntale a teca")
  // =========================================================================
  if (mode === 'ai') {
    return (
      <div>
        <div className="top" style={{ paddingBottom: 8 }}>
          <button className="chip" onClick={() => setMode('classic')} style={{ padding: '7px 12px', fontSize: 13 }}>← Buscar</button>
          <button className="iconbtn" aria-label="Novedades" onClick={() => ctx.go('news')}><Icon n="bell" s={19} />{ctx.hasNews && <span className="dot" />}</button>
        </div>
        <div className="pad">
          <h1 className="h" style={{ fontSize: 28, display: 'flex', alignItems: 'center', gap: 6 }}>
            <Icon n="spark" s={20} /> Preguntale a <Teca />
          </h1>

          {/* Caja IA con borde tinta + ícono micrófono limpio */}
          <div style={{ marginTop: 14, background: '#fff', borderRadius: 22, padding: '12px 12px 10px', boxShadow: 'inset 0 0 0 1.5px var(--ink), 0 3px 0 var(--ink)' }}>
            <textarea
              value={aiText}
              onChange={(e) => setAiText(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); runAi() } }}
              placeholder="¿Qué tenés ganas de ver o leer?"
              rows={3}
              style={{ width: '100%', border: 0, outline: 0, resize: 'none', background: 'transparent', fontSize: 15, fontWeight: 600, lineHeight: 1.38 }}
            />
            <div className="row" style={{ justifyContent: 'flex-end', gap: 8, paddingTop: 8, borderTop: '1px solid var(--line)', marginTop: 4 }}>
              <button
                type="button"
                aria-label={listening ? 'Detener dictado' : 'Hablar por micrófono'}
                onClick={toggleVoice}
                style={{ width: 38, height: 38, borderRadius: '50%', border: 0, background: listening ? 'var(--lim)' : 'var(--cell)', boxShadow: 'inset 0 0 0 1.5px var(--ink)', display: 'grid', placeItems: 'center' }}
              >
                <Icon n="mic" s={17} w={2.2} />
              </button>
              <button type="button" className="chip on" disabled={aiLoading} onClick={() => runAi()} style={{ padding: '9px 15px', fontSize: 13.5 }}>
                <Icon n="spark" s={14} /> Buscar
              </button>
            </div>
          </div>

          {listening && <div style={{ marginTop: 8, fontSize: 12.5, fontWeight: 800, textAlign: 'center' }}>Escuchando… hablá tranqui</div>}

          {aiLoading ? (
            <div style={{ marginTop: 16, padding: '26px 16px', borderRadius: 22, background: 'var(--cell)', boxShadow: 'inset 0 0 0 1.5px var(--ink)', textAlign: 'center' }}>
              <div style={{ fontWeight: 800, fontSize: 15 }}>{loadMsgs[aiStep]}</div>
              <div className="body muted" style={{ fontSize: 12.5, marginTop: 4 }}>Cruzando tu <Teca /> y plataformas de Argentina</div>
            </div>
          ) : !aiActiveQ ? (
            <div style={{ marginTop: 18 }}>
              <h2 className="h" style={{ fontSize: 17, marginBottom: 10 }}>Ideas para probar</h2>
              <div className="stack" style={{ gap: 8 }}>
                {AI_IDEAS.map((pr) => (
                  <button key={pr.label} onClick={() => runAi(pr.q)} className="between" style={{ width: '100%', padding: '11px 14px', borderRadius: 18, border: 0, background: '#fff', boxShadow: 'inset 0 0 0 1.3px #DFDCD6', textAlign: 'left' }}>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: 13.5 }}>✨ {pr.label}</div>
                      <div style={{ fontSize: 12, color: 'var(--gris)', fontWeight: 300, marginTop: 2 }}>“{pr.q}”</div>
                    </div>
                    <Icon n="arrowR" s={16} />
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div style={{ marginTop: 16 }}>
              {(!aiError || aiResults.length > 0) && (
                <div className="between" style={{ marginBottom: 10 }}>
                  <span style={{ fontWeight: 800, fontSize: 14 }}>{aiResults.length} opciones para vos</span>
                  <button
                    className={`chip ${aiExcludeTeca ? 'lim' : ''}`}
                    style={{ padding: '5px 10px', fontSize: 11.5 }}
                    onClick={() => { const next = !aiExcludeTeca; setAiExcludeTeca(next); runAi(aiActiveQ, { excludeTeca: next }) }}
                  >
                    {aiExcludeTeca ? '✓ Sin las de tu teca' : 'Incluyendo tu teca'}
                  </button>
                </div>
              )}

              {aiError && (
                <div style={{ padding: 14, borderRadius: 16, background: 'var(--cell)', fontSize: 13.5 }}>
                  <div>{aiError}</div>
                  <button className="chip lim" style={{ marginTop: 10, padding: '6px 12px', fontSize: 12 }} onClick={() => runAi(aiActiveQ, { newest: aiNewest, netflix: aiNetflix })}>Probar de nuevo</button>
                </div>
              )}

              <div className="stack" style={{ gap: 12 }}>
                {aiResults.map((it, idx) => {
                  const guard = estados.tengo(it)
                  const plats = it.providers?.flatrate || []
                  return (
                    <div key={`${it.title}-${idx}`} onClick={() => setDetailItem(it)} style={{ padding: 13, borderRadius: 22, background: '#fff', boxShadow: 'inset 0 0 0 1.5px var(--ink)', cursor: 'pointer' }}>
                      <div className="row" style={{ alignItems: 'flex-start', gap: 12 }}>
                        <Cover it={it} w={64} />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="between" style={{ alignItems: 'flex-start', gap: 6 }}>
                            <div style={{ minWidth: 0 }}>
                              <div style={{ fontWeight: 800, fontSize: 16, lineHeight: 1.1 }}>{it.title}</div>
                              <div style={{ fontSize: 12, color: 'var(--gris)', marginTop: 3, fontWeight: 300 }}>
                                {KINDS[it.kind]?.label}{it.year ? ` · ${it.year}` : ''}{it.creator ? ` · ${it.creator}` : ''}
                              </div>
                            </div>
                            <span onClick={(e) => e.stopPropagation()}>
                              <RoundBtn label={guard ? 'Sacar de guardados' : 'Guardar para después'} on={guard} onClick={() => estados.toggleParaDespues(it)} s={34}><Marcador on={guard} s={15} /></RoundBtn>
                            </span>
                          </div>
                          <div className="row" style={{ flexWrap: 'wrap', gap: 5, marginTop: 8 }}>
                            {it.in_theaters && <span style={{ background: 'var(--lim)', boxShadow: 'inset 0 0 0 1px var(--ink)', borderRadius: 99, padding: '2px 8px', fontSize: 10.5, fontWeight: 800 }}>En cines</span>}
                            {plats.slice(0, 3).map((p) => (
                              <span key={p.name} style={{ background: 'var(--cell)', borderRadius: 99, padding: '2px 8px', fontSize: 10.5, fontWeight: 800 }}>{p.name}</span>
                            ))}
                            {(it.is_saved || guard) && <span style={{ background: 'var(--lim)', boxShadow: 'inset 0 0 0 1px var(--ink)', borderRadius: 99, padding: '2px 8px', fontSize: 10.5, fontWeight: 800 }}>En tus guardados</span>}
                            {it.in_teca && <span style={{ background: 'var(--ink)', color: '#fff', borderRadius: 99, padding: '2px 8px', fontSize: 10.5, fontWeight: 800 }}>Ya está en tu teca</span>}
                          </div>
                        </div>
                      </div>
                      {it.reason && (
                        <div style={{ marginTop: 9, padding: '8px 11px', borderRadius: 13, background: 'var(--cell)', fontSize: 12.5, lineHeight: 1.38, fontWeight: 400 }}>{it.reason}</div>
                      )}
                    </div>
                  )
                })}
              </div>

              {(aiResults.length > 0 || aiNewest || aiNetflix) && (
                <div className="row" style={{ gap: 6, overflowX: 'auto', marginTop: 14, paddingBottom: 4, scrollbarWidth: 'none' }}>
                  <button className={`chip ${aiNewest ? 'lim' : ''}`} style={{ padding: '6px 11px', fontSize: 12 }} onClick={() => runAi(aiActiveQ, { newest: !aiNewest })}>
                    {aiNewest ? '✓ ' : ''}Más nuevas
                  </button>
                  {(!aiResults.length || aiResults.some((x) => x.kind !== 'book')) && (
                    <button className={`chip ${aiNetflix ? 'lim' : ''}`} style={{ padding: '6px 11px', fontSize: 12 }} onClick={() => runAi(aiActiveQ, { netflix: !aiNetflix })}>
                      {aiNetflix ? '✓ ' : ''}En Netflix
                    </button>
                  )}
                  <button className="chip" style={{ padding: '6px 11px', fontSize: 12 }} onClick={() => runAi(aiActiveQ, { alt: true })}>Dame otras</button>
                </div>
              )}
            </div>
          )}
        </div>
        {detailItem && <CatalogDetailSheet ctx={ctx} item={detailItem} onClose={() => setDetailItem(null)} estados={estados} />}
      </div>
    )
  }

  // =========================================================================
  // RENDER MODO CLÁSICO ("Buscar")
  // =========================================================================
  const hasQuery = q.trim().length > 0
  const isTextOrPeople = hasQuery || tipo === 'people'

  return (
    <div>
      <TopBar title="Buscar" ctx={ctx} coins={false} />

      {/* Barra principal con pastillita compacta ✨ IA */}
      <div className="pad" style={{ marginTop: 10 }}>
        <div className="row" style={{ gap: 8, background: 'var(--cell)', borderRadius: 15, padding: '7px 8px 7px 12px' }}>
          <Icon n="search" s={18} c="#6B6862" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Título, autor o @usuario..."
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            spellCheck={false}
            style={{ flex: 1, minWidth: 0, border: 0, outline: 0, background: 'transparent', fontSize: 15, fontWeight: 600 }}
          />
          {hasQuery ? (
            <button aria-label="Limpiar" onClick={() => setQ('')} style={{ width: 24, height: 24, borderRadius: '50%', border: 0, background: 'rgba(20,18,16,.12)', fontWeight: 800, fontSize: 13 }}>×</button>
          ) : (
            <button onClick={() => setMode('ai')} style={{ flex: 'none', display: 'inline-flex', alignItems: 'center', gap: 4, padding: '6px 11px', borderRadius: 99, border: 0, background: 'var(--lim)', boxShadow: 'inset 0 0 0 1.5px var(--ink)', fontWeight: 800, fontSize: 12 }}>
              <Icon n="spark" s={13} /> IA
            </button>
          )}
        </div>
      </div>

      {/* Chips de tipo */}
      <div className="row" style={{ gap: 6, padding: '10px 20px 0', overflowX: 'auto', scrollbarWidth: 'none' }}>
        {[['all', 'Todo'], ['book', 'Libros'], ['movie', 'Pelis'], ['show', 'Series'], ['people', 'Personas']].map(([k, l]) => (
          <button key={k} className={`chip ${tipo === k ? 'on' : ''}`} style={{ padding: '6px 12px', fontSize: 12.5 }} onClick={() => setTipo(k)}>{l}</button>
        ))}
      </div>

      {/* Fila limpia: solo Filtros y Ordenar */}
      {tipo !== 'people' && (
        <div className="row" style={{ gap: 8, padding: '8px 20px 0', overflowX: 'auto', scrollbarWidth: 'none' }}>
          <button className={`chip ${activeFilters > 0 ? 'lim' : ''}`} style={{ padding: '6px 12px', fontSize: 12.5 }} onClick={() => setSheet('filters')}>
            <Icon n="sliders" s={13} /> Filtros{activeFilters > 0 ? ` (${activeFilters})` : ''}
          </button>
          <button className={`chip ${sort !== 'popular' ? 'lim' : ''}`} style={{ padding: '6px 12px', fontSize: 12.5 }} onClick={() => setSheet('sort')}>
            <Icon n="sort" s={13} /> {SORT_SHORT[sort]}
          </button>
        </div>
      )}

      {/* Resumen de filtros activos */}
      {activeFilters > 0 && tipo !== 'people' && (
        <div className="row pad" style={{ gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
          {genre && <button className="chip lim" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={() => setGenre(null)}>{GENRES.find((g) => g[0] === genre)?.[2] || genre} ×</button>}
          {minStars && <button className="chip lim" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={() => setMinStars(null)}>★ {minStars === 4.8 ? '5' : `${String(minStars).replace('.', ',')}+`} ×</button>}
          {onlyFriends && <button className="chip lim" style={{ padding: '4px 9px', fontSize: 11.5 }} onClick={() => setOnlyFriends(false)}>Solo amigos ×</button>}
          <button className="linkbtn" style={{ fontSize: 11.5, color: 'var(--gris)' }} onClick={clearFilters}>Limpiar</button>
        </div>
      )}

      {/* CONTENIDO PRINCIPAL */}
      {!isTextOrPeople ? (
        // SIEMPRE filas horizontales scrolleables (en portada y con filtros)
        <>
          {!hasRefinement && (
            <div className="pad" style={{ marginTop: 14 }}>
              <button onClick={() => setMode('ai')} className="between" style={{ width: '100%', padding: '13px 15px', borderRadius: 20, border: 0, background: 'var(--cell)', boxShadow: 'inset 0 0 0 1.5px var(--ink)', textAlign: 'left' }}>
                <div>
                  <span className="tape" style={{ transform: 'rotate(-2deg)', marginBottom: 6 }}>NUEVO</span>
                  <div style={{ fontWeight: 800, fontSize: 16, lineHeight: 1.15 }}>Preguntale a <Teca /></div>
                  <div style={{ fontSize: 12, color: 'var(--gris)', fontWeight: 300, marginTop: 2 }}>¿No sabés qué ver o leer? Buscá con IA.</div>
                </div>
                <span style={{ flex: 'none', width: 36, height: 36, borderRadius: '50%', background: 'var(--lim)', boxShadow: 'inset 0 0 0 1.5px var(--ink)', display: 'grid', placeItems: 'center' }}>
                  <Icon n="arrowR" s={17} w={2.3} />
                </span>
              </button>
            </div>
          )}

          {loadingCat && !tecaCat.length && !tmdbFallback.length ? (
            <p className="pad body muted" style={{ marginTop: 22, fontSize: 14 }}>Cargando…</p>
          ) : !hasRefinement ? (
            <>
              <HorizontalRow title={`Entre tus amigos${tipoLabel}`} items={rows.friendsList.slice(0, 12)} mode="friend" onOpen={setDetailItem} estados={estados} />
              <HorizontalRow title={<>Popular en <Teca />{tipoLabel}</>} items={rows.popularList.slice(0, 12)} mode="rating" onOpen={setDetailItem} estados={estados} />
              <HorizontalRow title={`Estrenos y lanzamientos${tipoLabel}`} items={rows.newestList.slice(0, 12)} mode="year" onOpen={setDetailItem} estados={estados} />
              {tmdbFallback.length > 0 && <HorizontalRow title={tipo === 'show' ? 'Series en catálogo' : 'Pelis en catálogo'} items={tmdbFallback} mode="year" onOpen={setDetailItem} estados={estados} />}
            </>
          ) : (
            <>
              {tecaCat.length === 0 && tmdbFallback.length === 0 ? (
                <div className="pad" style={{ marginTop: 20 }}>
                  <div style={{ padding: 20, borderRadius: 20, background: 'var(--cell)', textAlign: 'center' }}>
                    <div style={{ fontWeight: 800, fontSize: 15 }}>Sin coincidencias con estos filtros</div>
                    <button className="chip lim" style={{ marginTop: 12 }} onClick={() => setMode('ai')}><Icon n="spark" s={13} /> Preguntale a teca</button>
                  </div>
                </div>
              ) : tipo === 'all' ? (
                <>
                  {!onlyFriends && <HorizontalRow title="Entre tus amigos" items={rows.friendsList} mode="friend" meta={`${rows.friendsList.length}`} onOpen={setDetailItem} estados={estados} />}
                  <HorizontalRow title="Pelis" items={rows.movies} mode={sort === 'newest_release' ? 'year' : 'rating'} meta={rows.movies.length ? `${rows.movies.length}` : ''} onOpen={setDetailItem} estados={estados} />
                  <HorizontalRow title="Libros" items={rows.books} mode={sort === 'newest_release' ? 'year' : 'rating'} meta={rows.books.length ? `${rows.books.length}` : ''} onOpen={setDetailItem} estados={estados} />
                  <HorizontalRow title="Series" items={rows.shows} mode={sort === 'newest_release' ? 'year' : 'rating'} meta={rows.shows.length ? `${rows.shows.length}` : ''} onOpen={setDetailItem} estados={estados} />
                  {tmdbFallback.length > 0 && <HorizontalRow title="Más en catálogo" items={tmdbFallback} mode="year" onOpen={setDetailItem} estados={estados} />}
                </>
              ) : (
                <>
                  {!onlyFriends && <HorizontalRow title={`Entre tus amigos${tipoLabel}`} items={rows.friendsList} mode="friend" onOpen={setDetailItem} estados={estados} />}
                  <HorizontalRow title={`${SORT_OPTS.find((x) => x[0] === sort)?.[1] || ''}${tipoLabel}`} items={tecaCat} mode={sort === 'newest_release' ? 'year' : 'rating'} onOpen={setDetailItem} estados={estados} />
                  {tmdbFallback.length > 0 && <HorizontalRow title="Más en catálogo" items={tmdbFallback} mode="year" onOpen={setDetailItem} estados={estados} />}
                </>
              )}
            </>
          )}
        </>
      ) : tipo === 'people' ? (
        // Lista de personas con afinidad
        <div style={{ marginTop: 12 }}>
          {loadingPeople && !peopleRes.length ? (
            <p className="pad body muted" style={{ fontSize: 14 }}>Buscando personas…</p>
          ) : peopleRes.length === 0 ? (
            <p className="pad body muted" style={{ fontSize: 14 }}>No encontramos a nadie con ese nombre.</p>
          ) : (
            peopleRes.map((p) => {
              const r = relOf(p.id)
              return (
                <div key={p.id} className="listrow">
                  <button onClick={() => ctx.go('friend', { person: p })} className="row" style={{ flex: 1, minWidth: 0, gap: 11, border: 0, background: 'none', padding: 0, textAlign: 'left' }}>
                    <Avatar p={p} s={40} />
                    <div style={{ minWidth: 0 }}>
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        <b style={{ fontSize: 15 }}>{p.name}</b>
                        {p.afinidad != null ? (
                          <span style={{ background: p.afinidad >= 80 ? 'var(--lim)' : 'var(--cel)', boxShadow: 'inset 0 0 0 1.2px var(--ink)', borderRadius: 99, padding: '1px 7px', fontSize: 10.5, fontWeight: 800 }}>{p.afinidad}% afinidad</span>
                        ) : p.en_comun > 0 ? (
                          <span style={{ background: 'var(--cell)', borderRadius: 99, padding: '1px 7px', fontSize: 10.5, fontWeight: 800 }}>{p.en_comun} en común</span>
                        ) : null}
                      </div>
                      <div className="light" style={{ marginTop: 2 }}>@{p.username}</div>
                    </div>
                  </button>
                  {r ? <span className="chip" style={{ padding: '5px 10px', fontSize: 12 }}>{r.status === 'accepted' ? 'amigos' : 'pendiente'}</span>
                    : <button className="chip lim" style={{ padding: '5px 12px', fontSize: 12 }} onClick={() => pedirAmistad(p)}>sumar</button>}
                </div>
              )
            })
          )}
        </div>
      ) : (
        // Búsqueda directa por texto (lista vertical)
        <div style={{ marginTop: 12 }}>
          {q.trim().split(/\s+/).filter(Boolean).length >= 3 && (
            <div className="pad" style={{ marginBottom: 10 }}>
              <button className="btn" style={{ padding: '11px 14px', fontSize: 13.5 }} onClick={() => runAi(q.trim())}>
                <Icon n="spark" s={15} /> Preguntale a teca: “{q.trim().slice(0, 30)}{q.trim().length > 30 ? '…' : ''}”
              </button>
            </div>
          )}

          {searchingText ? (
            <p className="pad body muted" style={{ fontSize: 14 }}>Buscando…</p>
          ) : textRes.length === 0 ? (
            <div className="pad" style={{ marginTop: 12 }}>
              <div style={{ padding: 20, borderRadius: 20, background: 'var(--cell)', textAlign: 'center' }}>
                <div style={{ fontWeight: 800, fontSize: 15 }}>Sin coincidencias exactas</div>
                <button className="chip lim" style={{ marginTop: 10 }} onClick={() => runAi(q.trim())}><Icon n="spark" s={13} /> Preguntale a teca</button>
              </div>
            </div>
          ) : (
            textRes.map((it, idx) => {
              const guard = estados.tengo(it)
              const ya = !!estados.terminado(it)
              return (
                <div key={`${it.kind}-${it.title}-${idx}`} className="listrow">
                  <button onClick={() => setDetailItem(it)} className="row" style={{ flex: 1, minWidth: 0, gap: 12, border: 0, background: 'none', padding: 0, textAlign: 'left' }}>
                    <Cover it={it} w={46} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontWeight: 800, fontSize: 15, lineHeight: 1.15, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{it.title}</div>
                      <div className="light" style={{ marginTop: 3 }}>{KINDS[it.kind]?.label}{it.year ? ` · ${it.year}` : ''}{it.creator ? ` · ${it.creator}` : ''}</div>
                    </div>
                  </button>
                  <RoundBtn label={guard ? 'Sacar de guardados' : 'Guardar para después'} on={guard} onClick={() => estados.toggleParaDespues(it)} s={36}><Marcador on={guard} s={16} /></RoundBtn>
                  <RoundBtn label={ya ? 'Ya está en tu teca' : 'Ya lo terminé'} on={ya} onClick={() => estados.marcarTerminado(it)} s={36}><Icon n="dtick" s={19} w={2} /></RoundBtn>
                </div>
              )
            })
          )}
        </div>
      )}

      {/* Sheet de Filtros */}
      {sheet === 'filters' && (
        <Sheet onClose={() => setSheet(null)}>
          <h2 className="h" style={{ fontSize: 24 }}>Filtrar</h2>
          <div className="light" style={{ marginTop: 16, marginBottom: 8 }}>Género</div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
            {GENRES.map(([k, emo, lbl]) => (
              <button key={k} className={`chip ${genre === k ? 'lim' : ''}`} style={{ padding: '6px 11px', fontSize: 12.5 }} onClick={() => setGenre(genre === k ? null : k)}>
                {emo} {lbl}
              </button>
            ))}
          </div>
          <div className="light" style={{ marginTop: 18, marginBottom: 8 }}>Estrellas en teca</div>
          <div className="row" style={{ flexWrap: 'wrap', gap: 6 }}>
            {[[4.8, '★ 5'], [4.5, '★ 4,5+'], [4, '★ 4+'], [3, '★ 3+']].map(([val, lbl]) => (
              <button key={val} className={`chip ${minStars === val ? 'lim' : ''}`} style={{ padding: '6px 12px', fontSize: 12.5 }} onClick={() => setMinStars(minStars === val ? null : val)}>{lbl}</button>
            ))}
          </div>
          <div className="between" onClick={() => setOnlyFriends(!onlyFriends)} style={{ marginTop: 16, padding: '12px 14px', borderRadius: 16, background: 'var(--cell)', cursor: 'pointer' }}>
            <div>
              <div style={{ fontWeight: 800, fontSize: 14 }}>Solo de mis amigos</div>
              <div style={{ fontSize: 12, color: 'var(--gris)', fontWeight: 300 }}>Solo títulos cargados por tus amigos</div>
            </div>
            <span className={`chip ${onlyFriends ? 'lim' : ''}`} style={{ padding: '4px 10px', fontSize: 12 }}>{onlyFriends ? 'Sí' : 'No'}</span>
          </div>
          <div className="row" style={{ gap: 10, marginTop: 18 }}>
            <button className="btn white" style={{ flex: 1, padding: 13, fontSize: 15 }} onClick={() => { clearFilters(); setSheet(null) }}>Limpiar</button>
            <button className="btn" style={{ flex: 1.4, padding: 13, fontSize: 15 }} onClick={() => setSheet(null)}>Aplicar</button>
          </div>
        </Sheet>
      )}

      {/* Sheet de Ordenar */}
      {sheet === 'sort' && (
        <Sheet onClose={() => setSheet(null)}>
          <h2 className="h" style={{ fontSize: 24 }}>Ordenar</h2>
          <div className="stack" style={{ marginTop: 14, gap: 8 }}>
            {SORT_OPTS.map(([k, title, sub]) => (
              <button key={k} onClick={() => { setSort(k); setSheet(null) }} className="between" style={{ width: '100%', padding: '12px 14px', borderRadius: 16, border: 0, background: sort === k ? 'var(--lim)' : '#fff', boxShadow: `inset 0 0 0 1.5px ${sort === k ? 'var(--ink)' : '#E3E0D8'}`, textAlign: 'left' }}>
                <div>
                  <div style={{ fontWeight: 800, fontSize: 14.5 }}>{title}</div>
                  <div style={{ fontSize: 12, color: 'var(--gris)', fontWeight: 300, marginTop: 2 }}>{sub}</div>
                </div>
                {sort === k && <b>✓</b>}
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {/* Ficha Universal */}
      {detailItem && <CatalogDetailSheet ctx={ctx} item={detailItem} onClose={() => setDetailItem(null)} estados={estados} />}
    </div>
  )
}
