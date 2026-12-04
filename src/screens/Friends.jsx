import { BIO_ON } from '../flags.js'
import { YearChips, countsText, inYear, yearOf } from '../years.jsx'
import { BrowseBar, ListView, useBrowse, firstTeca } from '../browse.jsx'
import { useEffect, useState } from 'react'
import { sb } from '../supabase.js'
import { Avatar, Back, Coin, Cover, Icon, Sheet, Stars, Teca, useWidth } from '../ui.jsx'
import { Shelf, buildEntries } from '../shelf.jsx'
import { KINDS, timeAgo, dustInfo } from '../lib.js'
import { TopBar, TecaTabs, useSwipe } from './Home.jsx'
import { Review } from './Detail.jsx'
import { toggleSave } from '../save.js'
import { useImpression } from '../track.js'
import { BotonGuardadosAmigo, GuardadosAmigoSheet, Marcador, RoundBtn, useGuardadosAmigo } from '../guardados.jsx'
import { DesafioCard } from './Desafio.jsx'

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
    ctx.say(`Le mandaste solicitud a ${p.name}`); ctx.reload()
  }
  return (
    <>
      <input className="input" autoFocus={autoFocus} value={q} onChange={(e) => setQ(e.target.value)} placeholder={placeholder} autoCapitalize="none" />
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
      <div style={{ marginTop: 14 }}><PeopleSearch ctx={ctx} q={q} setQ={setQ} autoFocus /></div>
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
      <div style={{ marginTop: 14 }}><input className="input" autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nombre o @usuario" autoCapitalize="none" /></div>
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

export function Friends({ ctx }) {
  useImpression('conecta', ctx.uid)
  const [adding, setAdding] = useState(false)
  const [buscando, setBuscando] = useState(false)
  const [filter, setFilter] = useState('all')
  const week = Date.now() - 7 * 864e5
  const posts = ctx.feed.filter((i) => filter === 'all' ? true : filter === 'week' ? new Date(i.created_at).getTime() > week : i.kind === filter)
  const lastSeen = Number(localStorage.getItem('teca.feedseen') || 0)
  useEffect(() => () => { localStorage.setItem('teca.feedseen', Date.now()) }, [])
  return (
    <div>
      <TopBar title="Conecta" ctx={ctx} coins={false} />
      <DesafioCard ctx={ctx} />
      <div className="pad" style={{ paddingTop: ctx.desafio ? 24 : 16 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 className="h" style={{ fontSize: 20 }}>Amigos</h2>
          <div className="row" style={{ gap: 8 }}>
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
      <button className="row" aria-label={`Ver la teca de ${p?.name}`} onClick={() => p && ctx.go('friend', { person: p })} style={{ gap: 9, border: 0, background: 'none', padding: 0, textAlign: 'left', color: 'inherit', cursor: 'pointer' }}><Avatar p={p} s={30} /><div style={{ fontSize: 14, fontWeight: 800, letterSpacing: '-0.02em' }}>{p?.name} <span style={{ fontWeight: 300 }}>{it.kind === 'book' ? 'leyó' : 'vio'} · {timeAgo(it.created_at)}</span></div></button>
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
          <RoundBtn label="Ya lo terminé" onClick={() => ctx.openSheet({ t: 'add', prefill: it })} s={38}><Icon n="dtick" s={20} w={2} /></RoundBtn>
        </>}
      </div>
      {isNew && <span style={{ position: 'absolute', right: 14, top: 12 }}><svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"><circle cx="12" cy="12" r="11" fill="#E6F04A" stroke="#141210" strokeWidth="1.5" /><path d="M12 5.8v12.4M6.6 8.9l10.8 6.2M6.6 15.1l10.8-6.2" stroke="#141210" strokeWidth="2" strokeLinecap="round" /></svg></span>}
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
  async function unfriend() {
    if (!confirm(`¿Dejar de ser amigo de ${person.name}?`)) return
    if (rel) await sb.from('friendships').delete().eq('id', rel.id)
    ctx.reload(); ctx.back()
  }
  async function ask() {
    const { error } = await sb.from('friendships').insert({ requester: ctx.uid, addressee: person.id })
    if (error) return ctx.say(error.code === '23505' ? 'Ya hay una solicitud entre ustedes' : 'No se pudo mandar')
    ctx.say(`Le mandaste solicitud a ${person.name}`); ctx.reload()
  }
  async function accept() { await sb.from('friendships').update({ status: 'accepted' }).eq('id', rel.id); ctx.say('¡Ahora son amigos!'); ctx.reload() }
  const action = isFriend ? null
    : !rel ? <button className="btn" onClick={ask}>Sumar a {person.name}</button>
    : rel.addressee === ctx.uid ? <button className="btn" onClick={accept}>Aceptar solicitud</button>
    : <button className="btn white" disabled>Solicitud enviada</button>
  return (
    <div {...swipe}>
      <Back onBack={ctx.back} title="" right={isFriend && <button className="linkbtn" style={{ fontWeight: 300, fontSize: 13 }} onClick={unfriend}>Dejar de seguir</button>} />
      <div className="row pad" style={{ gap: 14, paddingBottom: 6 }}>
        <Avatar p={person} s={70} />
        <div><div className="h" style={{ fontSize: 28 }}>La <span className="teca">teca</span> de {person.name}</div>
          <div className="light" style={{ marginTop: 6 }}>@{person.username}{canSee && items ? ` · ${common} en común` : ''}</div>
          {canSee && items && <div style={{ marginTop: 4, fontSize: 13, fontWeight: 800 }}>{countsText(viewItems)}</div>}
        </div>
      </div>
      {BIO_ON && person.bio && <p className="pad body" style={{ margin: '4px 0 0', fontSize: 15, lineHeight: 1.4 }}>{person.bio}</p>}
      {action && <div className="pad" style={{ marginTop: 10 }}>{action}</div>}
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
  const recent = ctx.feed.slice(0, 15)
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
  return (
    <div>
      <Back onBack={ctx.back} title="Novedades" />
      {ctx.incoming.map((f) => { const p = ctx.people[f.requester]; return (
        <div key={f.id} className="listrow" style={{ background: 'var(--cell)' }}>
          <Avatar p={p} s={42} /><div style={{ flex: 1, fontWeight: 300, fontSize: 14 }}><b style={{ fontWeight: 800 }}>{p?.name}</b> quiere ser tu amigo<div className="light" style={{ marginTop: 4 }}>{timeAgo(f.created_at)}</div></div>
          <button className="chip lim" onClick={() => accept(f)}>aceptar</button><button className="linkbtn" style={{ fontWeight: 300, fontSize: 13 }} onClick={() => reject(f)}>no</button>
        </div>) })}
      {(ctx.avisos || []).map((a) => (
        <button key={'a' + a.id} className="listrow" onClick={() => ctx.tab(destinoAviso(a.url))} style={{ width: '100%', border: 0, borderBottom: '1px solid var(--line)', background: sinVer(a) ? 'var(--liml)' : '#fff', textAlign: 'left', cursor: 'pointer', color: 'inherit', font: 'inherit' }}>
          <span style={{ flex: 'none', width: 42, height: 42, borderRadius: '50%', display: 'grid', placeItems: 'center', fontSize: 20, background: a.tipo === 'sube' ? 'var(--lim)' : 'var(--cell)' }}>{a.tipo === 'sube' ? '🏆' : '👀'}</span>
          <div style={{ flex: 1, fontWeight: 300, fontSize: 14 }}><b style={{ fontWeight: 800 }}>{a.title}</b><div style={{ marginTop: 2 }}>{a.body}</div><div className="light" style={{ marginTop: 4 }}>{timeAgo(a.created_at)}</div></div>
        </button>))}
      {refs.map((r) => { const p = ctx.people[r.new_user]; return (
        <button key={r.new_user} className="listrow" disabled={!p} onClick={() => p && ctx.go('friend', { person: p })} style={{ width: '100%', border: 0, borderBottom: '1px solid var(--line)', background: sinVer(r) ? 'var(--liml)' : '#fff', textAlign: 'left', cursor: p ? 'pointer' : 'default', color: 'inherit', font: 'inherit' }}>
          <Avatar p={p} s={42} /><div style={{ flex: 1, fontWeight: 300, fontSize: 14 }}><b style={{ fontWeight: 800 }}>{p?.name || 'Alguien'}</b> se sumó con tu link<div className="light" style={{ marginTop: 4 }}>{r.rewarded ? `ganaste 30 tecoins · ${timeAgo(r.created_at)}` : 'cuando cargue su primer título ganás 30'}</div></div>
          {r.rewarded && <span className="row" style={{ gap: 4, fontWeight: 800 }}>+30 <Coin s={16} /></span>}
        </button>) })}
      {(ctx.saveRewards || []).map((r) => { const p = ctx.people[r.saver_id]; return (
        <button key={'s' + r.id} className="listrow" onClick={() => openMine(r.item_id)} style={{ width: '100%', border: 0, borderBottom: '1px solid var(--line)', background: sinVer(r) ? 'var(--liml)' : '#fff', textAlign: 'left', cursor: 'pointer', color: 'inherit', font: 'inherit' }}>
          <span onClick={(e) => { if (!p) return; e.stopPropagation(); ctx.go('friend', { person: p }) }} style={{ cursor: 'pointer' }}><Avatar p={p} s={42} /></span>
          <div style={{ flex: 1, fontWeight: 300, fontSize: 14 }}><b style={{ fontWeight: 800 }}>{p?.name || 'Alguien'}</b> guardó <b style={{ fontWeight: 800 }}>{r.title}</b> de tu {KINDS[r.kind]?.teca || ''}teca<div className="light" style={{ marginTop: 4 }}>ganaste 2 tecoins · {timeAgo(r.created_at)}</div></div>
          <span className="row" style={{ gap: 4, fontWeight: 800 }}>+2 <Coin s={16} /></span>
        </button>) })}
      {recent.map((it) => { const p = ctx.people[it.user_id]; return (
        <button key={it.id} className="listrow" style={{ width: '100%', border: 0, borderBottom: '1px solid var(--line)', background: 'none', textAlign: 'left' }} onClick={() => ctx.openSheet({ t: 'detail', it })}>
          <span onClick={(e) => { if (!p) return; e.stopPropagation(); ctx.go('friend', { person: p }) }}><Avatar p={p} s={42} /></span><div style={{ flex: 1, fontWeight: 300, fontSize: 14 }}><b style={{ fontWeight: 800 }}>{p?.name}</b> sumó <b style={{ fontWeight: 800 }}>{it.title}</b> a su {KINDS[it.kind].teca}teca<div className="light" style={{ marginTop: 4 }}>{timeAgo(it.created_at)}</div></div>
        </button>) })}
      {!ctx.incoming.length && !recent.length && !refs.length && !(ctx.saveRewards || []).length && !(ctx.avisos || []).length && <p className="pad body muted">No hay novedades por ahora.</p>}
    </div>
  )
}
