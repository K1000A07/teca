import { BIO_ON, buscadorActivo } from '../flags.js'
import { YearChips, countsText, inYear, yearOf } from '../years.jsx'
import { BrowseBar, ListView, useBrowse, firstTeca } from '../browse.jsx'
import { useEffect, useState } from 'react'
import { sb } from '../supabase.js'
import { avisarSolicitud } from '../push.js'
import { Avatar, Back, Coin, Cover, Icon, Sheet, Stars, Teca, useWidth } from '../ui.jsx'
import { Shelf, buildEntries } from '../shelf.jsx'
import { KINDS, timeAgo, dustInfo } from '../lib.js'
import { TopBar, TecaTabs, useSwipe } from './Home.jsx'
import { Review } from './Detail.jsx'
import { toggleSave } from '../save.js'
import { useImpression } from '../track.js'
import { BotonGuardadosAmigo, GuardadosAmigoSheet, Marcador, RoundBtn, useGuardadosAmigo } from '../guardados.jsx'
import { DesafioCard } from './Desafio.jsx'
import { MasMenu } from '../report.jsx'

function PeopleSearch({ ctx, q, setQ, autoFocus = false, placeholder = '@juli' }) {
  const [res, setRes] = useState([])
  useEffect(() => {
    const term = q.trim().replace(/^@/, '').toLowerCase()
    if (term.length < 2) { setRes([]); return }
    const t = setTimeout(async () => {
      const { data } = await sb.from('profiles').select('*').or(`username.ilike.%${term}%,name.ilike.%${term}%`).neq('id', ctx.uid).limit(10)
      setRes(data || [])
    }, 300)
    return () => clearTimeout(t)
  }, [q, ctx.uid])
  const rel = (id) => ctx.friendships.find((f) => f.requester === id || f.addressee === id)
  async function ask(p) {
    const { error } = await sb.from('friendships').insert({ requester: ctx.uid, addressee: p.id })
    if (error) return ctx.say(error.code === '23505' ? 'Ya hay una solicitud entre ustedes' : 'No se pudo mandar')
    avisarSolicitud(p.id)
    ctx.say(`Le mandaste solicitud a ${p.name}`); ctx.reload()
  }
  return (
    <>
      <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} autoCapitalize="none" autoComplete="off" autoCorrect="off" spellCheck={false} name="buscar-persona" type="search" enterKeyHint="search" />
      <div style={{ marginTop: 10 }}>
        {res.map((p) => { const r = rel(p.id); return (
          <div key={p.id} className="row" style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
            <Avatar p={p} s={40} /><div style={{ flex: 1 }}><b>{p.name}</b><div className="light" style={{ letterSpacing: '.1em' }}>@{p.username}</div></div>
            {r ? <span className="chip">{r.status === 'accepted' ? 'amigos' : 'pendiente'}</span> : <button className="chip lim" onClick={() => ask(p)}>sumar</button>}
          </div>) })}
        {q.trim().length >= 2 && !res.length && <p className="body muted" style={{ fontSize: 14 }}>No encontramos a nadie con ese nombre. Pasales el link de teca para que se sumen.</p>}
      </div>
    </>
  )
}

function AddFriend({ ctx, onClose }) {
  const [q, setQ] = useState('')
  return (
    <Sheet onClose={onClose}>
      <h2 className="h" style={{ fontSize: 28 }}>Sumar amigos</h2>
      <p className="body" style={{ marginTop: 6, fontSize: 14 }}>Buscalos por su usuario o su nombre.</p>
      <div style={{ marginTop: 14 }}><PeopleSearch ctx={ctx} q={q} setQ={setQ} /></div>
      <div style={{ marginTop: 16 }}><button className="btn white" onClick={() => { navigator.share ? navigator.share({ title: 'teca', text: 'Te invito a teca, mi biblioteca de bolsillo. Si te sumás con mi link, los dos ganamos tecoins 📚', url: `${location.origin}/r/${ctx.profile.username}` }) : (navigator.clipboard.writeText(`${location.origin}/r/${ctx.profile.username}`), ctx.say('Link copiado')) }}><Icon n="share" s={18} w={2} />Invitar con mi link · +30 <Coin s={16} /></button></div>
      <p className="body muted" style={{ fontSize: 12.5, textAlign: 'center', marginTop: 8 }}>Cuando alguien se suma con tu link y carga su primer título, vos ganás 30 tecoins y esa persona 20.</p>
    </Sheet>
  )
}

function FindFriend({ ctx, onClose }) {
  const [q, setQ] = useState('')
  const term = q.trim().replace(/^@/, '').toLowerCase()
  const res = term ? ctx.friends.filter((p) => (p.name || '').toLowerCase().includes(term) || (p.username || '').toLowerCase().includes(term)) : []
  return (
    <Sheet onClose={onClose}>
      <h2 className="h" style={{ fontSize: 28 }}>Buscar amigos</h2>
      <div style={{ marginTop: 14 }}><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre o @usuario" autoCapitalize="none" autoComplete="off" autoCorrect="off" spellCheck={false} name="buscar-persona" type="search" enterKeyHint="search" /></div>
      <div style={{ marginTop: 10 }}>
        {res.map((p) => (
          <button key={p.id} onClick={() => { onClose(); ctx.go('friend', { person: p }) }} className="row" style={{ width: '100%', padding: '10px 0', border: 0, borderBottom: '1px solid var(--line)', background: 'none', textAlign: 'left', color: 'inherit', font: 'inherit', cursor: 'pointer' }}>
            <Avatar p={p} s={40} /><div style={{ flex: 1 }}><b>{p.name}</b><div className="light" style={{ letterSpacing: '.1em' }}>@{p.username}</div></div>
          </button>
        ))}
        {term && !res.length && <p className="body muted" style={{ fontSize: 14 }}>No tenés ningún amigo con ese nombre.</p>}
      </div>
    </Sheet>
  )
}

// Ids de los amigos de alguien (la base decide si los podés ver: tuyos siempre, de otro si es tu amigo o su teca es pública)
export function useAmigosDe(userId, enabled = true) {
  const [ids, setIds] = useState(null)
  useEffect(() => {
    if (!userId || !enabled) { setIds(null); return }
    let vivo = true
    sb.rpc('amigos_de', { p_user: userId }).then(({ data, error }) => { if (vivo) setIds(error ? [] : (data || []).map((r) => (typeof r === 'string' ? r : r.amigos_de))) })
    return () => { vivo = false }
  }, [userId, enabled])
  return ids
}

// Hoja para quitar a alguien de tus amigos (borra la amistad; cualquiera de los dos puede)
export function QuitarAmigo({ ctx, person, onClose, onDone }) {
  const rel = ctx.friendships.find((f) => f.status === 'accepted' && (f.requester === person.id || f.addressee === person.id))
  const [enCurso, setEnCurso] = useState(false)
  async function quitar() {
    if (!rel) return onClose()
    setEnCurso(true)
    const { error } = await sb.from('friendships').delete().eq('id', rel.id)
    setEnCurso(false)
    if (error) return ctx.say('No se pudo quitar. Probá de nuevo.')
    ctx.say(`${person.name} ya no está en tus amigos`)
    ctx.reload(); onClose(); onDone?.()
  }
  return (
    <Sheet onClose={onClose}>
      <div className="row" style={{ gap: 12 }}>
        <Avatar p={person} s={48} />
        <div><b>{person.name}</b><div className="light" style={{ letterSpacing: '.1em' }}>@{person.username}</div></div>
      </div>
      <h2 className="h" style={{ fontSize: 28, marginTop: 18 }}>¿Dejar de ser amigos?</h2>
      <p className="body" style={{ marginTop: 8, fontSize: 14 }}>Ya no vas a ver lo que carga ni su teca, y {person.name} tampoco la tuya. No le avisamos. Si cambiás de idea, lo podés volver a sumar.</p>
      <div style={{ marginTop: 18, display: 'grid', gap: 8 }}>
        <button className="btn" onClick={quitar} disabled={enCurso}>Quitar de mis amigos</button>
        <button className="btn white" onClick={onClose}>Cancelar</button>
      </div>
    </Sheet>
  )
}

// Pantalla con la lista de amigos: la tuya (con ··· para quitar) o la de otra persona (con sumar)
export function AmigosLista({ ctx, person }) {
  const quien = person || ctx.profile
  const mia = quien.id === ctx.uid
  const ids = useAmigosDe(mia ? null : quien.id, !mia)
  const [otros, setOtros] = useState(null)
  const [q, setQ] = useState('')
  const [menu, setMenu] = useState(null)
  useEffect(() => {
    if (mia || !ids) return
    if (!ids.length) { setOtros([]); return }
    sb.from('profiles').select('*').in('id', ids).then(({ data }) => setOtros(data || []))
  }, [ids, mia])
  const base = mia ? ctx.friends : otros
  const term = q.trim().replace(/^@/, '').toLowerCase()
  const lista = (base || [])
    .filter((p) => !term || (p.name || '').toLowerCase().includes(term) || (p.username || '').toLowerCase().includes(term))
    .sort((a, b) => (a.id === ctx.uid) - (b.id === ctx.uid) || (a.name || '').localeCompare(b.name || '', 'es'))
  const rel = (id) => ctx.friendships.find((f) => f.requester === id || f.addressee === id)
  async function sumar(p) {
    const { error } = await sb.from('friendships').insert({ requester: ctx.uid, addressee: p.id })
    if (error) return ctx.say(error.code === '23505' ? 'Ya hay una solicitud entre ustedes' : 'No se pudo mandar')
    avisarSolicitud(p.id)
    ctx.say(`Le mandaste solicitud a ${p.name}`); ctx.reload()
  }
  const total = base ? base.length : null
  return (
    <div>
      <Back onBack={ctx.back} title="" />
      <div className="pad">
        <h1 className="h" style={{ fontSize: 34 }}>{mia ? 'Tus amigos' : `Amigos de ${quien.name}`}</h1>
        {total !== null && <div className="light" style={{ marginTop: 8 }}>{total === 1 ? '1 amigo' : `${total} amigos`}</div>}
        {total > 0 && <div style={{ marginTop: 12 }}><input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre o @usuario" autoCapitalize="none" autoComplete="off" autoCorrect="off" spellCheck={false} name="buscar-amigo" type="search" enterKeyHint="search" /></div>}
      </div>
      <div style={{ marginTop: 8 }}>
        {lista.map((p) => {
          const yo = p.id === ctx.uid
          const r = rel(p.id)
          return (
            <div key={p.id} className="listrow">
              <button disabled={yo} onClick={() => ctx.go('friend', { person: p })} aria-label={yo ? 'Vos' : `Ver la teca de ${p.name}`} style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center', gap: 12, border: 0, background: 'none', padding: 0, textAlign: 'left', color: 'inherit', font: 'inherit', cursor: yo ? 'default' : 'pointer' }}>
                <Avatar p={p} s={40} />
                <div style={{ minWidth: 0 }}><b>{p.name}</b><div className="light" style={{ letterSpacing: '.1em' }}>@{p.username}</div></div>
              </button>
              {mia ? <button aria-label={`Opciones de ${p.name}`} onClick={() => setMenu(p)} style={{ width: 34, height: 34, border: 0, background: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon n="dots" s={20} w={2} /></button>
                : yo ? <span className="chip" style={{ boxShadow: 'none', background: 'transparent', fontWeight: 300 }}>vos</span>
                : r ? <span className="chip">{r.status === 'accepted' ? 'amigos' : 'pendiente'}</span>
                : <button className="chip lim" onClick={() => sumar(p)}>sumar</button>}
            </div>
          )
        })}
        {base && !base.length && <p className="pad body muted" style={{ fontSize: 14 }}>{mia ? 'Todavía no sumaste amigos.' : `${quien.name} todavía no tiene amigos en teca.`}</p>}
        {base && base.length > 0 && term && !lista.length && <p className="pad body muted" style={{ fontSize: 14 }}>No hay nadie con ese nombre.</p>}
      </div>
      {menu && <QuitarAmigo ctx={ctx} person={menu} onClose={() => setMenu(null)} />}
    </div>
  )
}

export function Friends({ ctx }) {
  useImpression('conecta', ctx.uid)
  const [adding, setAdding] = useState(false)
  const [buscando, setBuscando] = useState(false)
  const [filter, setFilter] = useState('all')
  const week = Date.now() - 7 * 864e5
  const posts = ctx.feed.filter((i) => filter === 'all' ? true : filter === 'week' ? new Date(i.created_at).getTime() > week : i.kind === filter)
  // Lo nuevo se marca contra lo visto antes de entrar; al entrar ya queda visto y se apaga el punto de la barra
  const [lastSeen] = useState(() => Number(localStorage.getItem('teca.feedseen') || 0))
  useEffect(() => { localStorage.setItem('teca.feedseen', Date.now()); window.dispatchEvent(new Event('teca-feedseen')) }, [])
  const conBuscador = buscadorActivo(ctx.profile)
  const rankBtn = conBuscador ? (
    <button id="rank-header-btn" className="iconbtn" aria-label="Ranking" onClick={() => ctx.go('rank')}>
      <Icon n="rank" s={19} />
    </button>
  ) : null
  return (
    <div>
      <TopBar title="Conecta" ctx={ctx} coins={false} extra={rankBtn} />
      <DesafioCard ctx={ctx} />
      <div className="pad" style={{ paddingTop: ctx.desafio ? 24 : 16 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 className="h" style={{ fontSize: 20 }}>Amigos</h2>
          <div className="row" style={{ gap: 8 }}>
            {ctx.friends.length > 0 && <button aria-label={`Tus amigos: ${ctx.friends.length}`} onClick={() => ctx.go('amigos')} style={{ height: 34, padding: '0 12px', borderRadius: 99, border: '1.5px solid var(--ink)', background: 'none', display: 'flex', alignItems: 'center', gap: 5, fontWeight: 800, fontSize: 13 }}><Icon n="friends" s={17} w={2} />{ctx.friends.length}</button>}
            <button aria-label="Buscar amigos" onClick={() => setBuscando(true)} style={{ width: 34, height: 34, borderRadius: '50%', border: '1.5px solid var(--ink)', background: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon n="search" s={18} w={2} /></button>
            <button aria-label="Sumar amigos" onClick={() => setAdding(true)} style={{ width: 34, height: 34, borderRadius: '50%', border: '1.5px solid var(--ink)', background: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon n="plus" s={18} w={2} /></button>
          </div>
        </div>
      </div>
      {ctx.incoming.length > 0 && (
        <button onClick={() => ctx.go('news')} className="row" style={{ width: 'calc(100% - 40px)', margin: '8px 20px 0', padding: '10px 12px', background: 'var(--lim)', borderRadius: 16, border: 0, fontWeight: 800, fontSize: 14, textAlign: 'left' }}>
          <Avatar p={ctx.people[ctx.incoming[0].requester]} s={28} />
          <span style={{ flex: 1 }}>{ctx.incoming.length === 1 ? `${ctx.people[ctx.incoming[0].requester]?.name} quiere ser tu amigo` : `${ctx.incoming.length} solicitudes de amistad`}</span>
          <span style={{ background: 'var(--ink)', color: 'var(--lim)', borderRadius: 99, padding: '5px 11px', fontSize: 12.5 }}>ver</span>
        </button>
      )}
      <div className="pad" style={{ paddingTop: 18 }}>
        <h2 className="h" style={{ fontSize: 24 }}>¿En qué andan?</h2>
        <p className="body" style={{ marginTop: 6, fontSize: 13.5, lineHeight: 1.35 }}>No te pierdas nada de lo que estuvieron viendo o leyendo tus amigos.</p>
      </div>
      <div className="row" style={{ gap: 6, padding: '10px 20px 0', overflowX: 'auto' }}>
        {[['all', 'todo'], ['week', 'esta semana'], ['book', 'libros'], ['movie', 'pelis'], ['show', 'series']].map(([k, l]) => <button key={k} className={`chip ${filter === k ? 'on' : ''}`} onClick={() => setFilter(k)}>{l}</button>)}
      </div>
      {!ctx.friends.length && <div className="pad" style={{ marginTop: 20 }}><div className="card" style={{ textAlign: 'center' }}><p className="body">Todavía no sumaste amigos. Buscalos por su usuario o invitalos con el link.</p><div style={{ marginTop: 12 }}><button className="btn" onClick={() => setAdding(true)}>Sumar amigos</button></div></div></div>}
      {posts.map((it) => <Post key={it.id} ctx={ctx} it={it} isNew={new Date(it.created_at).getTime() > lastSeen} />)}
      {adding && <AddFriend ctx={ctx} onClose={() => setAdding(false)} />}
      {buscando && <FindFriend ctx={ctx} onClose={() => setBuscando(false)} />}
    </div>
  )
}

function Post({ ctx, it, isNew }) {
  const p = ctx.people[it.user_id]
  const saved = ctx.saved.some((s) => s.id === it.id)
  const already = ctx.items.some((m) => m.kind === it.kind && m.title.toLowerCase() === it.title.toLowerCase())
  const toggle = () => toggleSave(ctx, it)
  return (
    <div className="post">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
        <button className="row" aria-label={`Ver la teca de ${p?.name}`} onClick={() => p && ctx.go('friend', { person: p })} style={{ gap: 9, border: 0, background: 'none', padding: 0, textAlign: 'left', color: 'inherit', cursor: 'pointer', minWidth: 0 }}><Avatar p={p} s={30} /><div style={{ fontSize: 14, fontWeight: 800, letterSpacing: '-0.02em' }}>{p?.name} <span style={{ fontWeight: 300 }}>{it.kind === 'book' ? 'leyó' : 'vio'} · {timeAgo(it.created_at)}</span>{isNew && <span aria-label="Nuevo" style={{ display: 'inline-block', width: 9, height: 9, marginLeft: 7, borderRadius: '50%', background: 'var(--lim)', boxShadow: '0 0 0 1.5px var(--ink)', verticalAlign: 1 }} />}</div></button>
        {p && <MasMenu ctx={ctx} person={p} item={it} kind={it.review ? 'reseña' : 'persona'} />}
      </div>
      <button onClick={() => ctx.openSheet({ t: 'detail', it })} className="row" style={{ alignItems: 'flex-start', gap: 14, marginTop: 12, border: 0, background: 'none', padding: 0, textAlign: 'left', width: '100%' }}>
        <Cover it={it} w={72} />
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontWeight: 800, fontSize: 21, letterSpacing: '-0.04em', lineHeight: 1 }}>{it.title}</div>
          <div className="light" style={{ margin: '6px 0 7px', letterSpacing: '.12em' }}>{it.creator}</div>
          <Stars n={it.stars || 0} />
          {it.review && <div className="clamp" style={{ marginTop: 7, WebkitLineClamp: 3, fontWeight: 300, fontSize: 14, lineHeight: 1.45 }}>{it.review}</div>}
        </div>
      </button>
      <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 6, marginTop: 10 }}>
        {already ? <span className="chip" style={{ boxShadow: 'none', background: 'transparent', fontWeight: 300 }}>✓ en tu {KINDS[it.kind].teca}teca</span> : <>
          <RoundBtn label={saved ? 'Sacar de guardados' : 'Guardar para después'} on={saved} onClick={toggle} s={38}><Marcador on={saved} s={17} /></RoundBtn>
          <RoundBtn label="Ya lo terminé" onClick={() => ctx.openSheet({ t: 'add', origen: 'amigo', prefill: it })} s={38}><Icon n="dtick" s={20} w={2} /></RoundBtn>
        </>}
      </div>
    </div>
  )
}

export function FriendTeca({ ctx, person: initial }) {
  const w = useWidth()
  const [kind, setKind] = useState('book')
  const [person, setPerson] = useState(initial)
  const [items, setItems] = useState(null)
  const [decos, setDecos] = useState([])
  const rel = ctx.friendships.find((x) => x.requester === initial.id || x.addressee === initial.id)
  const isFriend = rel?.status === 'accepted'
  useEffect(() => {
    sb.from('profiles').select('*').eq('id', initial.id).maybeSingle().then(({ data }) => data && setPerson(data))
    sb.from('user_decos').select('*').eq('user_id', initial.id).then(({ data }) => setDecos(data || []))
    Promise.all([
      sb.from('profiles').select('*').eq('id', initial.id).maybeSingle(),
      sb.from('items').select('*').eq('user_id', initial.id).order('position', { ascending: true, nullsFirst: false }).order('created_at'),
    ]).then(([p, { data }]) => { setItems(data || []); setKind(firstTeca(data, p.data?.default_teca)) })
  }, [initial.id])
  const cur = new Date().getFullYear()
  const [yr, setYr] = useState(cur)
  // Años con títulos de este tipo; si el año elegido no tiene de este tipo, se muestra el más reciente que tenga
  const years = [...new Set((items || []).filter((i) => i.kind === kind).map((i) => yearOf(i, cur)))].sort((a, b) => b - a)
  const yrV = years.includes(yr) || !years.length ? yr : years[0]
  const viewItems = (items || []).filter((i) => inYear(i, yrV, cur))
  const b = useBrowse(viewItems, kind)
  useEffect(() => { b.reset() }, [kind])
  const swipe = useSwipe(kind, setKind)
  const canSee = isFriend || person.teca_public
  const g = useGuardadosAmigo(initial.id, canSee)
  const [hoja, setHoja] = useState(false)
  const marcador = <BotonGuardadosAmigo nuevo={g.nuevo} name={person.name} onClick={() => { g.marcarVisto(); setHoja(true) }} />
  const common = (items || []).filter((i) => ctx.items.some((m) => m.kind === i.kind && m.title.toLowerCase() === i.title.toLowerCase())).length
  const [quitando, setQuitando] = useState(false)
  const amigosIds = useAmigosDe(initial.id, canSee)
  async function ask() {
    const { error } = await sb.from('friendships').insert({ requester: ctx.uid, addressee: person.id })
    if (error) return ctx.say(error.code === '23505' ? 'Ya hay una solicitud entre ustedes' : 'No se pudo mandar')
    avisarSolicitud(person.id)
    ctx.say(`Le mandaste solicitud a ${person.name}`); ctx.reload()
  }
  async function accept() { await sb.from('friendships').update({ status: 'accepted' }).eq('id', rel.id); ctx.say('¡Ahora son amigos!'); ctx.reload() }
  const action = isFriend ? null
    : !rel ? <button className="btn" onClick={ask}>Sumar a {person.name}</button>
    : rel.addressee === ctx.uid ? <button className="btn" onClick={accept}>Aceptar solicitud</button>
    : <button className="btn white" disabled>Solicitud enviada</button>
  return (
    <div {...swipe}>
      <Back onBack={ctx.back} title="" right={<span className="row" style={{ gap: 10 }}>{isFriend && <button className="linkbtn" style={{ fontWeight: 300, fontSize: 13 }} onClick={() => setQuitando(true)}>Dejar de ser amigos</button>}<MasMenu ctx={ctx} person={person} kind="persona" onDone={ctx.back} /></span>} />
      <div className="row pad" style={{ gap: 14, paddingBottom: 6 }}>
        <Avatar p={person} s={70} />
        <div><div className="h" style={{ fontSize: 28 }}>La <span className="teca">teca</span> de {person.name}</div>
          <div className="light" style={{ marginTop: 6 }}>@{person.username}{canSee && items ? ` · ${common} en común` : ''}</div>
          {canSee && items && <div style={{ marginTop: 4, fontSize: 13, fontWeight: 800 }}>{countsText(viewItems)}</div>}
          {canSee && amigosIds && amigosIds.length > 0 && <button className="linkbtn" style={{ marginTop: 4, fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 5 }} onClick={() => ctx.go('amigos', { person })}><Icon n="friends" s={16} w={2} />{amigosIds.length === 1 ? '1 amigo' : `${amigosIds.length} amigos`}</button>}
        </div>
      </div>
      {BIO_ON && person.bio && <p className="pad body" style={{ margin: '4px 0 0', fontSize: 15, lineHeight: 1.4 }}>{person.bio}</p>}
      {action && <div className="pad" style={{ marginTop: 10 }}>{action}</div>}
      {quitando && <QuitarAmigo ctx={ctx} person={person} onClose={() => setQuitando(false)} onDone={ctx.back} />}
      {canSee ? (<>
        <TecaTabs kind={kind} setKind={setKind} />
        {items && <YearChips years={years} yr={yrV} setYr={setYr} />}
        {items && (items.some((i) => i.kind === kind) ? <BrowseBar b={b} kind={kind} extra={marcador} /> : <div className="row" style={{ padding: '16px 20px 0', justifyContent: 'flex-end' }}>{marcador}</div>)}
        {hoja && <GuardadosAmigoSheet ctx={ctx} person={person} data={g.data} kind={kind} onClose={() => setHoja(false)} />}
        <div style={{ height: 24 }} />
        {items && b.view === 'list' && <ListView items={b.shown} kind={kind} onOpen={(it, list) => ctx.openSheet({ t: 'detail', it, list })} empty="No hay nada con esa búsqueda." />}
        {items && b.view !== 'list' && <Shelf packed={b.active} entries={buildEntries(viewItems, decos.filter((d) => (d.year || cur) === yrV), kind).filter((e) => !b.active || (e.type === 'item' && b.match(e.ref)))} kind={kind} width={w} styleName={person.shelf_style} dust={dustInfo(person.last_visit).level} onOpen={(it, list) => ctx.openSheet({ t: 'detail', it, list })} />}
      </>) : (
        <div className="pad" style={{ marginTop: 24 }}>
          <div className="card" style={{ textAlign: 'center', padding: 24 }}>
            <div style={{ fontSize: 30 }}>🔒</div>
            <p className="body" style={{ marginTop: 8 }}>La teca de {person.name} es solo para sus amigos. {rel ? 'Cuando acepte tu solicitud vas a poder verla.' : 'Mandale solicitud para verla.'}</p>
          </div>
        </div>
      )}
    </div>
  )
}

// A dónde lleva un aviso automático según su URL (las opciones del panel: Mi teca, Amigos, Ranking, Mi perfil)
const destinoAviso = (url = '') =>
  /tab=rank/.test(url) ? 'rank' :
  /tab=friends/.test(url) ? 'friends' :
  /tab=me/.test(url) ? 'me' : 'lib'

export function Notifications({ ctx }) {
  async function accept(f) { await sb.from('friendships').update({ status: 'accepted' }).eq('id', f.id); ctx.say('¡Ahora son amigos!'); ctx.reload() }
  async function reject(f) { await sb.from('friendships').delete().eq('id', f.id); ctx.reload() }
  const refs = ctx.refs || []
  // Lima = todavía no lo viste (llegó después de tu última visita a Novedades)
  const sinVer = (x) => new Date(x.created_at).getTime() > (ctx.novedadesDesde || 0)
  // Abrir Novedades deja todo visto (el punto de la campana y de Amigos se apaga)
  useEffect(() => {
    if (!ctx.uid) return
    const now = new Date().toISOString()
    localStorage.setItem(`teca.novvistas.${ctx.uid}`, String(Date.now()))
    sb.from('profiles').update({ novedades_vistas: now }).eq('id', ctx.uid).then(({ error }) => {
      if (!error) ctx.setProfile?.((p) => (p ? { ...p, novedades_vistas: now } : p))
    })
  }, [ctx.uid])
  // Guardado recibido: abre la tarjeta del título en tu teca
  function openMine(itemId) {
    const it = ctx.items.find((x) => x.id === itemId)
    if (!it) return ctx.say('Ya no está en tu teca')
    ctx.openSheet({ t: 'detail', it })
  }
  // Una sola lista, de lo más nuevo a lo más viejo, sin importar el tipo (avisos, referidos, guardados)
  const filas = [
    ...(ctx.avisos || []).map((a) => ({ fecha: a.created_at, el: (
      <button key={'a' + a.id} className="listrow" onClick={() => { const d = destinoAviso(a.url); if (d === 'rank' && buscadorActivo(ctx.profile)) ctx.go('rank'); else ctx.tab(d) }} style={{ width: '100%', border: 0, borderBottom: '1px solid var(--line)', background: sinVer(a) ? 'var(--liml)' : '#fff', textAlign: 'left', cursor: 'pointer', color: 'inherit', font: 'inherit' }}>
        <span style={{ flex: 'none', width: 42, height: 42, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 20, background: a.tipo === 'sube' ? 'var(--lim)' : 'var(--cell)' }}>{a.tipo === 'sube' ? '🏆' : a.tipo === 'pendiente' ? '🎬' : '👀'}</span>
        <div style={{ flex: 1, fontWeight: 300, fontSize: 14 }}><b style={{ fontWeight: 800 }}>{a.title}</b><div style={{ marginTop: 2 }}>{a.body}</div><div className="light" style={{ marginTop: 4 }}>{timeAgo(a.created_at)}</div></div>
      </button>) })),
    ...refs.map((r) => { const p = ctx.people[r.new_user]; return { fecha: r.created_at, el: (
      <button key={'r' + r.new_user} className="listrow" disabled={!p} onClick={() => p && ctx.go('friend', { person: p })} style={{ width: '100%', border: 0, borderBottom: '1px solid var(--line)', background: sinVer(r) ? 'var(--liml)' : '#fff', textAlign: 'left', cursor: p ? 'pointer' : 'default', color: 'inherit', font: 'inherit' }}>
        <Avatar p={p} s={42} /><div style={{ flex: 1, fontWeight: 300, fontSize: 14 }}><b style={{ fontWeight: 800 }}>{p?.name || 'Alguien'}</b> se sumó con tu link<div className="light" style={{ marginTop: 4 }}>{r.rewarded ? `ganaste 30 tecoins · ${timeAgo(r.created_at)}` : 'cuando cargue su primer título ganás 30'}</div></div>
        {r.rewarded && <span className="row" style={{ gap: 4, fontWeight: 800 }}>+30 <Coin s={16} /></span>}
      </button>) } }),
    ...(ctx.saveRewards || []).map((r) => { const p = ctx.people[r.saver_id]; return { fecha: r.created_at, el: (
      <button key={'s' + r.id} className="listrow" onClick={() => openMine(r.item_id)} style={{ width: '100%', border: 0, borderBottom: '1px solid var(--line)', background: sinVer(r) ? 'var(--liml)' : '#fff', textAlign: 'left', cursor: 'pointer', color: 'inherit', font: 'inherit' }}>
        <span onClick={(e) => { if (!p) return; e.stopPropagation(); ctx.go('friend', { person: p }) }} style={{ cursor: 'pointer' }}><Avatar p={p} s={42} /></span>
        <div style={{ flex: 1, fontWeight: 300, fontSize: 14 }}><b style={{ fontWeight: 800 }}>{p?.name || 'Alguien'}</b> guardó <b style={{ fontWeight: 800 }}>{r.title}</b> de tu {KINDS[r.kind]?.teca || ''}teca<div className="light" style={{ marginTop: 4 }}>ganaste 2 tecoins · {timeAgo(r.created_at)}</div></div>
        <span className="row" style={{ gap: 4, fontWeight: 800 }}>+2 <Coin s={16} /></span>
      </button>) } }),
    // Lo que ya respondiste queda como una fila más, en su lugar por fecha
    ...(ctx.avisosTeca || []).filter((a) => a.leido).map((a) => ({ fecha: a.created_at, el: (
      <div key={'t' + a.id} className="listrow" style={{ background: '#fff' }}>
        <div style={{ flex: 1, fontWeight: 300, fontSize: 14 }}><b style={{ fontWeight: 800 }}>Aviso de teca</b><div style={{ marginTop: 3 }}>{a.texto}</div><div className="light" style={{ marginTop: 4 }}>{timeAgo(a.created_at)}</div></div>
      </div>) })),
    ...(ctx.friendships || []).filter((f) => f.status === 'accepted' && f.addressee === ctx.uid && Date.now() - new Date(f.created_at).getTime() < 30 * 864e5).map((f) => { const p = ctx.people[f.requester]; return { fecha: f.created_at, el: (
      <button key={'f' + f.id} className="listrow" disabled={!p} onClick={() => p && ctx.go('friend', { person: p })} style={{ width: '100%', border: 0, borderBottom: '1px solid var(--line)', background: '#fff', textAlign: 'left', cursor: p ? 'pointer' : 'default', color: 'inherit', font: 'inherit' }}>
        <Avatar p={p} s={42} /><div style={{ flex: 1, fontWeight: 300, fontSize: 14 }}><b style={{ fontWeight: 800 }}>{p?.name || 'Alguien'}</b> y vos ya son amigos<div className="light" style={{ marginTop: 4 }}>{timeAgo(f.created_at)}</div></div>
      </button>) } }),
  ].sort((a, b) => new Date(b.fecha || 0).getTime() - new Date(a.fecha || 0).getTime())
  return (
    <div>
      <Back onBack={ctx.back} title="Novedades" />
      {(ctx.avisosTeca || []).filter((a) => !a.leido).map((a) => (
        <div key={a.id} className="listrow" style={{ background: 'var(--cell)' }}>
          <div style={{ flex: 1, fontWeight: 300, fontSize: 14 }}><b style={{ fontWeight: 800 }}>Aviso de teca</b><div style={{ marginTop: 3 }}>{a.texto}</div></div>
          <button className="chip lim" onClick={() => { sb.from('avisos_usuario').update({ leido: true }).eq('id', a.id).then(({ error }) => { if (!error) ctx.setAvisosTeca?.((xs) => xs.map((x) => (x.id === a.id ? { ...x, leido: true } : x))) }) }}>Entendido</button>
        </div>
      ))}
      {ctx.incoming.map((f) => { const p = ctx.people[f.requester]; return (
        <div key={f.id} className="listrow" style={{ background: 'var(--cell)' }}>
          <Avatar p={p} s={42} /><div style={{ flex: 1, fontWeight: 300, fontSize: 14 }}><b style={{ fontWeight: 800 }}>{p?.name}</b> quiere ser tu amigo<div className="light" style={{ marginTop: 4 }}>{timeAgo(f.created_at)}</div></div>
          <button className="chip lim" onClick={() => accept(f)}>aceptar</button><button className="linkbtn" style={{ fontWeight: 300, fontSize: 13 }} onClick={() => reject(f)}>no</button>
        </div>) })}
      {filas.map((f) => f.el)}
      {!ctx.incoming.length && !(ctx.avisosTeca || []).some((a) => !a.leido) && !filas.length && <p className="pad body muted">No hay novedades por ahora.</p>}
    </div>
  )
}
