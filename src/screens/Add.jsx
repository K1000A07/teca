import { useEffect, useRef, useState } from 'react'
import { sb } from '../supabase.js'
import { useImpression } from '../track.js'
import { Coin, Cover, Icon, Sheet, Stars, Teca } from '../ui.jsx'
import { buzz, confetti } from '../fx.js'
import { DesafioSumaste, fase } from './Desafio.jsx'
import { AdSlot } from '../ads.jsx'
import { insertItems } from '../cargas.js'
import { GENRES, KINDS, KIND_ORDER, PLATFORMS, coinsFor, genreList, searchTitles, estrenoPendiente, fmtEstreno } from '../lib.js'

async function shrinkKeep(file, max) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file) })
  const k = Math.min(1, max / Math.max(img.width, img.height))
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
  return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85))
}
const LANGS = { en: 'en inglés', pt: 'en portugués', fr: 'en francés', it: 'en italiano', de: 'en alemán' }
const Light = ({ children, style }) => <div className="light" style={{ marginTop: 14, marginBottom: 6, ...style }}>{children}</div>

function Choice({ on, title, sub, onClick }) {
  return (
    <button type="button" onClick={onClick} style={{ flex: 1, textAlign: 'left', border: 0, borderRadius: 14, padding: '10px 12px', background: on ? 'var(--lim)' : '#fff', boxShadow: 'inset 0 0 0 1.5px var(--ink)' }}>
      <span style={{ display: 'block', fontWeight: 800, fontSize: 15 }}>{title}</span>
      {sub && <span style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 3, fontWeight: 300, fontSize: 11.5, lineHeight: 1.3 }}>{sub}</span>}
    </button>
  )
}

const ESTADOS = { book: [['fin', 'Terminado', 'dtick'], ['prog', 'Leyendo', 'prog'], ['quiero', 'Para después', 'bookmark']], movie: [['fin', 'Terminada', 'dtick'], ['quiero', 'Para después', 'bookmark']], show: [['fin', 'Terminada', 'dtick'], ['prog', 'Viendo', 'prog'], ['quiero', 'Para después', 'bookmark']] }

// ¿Por dónde vas? Libros: página o porcentaje. Series: temporada y capítulo. (También lo usa la hoja de avance del perfil)
export function Avance({ kind, av, setAv, pages, seasons }) {
  const set = (k, v) => setAv((x) => ({ ...x, [k]: v }))
  const step = (lbl, k, max) => (
    <div className="row" style={{ flex: 1, justifyContent: 'space-between', background: 'var(--cell)', borderRadius: 14, padding: 6 }}>
      <button type="button" aria-label={`Menos ${lbl}`} onClick={() => set(k, Math.max(1, (av[k] || 1) - 1))} style={{ width: 36, height: 36, border: 0, borderRadius: 10, background: '#fff', fontWeight: 800, fontSize: 18 }}>−</button>
      <div style={{ textAlign: 'center' }}><div className="light" style={{ fontSize: 9 }}>{lbl}</div><div style={{ fontWeight: 800, fontSize: 20, letterSpacing: '-0.03em' }}>{av[k] || 1}</div></div>
      <button type="button" aria-label={`Más ${lbl}`} onClick={() => set(k, Math.min(max || 999, (av[k] || 1) + 1))} style={{ width: 36, height: 36, border: 0, borderRadius: 10, background: '#fff', fontWeight: 800, fontSize: 18 }}>+</button>
    </div>
  )
  if (kind === 'show') return <div className="row" style={{ gap: 8 }}>{step('Temporada', 'temp', seasons)}{step('Capítulo', 'cap')}</div>
  const pct = av.modo === 'pct'
  return (<>
    <label className="row" style={{ gap: 8, background: 'var(--cell)', borderRadius: 14, padding: '6px 6px 6px 14px', fontWeight: 300, fontSize: 15 }}>
      {pct ? 'Porcentaje' : 'Página'}
      <input className="input" inputMode="numeric" value={av.pag ?? ''} onChange={(e) => { const v = e.target.value.replace(/\D/g, ''); set('pag', v === '' ? '' : Math.min(pct ? 100 : 99999, Number(v))) }} placeholder={pct ? '40' : '120'} style={{ width: 84, background: '#fff', textAlign: 'center', fontSize: 18, padding: 9 }} />
      <span style={{ color: 'var(--gris)' }}>{pct ? '%' : pages ? `de ${pages}` : ''}</span>
    </label>
    <div className="row" style={{ gap: 6, marginTop: 8 }}>
      <button type="button" className={`chip ${!pct ? 'lim' : ''}`} onClick={() => set('modo', 'pag')}>página</button>
      <button type="button" className={`chip ${pct ? 'lim' : ''}`} onClick={() => set('modo', 'pct')}>porcentaje</button>
    </div>
  </>)
}

export function AddSheet({ ctx, onClose, edit, prefill, fromPend, origen }) {
  const [estado, setEstado] = useState('fin')
  const [av, setAv] = useState({ pag: '', modo: 'pag', temp: 1, cap: 1 })
  const showEstado = !edit && !prefill && !fromPend
  const [desafioUp, setDesafioUp] = useState(null)
  const [kind, setKind] = useState(edit?.kind || prefill?.kind || ctx.teca)
  const [f, setF] = useState(edit ? { ...edit, genres: genreList(edit.genre), in_theaters: edit.seen_where === 'cine' } : prefill ? { stars: 0, review: '', seen_where: 'casa', platform: null, format: 'papel', title: prefill.title, creator: prefill.creator || '', year: prefill.year || null, cover_url: prefill.cover_url || null, pages: prefill.pages || null, seasons: prefill.seasons || null, genres: genreList(prefill.genre) } : { genres: [], title: '', creator: '', year: null, cover_url: null, pages: null, seasons: null, stars: 0, genre: null, review: '', seen_where: 'casa', platform: null, format: 'papel' })
  const [q, setQ] = useState(edit?.title || prefill?.title || '')
  const [sugs, setSugs] = useState([])
  const [picked, setPicked] = useState(!!edit || !!prefill)
  const [viaBuscador, setViaBuscador] = useState(false)
  const coverRef = useRef()
  const [uploading, setUploading] = useState(false)
  async function uploadCover(e) {
    const file = e.target.files?.[0]; if (!file) return
    setUploading(true)
    try {
      const blob = await shrinkKeep(file, 700)
      const path = `${ctx.uid}/cover-${Date.now()}.jpg`
      const { error } = await sb.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg' })
      if (error) throw error
      set('cover_url', sb.storage.from('avatars').getPublicUrl(path).data.publicUrl); setPicked(true)
    } catch { ctx.say('No se pudo subir la foto') }
    setUploading(false)
  }
  const [busy, setBusy] = useState(false)
  const [searching, setSearching] = useState(false)
  const [done, setDone] = useState(null)
  useImpression('sumaste', ctx.uid, !!done)
  useImpression('buscador', ctx.uid, !done && !edit)
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))

  useEffect(() => {
    if (picked || (q.trim().length < 3 && (f.creator || '').trim().length < 3)) { setSugs([]); return }
    setSearching(true)
    const t = setTimeout(() => searchTitles(kind, q, f.creator).then((r) => setSugs(r.slice(0, 40))).catch(() => setSugs([])).finally(() => setSearching(false)), 450)
    return () => clearTimeout(t)
  }, [q, f.creator, kind, picked])

  function pick(s) { setF((x) => ({ ...x, ...s, genres: s.genres?.length ? s.genres : x.genres })); setQ(s.title); setPicked(true); setViaBuscador(true); setSugs([]) }
  const toggleGenre = (k) => setF((x) => ({ ...x, genres: x.genres.includes(k) ? x.genres.filter((g) => g !== k) : [...x.genres, k] }))
  const item = { ...f, kind, title: q.trim() }
  const { total, parts } = coinsFor(item)

  async function guardarPendiente() {
    setBusy(true)
    const row = { user_id: ctx.uid, estado: estado === 'prog' ? 'leyendo' : 'quiero', kind, title: item.title, creator: f.creator || null, year: f.year ? Number(f.year) : null, cover_url: f.cover_url || null,
      pages: kind === 'book' && f.pages ? Number(f.pages) : null, seasons: kind === 'show' && f.seasons ? Number(f.seasons) : null, genre: f.genres.length ? f.genres.join(',') : null }
    if (estado === 'prog') Object.assign(row, { empezado_at: new Date().toISOString(), avance_modo: av.modo, avance_pag: av.pag === '' ? null : av.pag, avance_temp: kind === 'show' ? av.temp : null, avance_cap: kind === 'show' ? av.cap : null })
    const { data, error } = await sb.from('pendientes').insert(row).select().single()
    setBusy(false)
    if (error) return ctx.say('No se pudo guardar: ' + error.message)
    ctx.setPend((xs) => [data, ...xs])
    ctx.say(estado === 'prog' ? (kind === 'show' ? 'Sumada a Viendo' : 'Sumado a Leyendo') : 'Guardado para después')
    onClose()
  }

  async function save() {
    if (!item.title) return
    if (estado !== 'fin') return guardarPendiente()
    setBusy(true)
    const row = { user_id: ctx.uid, kind, title: item.title, creator: f.creator || null, year: f.year ? Number(f.year) : null, cover_url: f.cover_url || null,
      pages: kind === 'book' && f.pages ? Number(f.pages) : null, seasons: kind === 'show' && f.seasons ? Number(f.seasons) : null,
      stars: f.stars || null, genre: f.genres.length ? f.genres.join(',') : null, review: f.review?.trim() || null, seen_where: kind === 'book' ? null : kind === 'show' ? 'casa' : f.seen_where,
      platform: kind !== 'book' && (kind === 'show' || f.seen_where === 'casa') ? f.platform || null : null,
      format: kind === 'book' ? f.format : null, tilt: edit ? edit.tilt : (Math.random() < 0.12 ? (Math.random() < .5 ? -7 : 7) : 0) }
    // Cómo se cargó (panel › Actividad): desde guardados, desde lo de un amigo, eligiendo del buscador o escrito a mano
    const og = origen || (fromPend ? 'guardados' : viaBuscador ? 'buscador' : 'escrito')
    const res = edit ? await sb.from('items').update(row).eq('id', edit.id).select().single() : await insertItems({ ...row, origen: og }, true)
    setBusy(false)
    if (res.error) return ctx.say('No se pudo guardar: ' + res.error.message)
    const first = !edit && ctx.items.length === 0
    ctx.setItems((xs) => edit ? xs.map((x) => (x.id === edit.id ? res.data : x)) : [...xs, res.data])
    // Si venía de tus guardados (Para después o Leyendo), sale de ahí: ya está en tu teca
    if (fromPend?.table === 'pendientes') { await sb.from('pendientes').delete().eq('id', fromPend.id); ctx.setPend((xs) => xs.filter((x) => x.id !== fromPend.id)) }
    if (fromPend?.table === 'saved') { await sb.from('saved').delete().eq('user_id', ctx.uid).eq('item_id', fromPend.id); ctx.setSaved((xs) => xs.filter((x) => x.id !== fromPend.id)) }
    if (first) { const before = ctx.profile.bonus_coins || 0; const { data: p } = await sb.from('profiles').select('*').eq('id', ctx.uid).single(); if (p) { ctx.setProfile(p); if ((p.bonus_coins || 0) > before) setTimeout(() => ctx.say(`¡+${p.bonus_coins - before} tecoins de bienvenida por sumarte con un link!`), 1200) } }
    ctx.setTeca(kind)
    if (edit) { ctx.say('Listo, guardado'); onClose(); return }
    // Desafío: si lo que cargaste suma, se muestra cuánto subió (la base da los tecoins)
    const d0 = ctx.desafio
    if (d0?.mio && fase(d0) === 'corre') {
      const d1 = await ctx.loadDesafio()
      if (d1?.mio && d1.mio.coins > d0.mio.coins) setDesafioUp({ from: d0.mio.pct, to: d1.mio.pct, coins: d1.mio.coins - d0.mio.coins, d: d1, item: res.data })
    }
    setDone(res.data)
  }

  // Siempre hay festejo. Si no sumó tecoins (tope del día, repetido o cualquier otro motivo) no se dice "Sumaste 0":
  // va "¡Sumaste una serie a tu videoteca!" con festejo más chico y abajo, en chiquito, por qué no sumó
  const sinCoins = !!done && (done.coins || 0) === 0
  const tope = sinCoins && done.sin_tecoins === 'tope'
  const [hoy, setHoy] = useState(null)
  useEffect(() => { if (tope) sb.rpc('tecoins_hoy').then(({ data }) => { if (data) setHoy(data) }) }, [tope])
  useEffect(() => { if (done) { const chico = sinCoins && !desafioUp?.coins; buzz(chico ? 20 : [20, 40, 20]); const t = setTimeout(() => confetti(undefined, undefined, chico ? 22 : 46), 350); return () => clearTimeout(t) } }, [done])

  if (done) { const extra = desafioUp?.coins || 0; return (
    <Sheet onClose={onClose}>
      <div style={{ textAlign: 'center', padding: '10px 0 4px' }}>
        {sinCoins ? <TituloSumado done={done} extra={extra} /> : <>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontWeight: 800, fontSize: 46, letterSpacing: '-0.05em' }}>+{done.coins + extra} <Coin s={42} /></div>
        <h2 className="h" style={{ fontSize: 28, marginTop: 14 }}>¡Sumaste {done.coins + extra} tecoins!</h2>
        <p className="body" style={{ marginTop: 8 }}>{done.title} ya está en tu {KINDS[done.kind].teca}<span className="serif">teca</span>.{extra > 0 && <><br />{done.coins} por cargarl{done.kind === 'movie' ? 'a' : 'o'} y {extra} por el desafío.</>}</p>
        </>}
        {estrenoPendiente(done) && (
          <div style={{ marginTop: 16, background: 'var(--cell)', borderRadius: 18, padding: '14px 16px', textAlign: 'left' }}>
            <div style={{ fontWeight: 800, fontSize: 15 }}>Todavía no llegó a los cines</div>
            <div style={{ fontWeight: 300, fontSize: 14, marginTop: 3 }}>Se estrena en Argentina el {fmtEstreno(estrenoPendiente(done))}. La podés tener en tu <Teca />, pero suma al ranking ese día.</div>
          </div>
        )}
        {desafioUp && <DesafioSumaste up={desafioUp} />}
        {tope && <TopeNota done={done} hoy={hoy} />}
        {sinCoins && !tope && done.sin_tecoins === 'repetido' && <div style={{ marginTop: 18, color: 'var(--gris)', fontWeight: 300, fontSize: 12.5, lineHeight: 1.4 }}>Est{done.kind === 'book' ? 'e' : 'a'} {KINDS[done.kind].label} ya te había dado tecoins antes, así que esta vez no vuelve a sumar.</div>}
        <AdSlot place="sumaste" style={{ marginTop: 18 }} />
        <div style={{ marginTop: 22 }}><button className="btn" onClick={onClose}>Ver mi {KINDS[done.kind].teca}teca</button></div>
      </div>
    </Sheet>
  ) }

  return (
    <Sheet onClose={onClose} headerOnly>
      <div className="seg">{KIND_ORDER.map((k) => <button key={k} className={k === kind ? 'on' : ''} onClick={() => { setKind(k); setPicked(false); setSugs([]); if (k === 'movie' && estado === 'prog') setEstado('fin') }}><Icon n={KINDS[k].icon} s={16} w={2} />{KINDS[k].label}</button>)}</div>

      <div className="row" style={{ alignItems: 'flex-start', gap: 14, marginTop: 16 }}>
        <div style={{ flex: 'none', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
        {f.cover_url || picked ? <Cover it={item} w={76} /> : (
          <div style={{ width: 76, height: 112, flex: 'none', border: '1.5px dashed var(--ink)', borderRadius: 3, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, textAlign: 'center' }}>
            <Icon n="photo" s={20} w={1.6} /><span style={{ fontWeight: 300, fontSize: 9.5, lineHeight: 1.25 }}>{kind === 'book' ? 'la tapa' : 'el afiche'}<br />aparece sol{kind === 'book' ? 'a' : 'o'}</span>
          </div>
        )}
        <button type="button" className="linkbtn" style={{ fontSize: 11, fontWeight: 300 }} onClick={() => coverRef.current.click()} disabled={uploading}>{uploading ? 'subiendo…' : 'subir foto'}</button>
        <input ref={coverRef} type="file" accept="image/*" hidden onChange={uploadCover} />
        </div>
        <div style={{ position: 'relative', flex: 1, minWidth: 0 }}>
          <div className="light" style={{ marginBottom: 6 }}>Título</div>
          <input className="input" style={{ fontSize: 18 }} value={q} autoFocus={!edit} onChange={(e) => { setQ(e.target.value); setPicked(false) }} placeholder={kind === 'book' ? 'Rayuela' : kind === 'movie' ? 'Aftersun' : 'The Bear'} />
          <input className="input" style={{ marginTop: 8, fontSize: 13, padding: '9px 12px' }} value={f.creator || ''} onChange={(e) => { set('creator', e.target.value); if (!f.cover_url) setPicked(false) }} placeholder={kind === 'book' ? 'Autor/a · ayuda a encontrarlo' : `${KINDS[kind].creator}`} />
          {searching && !sugs.length && <div className="light" style={{ marginTop: 6, letterSpacing: '.1em' }}>Buscando…</div>}
          {picked && f.cover_url && <div className="row" style={{ marginTop: 6, fontSize: 12.5, gap: 8 }}><b>✓ Encontramos {kind === 'book' ? 'la tapa' : 'el afiche'}</b><button className="linkbtn" style={{ fontWeight: 300, fontSize: 12.5 }} onClick={() => set('cover_url', null)}>sacar</button></div>}
          {sugs.length > 0 && (
            <div style={{ position: 'absolute', left: -90, right: 0, top: 102, background: '#fff', borderRadius: 16, padding: 6, boxShadow: '0 0 0 1.5px var(--ink), 0 16px 30px -12px rgba(0,0,0,.4)', zIndex: 5, maxHeight: 360, overflowY: 'auto', overscrollBehavior: 'contain' }}>
              {sugs.length > 4 && <div className="light" style={{ padding: '4px 10px 6px', letterSpacing: '.12em' }}>{sugs.length} resultados · deslizá para ver más</div>}
              {sugs.map((s, i) => (
                <button key={i} onClick={() => pick(s)} className="row" style={{ width: '100%', border: 0, background: 'none', padding: '8px 10px', borderRadius: 12, textAlign: 'left' }}>
                  <Cover it={{ ...s, kind }} w={30} />
                  <div style={{ minWidth: 0, flex: 1 }}><div style={{ fontWeight: 800, fontSize: 15, letterSpacing: '-0.02em' }}>{s.title}{s.lang && s.lang !== 'es' && <span style={{ marginLeft: 6, fontWeight: 300, fontSize: 10.5, padding: '1px 6px', borderRadius: 99, boxShadow: 'inset 0 0 0 1px var(--gris)', verticalAlign: 2 }}>{LANGS[s.lang] || s.lang}</span>}</div><div className="light" style={{ fontSize: 9, letterSpacing: '.12em', marginTop: 2 }}>{[KINDS[kind].label, s.year, s.creator].filter(Boolean).join(' · ')}</div></div>
                </button>
              ))}
              <div style={{ position: 'sticky', bottom: -6, background: '#fff', padding: '9px 10px 6px', borderTop: '1px solid var(--line)', marginTop: 4, fontWeight: 300, fontSize: 13 }}>¿No está? <button className="linkbtn" style={{ fontSize: 13 }} onClick={() => { setPicked(true); setSugs([]) }}>Cargal{kind === 'book' ? 'o' : 'a'} igual</button></div>
            </div>
          )}
        </div>
      </div>
      {!edit && !picked && !sugs.length && <AdSlot place="buscador" style={{ marginTop: 16 }} />}

      {showEstado && (<>
        <Light>¿Cómo va?</Light>
        <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>{ESTADOS[kind].map(([k, l, ic]) => <button key={k} type="button" aria-pressed={estado === k} className={`chip ${estado === k ? 'lim' : ''}`} style={{ padding: '6px 11px', fontSize: 12.5 }} onClick={() => setEstado(k)}><Icon n={ic} s={15} w={2} />{l}</button>)}</div>
      </>)}
      {estado === 'prog' && (<>
        <Light>¿Por dónde vas?</Light>
        <Avance kind={kind} av={av} setAv={setAv} pages={f.pages} seasons={f.seasons} />
      </>)}
      {estado !== 'fin' && (
        <div style={{ marginTop: 18 }}>
          <button className="btn" disabled={!item.title || busy} onClick={save}>{busy ? 'Guardando…' : estado === 'prog' ? (kind === 'show' ? 'Sumar a Viendo' : 'Sumar a Leyendo') : 'Guardar para después'}</button>
        </div>
      )}
      {estado === 'fin' && (<>

      {kind === 'book' && (<>
        <Light>¿Cómo lo leíste?</Light>
        <div className="row" style={{ gap: 8 }}>
          <Choice on={f.format === 'papel'} title="En papel" sub={<>+5 <Coin s={12} /></>} onClick={() => set('format', 'papel')} />
          <Choice on={f.format === 'ebook'} title="Ebook" sub="Kindle, celu o compu" onClick={() => set('format', 'ebook')} />
        </div>
        <label className="row" style={{ marginTop: 10, gap: 10 }}><span className="light" style={{ flex: 1 }}>Páginas</span><input className="input" style={{ width: 110 }} inputMode="numeric" value={f.pages || ''} onChange={(e) => set('pages', e.target.value.replace(/\D/g, ''))} placeholder="250" /></label>
      </>)}
      {kind === 'show' && (
        <label className="row" style={{ marginTop: 14, gap: 10 }}><span className="light" style={{ flex: 1 }}>Temporadas</span><input className="input" style={{ width: 110 }} inputMode="numeric" value={f.seasons || ''} onChange={(e) => set('seasons', e.target.value.replace(/\D/g, ''))} placeholder="3" /></label>
      )}

      <Light>¿Cuántas estrellas? · tocá la mitad para media</Light>
      <Stars n={f.stars} s={30} onChange={(v) => set('stars', v)} />

      <Light>¿De qué va? · podés elegir varias</Light>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{GENRES.map(([k, e, l]) => <button key={k} type="button" aria-pressed={f.genres.includes(k)} className={`chip ${f.genres.includes(k) ? 'lim' : ''}`} onClick={() => toggleGenre(k)}>{e} {l}</button>)}</div>

      {kind === 'movie' && (<>
        <Light>¿Dónde la viste?</Light>
        <div className="row" style={{ gap: 8 }}>
          <Choice on={f.seen_where === 'casa'} title="En casa" sub="Tele, compu o celu" onClick={() => set('seen_where', 'casa')} />
          <Choice on={f.seen_where === 'cine'} title="En el cine" sub={<>+15 <Coin s={12} /> si está en cartelera</>} onClick={() => set('seen_where', 'cine')} />
        </div>
        {f.seen_where === 'cine' && <div style={{ marginTop: 8, fontWeight: 300, fontSize: 12.5, lineHeight: 1.4 }}>{f.in_theaters ? <b style={{ fontWeight: 800 }}>✓ Está en cartelera: suma +15</b> : picked && f.cover_url ? 'No figura en cartelera ahora, así que no suma los +15.' : 'Elegila de la lista para chequear si está en cartelera.'}</div>}
      </>)}
      {kind !== 'book' && (kind === 'show' || f.seen_where === 'casa') && (<>
        <Light>¿En qué plataforma?</Light>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>{PLATFORMS.map((p) => <button key={p} type="button" className={`chip ${f.platform === p ? 'lim' : ''}`} onClick={() => set('platform', f.platform === p ? null : p)}>{p}</button>)}</div>
      </>)}

      <Light>Tu reseña · la ven tus amigos</Light>
      <textarea className="input" value={f.review || ''} onChange={(e) => set('review', e.target.value)} placeholder="Contales qué te pareció…" />

      <div style={{ marginTop: 16 }}>
        <button className="btn" disabled={!item.title || busy} onClick={save}>
          {busy ? 'Guardando…' : edit ? 'Guardar cambios' : <>Guardar en mi {KINDS[kind].teca}teca <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, background: 'var(--ink)', color: 'var(--lim)', borderRadius: 99, padding: '3px 9px', fontSize: 13 }}>+{total} <Coin s={15} ring="#E6F04A" /></span></>}
        </button>
      </div>
      {!edit && item.title && <div style={{ marginTop: 8, textAlign: 'center', fontWeight: 300, fontSize: 12, color: 'var(--gris)' }}>{parts.map(([n, l]) => `${n} por ${l}`).join(' + ')}</div>}
      </>)}
    </Sheet>
  )
}

// Pasado el tope diario de tecoins (2 pelis, 1 libro y 1 serie por día; supabase/55_tope_tecoins.sql):
// primero el festejo de que sumaste el título y, abajo y en chiquito, el aviso del tope con la fila de hoy
const TOPE = { movie: 2, book: 1, show: 1 }
const TOPE_TXT = {
  movie: 'Ya llegaste al tope de pelis que suman tecoins por día (2). Mañana vuelven a sumar.',
  book: 'Ya llegaste al tope de libros que suman tecoins por día (1). Mañana vuelven a sumar.',
  show: 'Ya llegaste al tope de series que suman tecoins por día (1). Mañana vuelven a sumar.',
}
function TituloSumado({ done, extra }) {
  const k = KINDS[done.kind]
  return (
    <>
      {extra > 0
        ? <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontWeight: 800, fontSize: 46, letterSpacing: '-0.05em' }}>+{extra} <Coin s={42} /></div>
        : <div style={{ width: 72, height: 72, margin: '0 auto', borderRadius: '50%', background: 'var(--lim)', boxShadow: 'inset 0 0 0 1.5px var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon n={k.icon} s={32} w={2} /></div>}
      <h2 className="h" style={{ fontSize: 28, marginTop: 14 }}>¡Sumaste {done.kind === 'movie' ? 'una peli' : done.kind === 'book' ? 'un libro' : 'una serie'} a tu {k.teca}<span className="serif" style={{ fontWeight: 400 }}>teca</span>!</h2>
      <p className="body" style={{ marginTop: 8 }}>{done.title} ya está en tu estante y cuenta para el ranking.{extra > 0 && <><br />El desafío te dio {extra} tecoins.</>}</p>
    </>
  )
}
function TopeNota({ done, hoy }) {
  return (
    <div style={{ marginTop: 18, color: 'var(--gris)' }}>
      <div style={{ fontWeight: 300, fontSize: 12.5, lineHeight: 1.4 }}>{TOPE_TXT[done.kind]}</div>
      <div style={{ display: 'flex', justifyContent: 'center', flexWrap: 'wrap', gap: 5, marginTop: 8, fontWeight: 800, fontSize: 10.5, color: 'var(--ink)' }}>
        {KIND_ORDER.map((k) => {
          const n = Math.min(hoy?.[k] ?? (k === done.kind ? TOPE[k] : 0), TOPE[k])
          return <span key={k} style={{ padding: '4px 8px', borderRadius: 99, background: n >= TOPE[k] ? 'var(--lim)' : 'var(--cell)' }}>{KINDS[k].plural[0].toUpperCase() + KINDS[k].plural.slice(1)} {n}/{TOPE[k]}</span>
        })}
      </div>
    </div>
  )
}
