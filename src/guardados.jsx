import { useEffect, useState } from 'react'
import { sb } from './supabase.js'
import { Cover, Icon, Sheet } from './ui.jsx'
import { KINDS, timeAgo } from './lib.js'
import { Avance } from './screens/Add.jsx'
import { toggleSave } from './save.js'

const norm = (t) => (t || '').toLowerCase().trim()
const progName = (kind) => (kind === 'show' ? 'Viendo' : 'Leyendo')

// Cuánto lleva: porcentaje (o null si no se puede saber) y el texto de por dónde va
export function avanceInfo(p) {
  if (p.kind === 'show') return { pct: null, donde: `T${p.avance_temp || 1} · E${p.avance_cap || 1}` }
  if (p.avance_pag == null) return { pct: null, donde: 'Sin avance cargado' }
  if (p.avance_modo === 'pct') return { pct: p.avance_pag, donde: `${p.avance_pag}%` }
  return { pct: p.pages ? Math.min(100, Math.round((p.avance_pag / p.pages) * 100)) : null, donde: p.pages ? `pág. ${p.avance_pag} de ${p.pages}` : `pág. ${p.avance_pag}` }
}

// Los datos de un guardado para abrir el formulario de Terminado ya completo
const prefillOf = (p) => ({ kind: p.kind, title: p.title, creator: p.creator, year: p.year, cover_url: p.cover_url, pages: p.pages, seasons: p.seasons, genre: p.genre })

export const RoundBtn = ({ label, on, onClick, children, s = 40 }) => (
  <button type="button" aria-label={label} aria-pressed={on} onClick={onClick}
    style={{ flex: 'none', width: s, height: s, border: 0, borderRadius: '50%', display: 'grid', placeItems: 'center', background: on ? 'var(--lim)' : '#fff', boxShadow: 'inset 0 0 0 1.5px var(--ink)', color: 'var(--ink)' }}>{children}</button>
)
export const Marcador = ({ on, s = 19 }) => <svg aria-hidden="true" width={s} height={s} viewBox="0 0 24 24" style={{ fill: on ? 'currentColor' : 'none', stroke: 'currentColor', strokeWidth: 1.9, strokeLinejoin: 'round' }}><path d="M7 4h10v16l-5-3.5L7 20z" /></svg>

function Barra({ pct }) {
  return <div style={{ height: 10, borderRadius: 9, background: 'var(--cell)', overflow: 'hidden' }}><div style={{ width: `${pct}%`, height: 10, borderRadius: 9, background: 'var(--lim)', boxShadow: 'inset 0 0 0 1.5px var(--ink)' }} /></div>
}

function Cabecera({ p, sub }) {
  return (
    <div className="row" style={{ alignItems: 'flex-start', gap: 14 }}>
      <Cover it={p} w={64} />
      <div style={{ minWidth: 0 }}><h2 className="h" style={{ fontSize: 24 }}>{p.title}</h2>
        {p.creator && <div className="light" style={{ marginTop: 6 }}>{p.creator}</div>}
        {sub && <div style={{ marginTop: 10, fontWeight: 300, fontSize: 13, color: 'var(--gris)' }}>{sub}</div>}</div>
    </div>
  )
}

function Progreso({ p }) {
  const { pct, donde } = avanceInfo(p)
  return (
    <div style={{ marginTop: 18 }}>
      <div className="between" style={{ alignItems: 'baseline' }}>
        {pct != null ? <span style={{ fontWeight: 800, fontSize: 28, letterSpacing: '-0.04em' }}>{pct}%</span> : <span style={{ fontWeight: 800, fontSize: 22, letterSpacing: '-0.03em' }}>{donde}</span>}
        {pct != null && <span className="light">{donde}</span>}
      </div>
      {pct != null && <div style={{ marginTop: 8 }}><Barra pct={pct} /></div>}
    </div>
  )
}

// Hoja de un guardado tuyo: en Leyendo/Viendo, el avance para editar; en Para después, pasarlo a Leyendo o sacarlo
function PendSheet({ ctx, p, onClose }) {
  const [av, setAv] = useState({ pag: p.avance_pag ?? '', modo: p.avance_modo || 'pag', temp: p.avance_temp || 1, cap: p.avance_cap || 1 })
  const [busy, setBusy] = useState(false)
  const leyendo = p.estado === 'leyendo'
  async function update(patch, msg) {
    setBusy(true)
    const { data, error } = await sb.from('pendientes').update({ ...patch, updated_at: new Date().toISOString() }).eq('id', p.id).select().single()
    setBusy(false)
    if (error) return ctx.say('No se pudo guardar')
    ctx.setPend((xs) => xs.map((x) => (x.id === p.id ? data : x))); ctx.say(msg); onClose()
  }
  const guardar = () => update({ avance_modo: av.modo, avance_pag: av.pag === '' ? null : av.pag, avance_temp: p.kind === 'show' ? av.temp : null, avance_cap: p.kind === 'show' ? av.cap : null }, 'Avance guardado')
  const empezar = () => update({ estado: 'leyendo', empezado_at: new Date().toISOString() }, p.kind === 'show' ? 'Pasó a Viendo' : 'Pasó a Leyendo')
  async function sacar() {
    const { error } = await sb.from('pendientes').delete().eq('id', p.id)
    if (error) return ctx.say('No se pudo sacar')
    ctx.setPend((xs) => xs.filter((x) => x.id !== p.id)); ctx.say('Lo sacaste de tus guardados'); onClose()
  }
  const terminar = () => { onClose(); setTimeout(() => ctx.openSheet({ t: 'add', origen: 'guardados', prefill: prefillOf(p), fromPend: { table: 'pendientes', id: p.id } }), 50) }
  return (
    <Sheet onClose={onClose}>
      <Cabecera p={p} sub={leyendo && p.empezado_at ? `Empezaste ${timeAgo(p.empezado_at)}` : `Guardado ${timeAgo(p.created_at)}`} />
      {leyendo && (<>
        <Progreso p={{ ...p, avance_pag: av.pag === '' ? null : av.pag, avance_modo: av.modo, avance_temp: av.temp, avance_cap: av.cap }} />
        <div className="light" style={{ marginTop: 18, marginBottom: 6 }}>¿Por dónde vas?</div>
        <Avance kind={p.kind} av={av} setAv={setAv} pages={p.pages} seasons={p.seasons} />
      </>)}
      <div className="row" style={{ gap: 10, marginTop: 20 }}>
        {leyendo ? <button className="btn" disabled={busy} onClick={guardar} style={{ flex: 1 }}>Guardar avance</button>
          : p.kind !== 'movie' && <button className="btn white" disabled={busy} onClick={empezar} style={{ flex: 1 }}>{p.kind === 'show' ? 'La estoy viendo' : 'Lo estoy leyendo'}</button>}
        <RoundBtn label="Marcar como terminado" onClick={terminar} s={54}><Icon n="dtick" s={24} w={2.1} /></RoundBtn>
      </div>
      <div style={{ marginTop: 16, textAlign: 'center' }}><button className="linkbtn" style={{ fontWeight: 300, fontSize: 13 }} onClick={sacar}>Sacar de guardados</button></div>
    </Sheet>
  )
}

// Sección Guardados de tu perfil
export function GuardadosMios({ ctx }) {
  const all = [
    ...ctx.saved.map((it) => ({ key: 's' + it.id, src: 'saved', estado: 'quiero', it, kind: it.kind, title: it.title })),
    ...ctx.pend.map((p) => ({ key: 'p' + p.id, src: 'pend', estado: p.estado, it: p, kind: p.kind, title: p.title })),
  ]
  const first = ['book', 'movie', 'show'].find((k) => all.some((x) => x.kind === k)) || 'book'
  const [tipo, setTipo] = useState(first)
  const [est, setEst] = useState('quiero')
  const [q, setQ] = useState('')
  const [buscar, setBuscar] = useState(false)
  const [abierto, setAbierto] = useState(null)
  const estV = tipo === 'movie' ? 'quiero' : est
  const lista = all.filter((x) => x.kind === tipo && x.estado === estV && (!q || norm(x.title).includes(norm(q))))
  const terminar = (x) => ctx.openSheet({ t: 'add', origen: 'guardados', prefill: x.src === 'saved' ? x.it : prefillOf(x.it), fromPend: x.src === 'saved' ? { table: 'saved', id: x.it.id } : { table: 'pendientes', id: x.it.id } })
  // Empezar: pasa un guardado de Para después a Leyendo / Viendo (sin tecoins). Si venía de un amigo, sale de "saved" (el premio ya quedó pagado).
  async function empezar(x) {
    const it = x.it
    const datos = { estado: 'leyendo', empezado_at: new Date().toISOString(), updated_at: new Date().toISOString() }
    if (x.src === 'pend') {
      const { data, error } = await sb.from('pendientes').update(datos).eq('id', it.id).select().single()
      if (error) return ctx.say('No se pudo empezar')
      ctx.setPend((xs) => xs.map((p) => (p.id === it.id ? data : p)))
    } else {
      const { kind, title, creator, year, cover_url, pages, seasons, genre } = it
      const { data, error } = await sb.from('pendientes').insert({ user_id: ctx.uid, kind, title, creator, year, cover_url, pages, seasons, genre, ...datos }).select().single()
      if (error) return ctx.say('No se pudo empezar')
      await sb.from('saved').delete().eq('user_id', ctx.uid).eq('item_id', it.id)
      ctx.setSaved((ss) => ss.filter((s) => s.id !== it.id))
      ctx.setPend((xs) => [data, ...xs])
    }
    ctx.say(x.kind === 'show' ? 'Pasó a Viendo' : 'Pasó a Leyendo')
  }
  const abrir = (x) => x.src === 'saved' ? ctx.openSheet({ t: 'detail', it: x.it }) : setAbierto(x.it)
  return (<>
    <div className="pad" style={{ paddingTop: 20 }}><h2 className="h" style={{ fontSize: 24 }}>Guardados</h2></div>
    <div className="row" style={{ gap: 6, padding: '10px 20px 0', alignItems: 'center' }}>
      {[['book', 'libros'], ['movie', 'pelis'], ['show', 'series']].map(([k, l]) => <button key={k} className={`chip ${tipo === k ? 'on' : ''}`} onClick={() => setTipo(k)}>{l}</button>)}
      <button aria-label="Buscar en tus guardados" onClick={() => { if (buscar) setQ(''); setBuscar(!buscar) }} style={{ marginLeft: 'auto', flex: 'none', width: 38, height: 38, border: 0, borderRadius: 12, background: buscar ? 'var(--lim)' : 'var(--cell)', color: 'var(--ink)', display: 'grid', placeItems: 'center' }}><Icon n="search" s={20} /></button>
    </div>
    {buscar && <div className="pad" style={{ marginTop: 10 }}>
      <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar en tus guardados" aria-label="Buscar en tus guardados" autoComplete="off" autoCorrect="off" spellCheck={false} name="buscar-guardados" type="search" enterKeyHint="search" style={{ height: 42, fontSize: 15 }} />
    </div>}
    <div className="seg" style={{ margin: '10px 20px 4px' }}>{(tipo === 'movie' ? [['quiero', 'Para después']] : [['quiero', 'Para después'], ['leyendo', progName(tipo)]]).map(([k, l]) => <button key={k} className={estV === k ? 'on' : ''} onClick={() => setEst(k)}>{l}</button>)}</div>
    {lista.map((x) => (
      <div key={x.key} className="listrow" style={{ borderBottom: '1px solid var(--line)' }}>
        <button onClick={() => abrir(x)} className="row" style={{ flex: 1, minWidth: 0, gap: 12, border: 0, background: 'none', padding: 0, textAlign: 'left', color: 'inherit' }}>
          <Cover it={x.it} w={38} />
          <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 800, fontSize: 15, letterSpacing: '-0.02em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.title}</div>
            <div className="light" style={{ marginTop: 3, letterSpacing: '.12em' }}>{KINDS[x.kind].label}{x.src === 'saved' && ctx.people[x.it.user_id] ? ` · por ${ctx.people[x.it.user_id].name}` : ''}</div></div>
        </button>
        {x.estado === 'quiero' && x.kind !== 'movie' && <button onClick={() => empezar(x)} style={{ flex: 'none', border: 0, borderRadius: 999, background: 'var(--cell)', boxShadow: 'inset 0 0 0 1.5px var(--ink)', padding: '7px 12px', fontWeight: 800, fontSize: 12.5, color: 'var(--ink)', marginRight: 8 }}>Empezar</button>}
        <RoundBtn label="Marcar como terminado" onClick={() => terminar(x)}><Icon n="dtick" s={22} w={2} /></RoundBtn>
      </div>
    ))}
    {!lista.length && <p className="pad body muted" style={{ fontSize: 14 }}>{q ? 'No hay nada con esa búsqueda.' : estV === 'leyendo' ? `Cuando cargues algo como ${progName(tipo)}, aparece acá.` : 'Cuando algo te tiente, guardalo para después y aparece acá.'}</p>}
    {abierto && <PendSheet ctx={ctx} p={ctx.pend.find((x) => x.id === abierto.id) || abierto} onClose={() => setAbierto(null)} />}
  </>)
}

// ---------- Teca de un amigo ----------
const vistoKey = (id) => `teca.guardVisto.${id}`

// Lo guardado de un amigo (Para después y Leyendo/Viendo) y si sumó algo desde tu última visita
export function useGuardadosAmigo(personId, enabled) {
  const [data, setData] = useState(null)
  const [visto, setVisto] = useState(() => Number(localStorage.getItem(vistoKey(personId)) || 0))
  useEffect(() => {
    if (!enabled) return
    let alive = true
    Promise.all([
      sb.from('pendientes').select('*').eq('user_id', personId).order('created_at', { ascending: false }),
      sb.from('saved').select('item_id, created_at, items(*)').eq('user_id', personId).order('created_at', { ascending: false }),
    ]).then(([p, s]) => {
      if (!alive) return
      const pend = (p.data || []).map((x) => ({ key: 'p' + x.id, src: 'pend', estado: x.estado, it: x, kind: x.kind, title: x.title, at: x.estado === 'leyendo' ? x.empezado_at || x.created_at : x.created_at }))
      const sav = (s.data || []).filter((x) => x.items).map((x) => ({ key: 's' + x.item_id, src: 'saved', estado: 'quiero', it: x.items, kind: x.items.kind, title: x.items.title, at: x.created_at }))
      setData([...pend, ...sav])
    })
    return () => { alive = false }
  }, [personId, enabled])
  const ultimo = Math.max(0, ...(data || []).map((x) => new Date(x.at).getTime()))
  const nuevo = !!data && ultimo > visto
  const marcarVisto = () => { const t = Date.now(); localStorage.setItem(vistoKey(personId), String(t)); setVisto(t) }
  return { data, nuevo, marcarVisto }
}

export function BotonGuardadosAmigo({ nuevo, onClick, name }) {
  return (
    <button aria-label={`Guardados de ${name}`} onClick={onClick}
      style={{ position: 'relative', flex: 'none', width: 46, height: 46, border: 0, padding: 0, borderRadius: 14, background: 'var(--cell)', color: 'var(--ink)', display: 'grid', placeItems: 'center' }}>
      <Marcador s={21} />
      {nuevo && <span style={{ position: 'absolute', top: -3, right: -3, width: 12, height: 12, borderRadius: '50%', background: 'var(--lim)', boxShadow: '0 0 0 1.5px var(--ink)' }} />}
    </button>
  )
}

// Los dos íconos en la teca de un amigo: guardar para después y ya lo terminé
export function useAccionesAmigo(ctx) {
  const tengo = (x) => ctx.saved.some((s) => s.id === x.it.id) || ctx.pend.some((p) => p.kind === x.kind && norm(p.title) === norm(x.title))
  const terminado = (x) => ctx.items.some((m) => m.kind === x.kind && norm(m.title) === norm(x.title))
  async function guardar(x) {
    if (x.src === 'saved') return toggleSave(ctx, x.it)
    const mio = ctx.pend.find((p) => p.kind === x.kind && norm(p.title) === norm(x.title))
    if (mio) {
      await sb.from('pendientes').delete().eq('id', mio.id)
      ctx.setPend((xs) => xs.filter((p) => p.id !== mio.id)); return ctx.say('Lo sacaste de tus guardados')
    }
    const { kind, title, creator, year, cover_url, pages, seasons, genre } = x.it
    const { data, error } = await sb.from('pendientes').insert({ user_id: ctx.uid, estado: 'quiero', kind, title, creator, year, cover_url, pages, seasons, genre }).select().single()
    if (error) return ctx.say('No se pudo guardar')
    ctx.setPend((xs) => [data, ...xs]); ctx.say('Guardado para después')
  }
  const terminar = (x, before) => { if (terminado(x)) return; before?.(); setTimeout(() => ctx.openSheet({ t: 'add', origen: 'guardados', prefill: x.src === 'saved' ? x.it : prefillOf(x.it) }), 50) }
  return { tengo, terminado, guardar, terminar }
}

export function GuardadosAmigoSheet({ ctx, person, data, kind: kind0, onClose }) {
  const [kind, setKind] = useState(kind0)
  const [est, setEst] = useState('quiero')
  const [ver, setVer] = useState(null)
  const a = useAccionesAmigo(ctx)
  const estV = kind === 'movie' ? 'quiero' : est
  const lista = (data || []).filter((x) => x.kind === kind && x.estado === estV)
  if (ver) return (
    <Sheet onClose={onClose}>
      <button className="linkbtn" style={{ fontWeight: 300, fontSize: 13, marginBottom: 14 }} onClick={() => setVer(null)}>‹ Guardados de {person.name}</button>
      <Cabecera p={ver.it} sub={ver.it.empezado_at ? `Empezó ${timeAgo(ver.it.empezado_at)}` : null} />
      <Progreso p={ver.it} />
    </Sheet>
  )
  return (
    <Sheet onClose={onClose}>
      <h2 className="h" style={{ fontSize: 24, paddingRight: 40 }}>Guardados de {person.name}</h2>
      <div className="row" style={{ gap: 6, marginTop: 14 }}>
        {[['book', 'libros'], ['movie', 'pelis'], ['show', 'series']].map(([k, l]) => <button key={k} className={`chip ${kind === k ? 'on' : ''}`} onClick={() => setKind(k)}>{l}</button>)}
      </div>
      <div className="seg" style={{ marginTop: 10 }}>{(kind === 'movie' ? [['quiero', 'Para después']] : [['quiero', 'Para después'], ['leyendo', progName(kind)]]).map(([k, l]) => <button key={k} className={estV === k ? 'on' : ''} onClick={() => setEst(k)}>{l}</button>)}</div>
      <div style={{ marginTop: 6 }}>
        {lista.map((x) => (
          <div key={x.key} className="row" style={{ gap: 10, padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
            <button onClick={() => x.estado === 'leyendo' && setVer(x)} className="row" style={{ flex: 1, minWidth: 0, gap: 10, border: 0, background: 'none', padding: 0, textAlign: 'left', color: 'inherit', cursor: x.estado === 'leyendo' ? 'pointer' : 'default' }}>
              <Cover it={x.it} w={38} />
              <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 800, fontSize: 15, letterSpacing: '-0.02em', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{x.title}</div>
                <div className="light" style={{ marginTop: 3, letterSpacing: '.12em' }}>{x.estado === 'leyendo' ? 'Empezó' : 'Guardado'} {timeAgo(x.at)}</div></div>
            </button>
            <RoundBtn label={a.tengo(x) ? 'Sacar de guardados' : 'Guardar para después'} on={a.tengo(x)} onClick={() => a.guardar(x)}><Marcador on={a.tengo(x)} /></RoundBtn>
            <RoundBtn label={a.terminado(x) ? 'Ya está en tu teca' : 'Ya lo terminé'} on={a.terminado(x)} onClick={() => a.terminar(x, onClose)}><Icon n="dtick" s={22} w={2} /></RoundBtn>
          </div>
        ))}
        {data && !lista.length && <p className="body muted" style={{ fontSize: 14, marginTop: 12 }}>No tiene nada {estV === 'leyendo' ? `en ${progName(kind)}` : 'para después'} en {KINDS[kind].plural}.</p>}
        {!data && <p className="body muted" style={{ fontSize: 14, marginTop: 12 }}>Cargando…</p>}
      </div>
    </Sheet>
  )
}
