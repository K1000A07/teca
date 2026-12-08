import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { sb } from '../supabase.js'
import { Back, Coin, CoinPill, Icon, Sheet } from '../ui.jsx'
import { DECOS, DECO_CATS, shopCats, defaultCat, DecoArt, GiftIcon, isGift, placeable, decoName, decoSize, takesPhoto, takesText } from '../decos.jsx'
import { shrinkImage } from './Auth.jsx'
import { buzz, confetti } from '../fx.js'

// Acciones del modo acomodar y de la tienda
// Si falta correr un SQL en Supabase, la base no conoce las columnas nuevas
const dbMsg = (e, fallback) => (e && (e.code === '42703' || e.code === 'PGRST204' || /column/i.test(e.message || '')) ? 'No se guardó: falta actualizar la base de datos' : fallback)

export function useArrange(ctx, yearView = null) {
  const { uid, items, setItems, decos, setDecos, say } = ctx
  const yearNow = () => yearView || new Date().getFullYear()
  // Deshacer: antes de cada cambio se guarda cómo estaban las cosas que toca (hasta 20 pasos)
  const hist = useRef([])
  const [pasos, setPasos] = useState(0)
  function remember(it = {}, de = {}) {
    const DEF = { stacked: false, lying: false, tilt: 0 }
    const pick = (x, keys) => Object.fromEntries(keys.map((k) => [k, x[k] ?? DEF[k] ?? null]))
    const prev = (xs, m) => Object.entries(m).map(([id, p]) => { const x = xs.find((y) => String(y.id) === String(id)); return x && [x.id, pick(x, Object.keys(p))] }).filter(Boolean)
    const step = { it: prev(items, it), de: prev(decos, de) }
    if (!step.it.length && !step.de.length) return
    hist.current = [...hist.current, step].slice(-20)
    setPasos(hist.current.length)
  }
  async function undo() {
    const step = hist.current[hist.current.length - 1]
    if (!step) return
    hist.current = hist.current.slice(0, -1)
    setPasos(hist.current.length)
    buzz(12)
    const it = Object.fromEntries(step.it), de = Object.fromEntries(step.de)
    setItems((xs) => xs.map((x) => (it[x.id] ? { ...x, ...it[x.id] } : x)))
    setDecos((xs) => xs.map((x) => (de[x.id] ? { ...x, ...de[x.id] } : x)))
    const res = await Promise.all([
      ...step.it.map(([id, p]) => sb.from('items').update(p).eq('id', id)),
      ...step.de.map(([id, p]) => sb.from('user_decos').update(p).eq('id', id)),
    ])
    if (res.some((r) => r.error)) say('No se pudo deshacer')
  }
  function clearHistory() { hist.current = []; setPasos(0) }
  async function reorder(eids) {
    const pos = Object.fromEntries(eids.map((e, i) => [e, (i + 1) * 10]))
    const itemUpd = items.filter((i) => pos['i:' + i.id] !== undefined && pos['i:' + i.id] !== i.position)
    const decoUpd = decos.filter((d) => pos['d:' + d.id] !== undefined && pos['d:' + d.id] !== d.position)
    remember(Object.fromEntries(itemUpd.map((i) => [i.id, { position: 1 }])), Object.fromEntries(decoUpd.map((d) => [d.id, { position: 1 }])))
    setItems((xs) => xs.map((x) => (pos['i:' + x.id] !== undefined ? { ...x, position: pos['i:' + x.id] } : x)))
    setDecos((xs) => xs.map((x) => (pos['d:' + x.id] !== undefined ? { ...x, position: pos['d:' + x.id] } : x)))
    const res = await Promise.all([
      ...itemUpd.map((i) => sb.from('items').update({ position: pos['i:' + i.id] }).eq('id', i.id)),
      ...decoUpd.map((d) => sb.from('user_decos').update({ position: pos['d:' + d.id] }).eq('id', d.id)),
    ])
    if (res.some((r) => r.error)) say('No se pudo guardar el orden')
  }
  async function orient(it, o) {
    const patch = o === 'up' ? { lying: false, tilt: 0 } : o === 'lie' ? { lying: true, tilt: 0 } : { lying: false, tilt: it.tilt ? -it.tilt : 7 }
    remember({ [it.id]: patch })
    setItems((xs) => xs.map((x) => (x.id === it.id ? { ...x, ...patch } : x)))
    const { error } = await sb.from('items').update(patch).eq('id', it.id)
    if (error) say('No se pudo guardar')
  }
  const maxPos = (kind) => Math.max(0, ...items.filter((i) => i.kind === kind).map((i) => i.position || 0), ...decos.filter((d) => d.teca === kind).map((d) => d.position || 0))
  async function place(d, kind) {
    const position = maxPos(kind) + 10
    const year = yearNow()
    remember({}, { [d.id]: { teca: 1, position, year, shelf_row: 1, shelf_x: 1, stacked: 1 } })
    setDecos((xs) => xs.map((x) => (x.id === d.id ? { ...x, teca: kind, position, year, shelf_row: null, shelf_x: null, stacked: false } : x)))
    const { error } = await sb.from('user_decos').update({ teca: kind, position, year, shelf_row: null, shelf_x: null, stacked: false }).eq('id', d.id)
    if (error) say(dbMsg(error, 'No se pudo guardar la deco'))
    else estrenar(d)
  }
  // Soltar una deco de la bandeja en un lugar del estante (row: estante, x: 0 a 1)
  async function placeAt(d, kind, row, x) {
    const position = maxPos(kind) + 10
    const patch = { teca: kind, position, year: yearNow(), shelf_row: row, shelf_x: x, stacked: false }
    remember({}, { [d.id]: patch })
    setDecos((xs) => xs.map((y) => (y.id === d.id ? { ...y, ...patch } : y)))
    const { error } = await sb.from('user_decos').update(patch).eq('id', d.id)
    if (error) say(dbMsg(error, 'No se pudo guardar la deco'))
    else estrenar(d)
  }
  // Las de regalo pierden el moñito la primera vez que se ponen en el estante
  async function estrenar(d) {
    if (!isGift(d.kind) || d.estrenada) return
    setDecos((xs) => xs.map((y) => (y.id === d.id ? { ...y, estrenada: true } : y)))
    await sb.from('user_decos').update({ estrenada: true }).eq('id', d.id)
  }
  async function unplace(d) {
    remember({}, { [d.id]: { teca: 1, position: 1, stacked: 1, shelf_row: 1, shelf_x: 1 } })
    setDecos((xs) => xs.map((x) => (x.id === d.id ? { ...x, teca: null, position: null, stacked: false, shelf_row: null, shelf_x: null } : x)))
    await sb.from('user_decos').update({ teca: null, position: null, stacked: false, shelf_row: null, shelf_x: null }).eq('id', d.id)
  }
  async function buy(kind, placeIn) {
    const { data, error } = await sb.rpc('buy_deco', { p_kind: kind })
    if (error) { say(error.message.includes('alcanzan') ? 'No te alcanzan los tecoins' : error.message.includes('Ya tenés') ? 'Ya tenés ese estante' : error.message.includes('Navidad') ? 'Las decos de Navidad ya no se canjean' : error.message.includes('no existe') ? 'No se guardó: falta actualizar la base de datos' : 'No se pudo canjear'); return null }
    setDecos((xs) => [...xs, data])
    if (DECOS[kind].shelf) await setStyle(DECOS[kind].shelf)
    else if (placeIn) await place(data, placeIn)
    say(`¡Canjeaste ${decoName(kind)}!`)
    return data
  }
  async function setStyle(style) {
    const { data } = await sb.from('profiles').update({ shelf_style: style }).eq('id', uid).select().single()
    if (data) ctx.setProfile(data)
  }
  async function setPhoto(d, file) {
    try {
      const blob = await shrinkImage(file, 500)
      const path = `${uid}/deco-${d.id}-${Date.now()}.jpg`
      const { error } = await sb.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg', upsert: true })
      if (error) throw error
      const url = sb.storage.from('avatars').getPublicUrl(path).data.publicUrl
      remember({}, { [d.id]: { photo_url: url } })
      setDecos((xs) => xs.map((x) => (x.id === d.id ? { ...x, photo_url: url } : x)))
      await sb.from('user_decos').update({ photo_url: url }).eq('id', d.id)
    } catch { say('No se pudo subir la foto') }
  }
  async function patchDeco(d, patch) {
    remember({}, { [d.id]: patch })
    setDecos((xs) => xs.map((x) => (x.id === d.id ? { ...x, ...patch } : x)))
    const { error } = await sb.from('user_decos').update(patch).eq('id', d.id)
    if (error) say(dbMsg(error, 'No se pudo guardar'))
  }
  const stack = (d, on) => patchDeco(d, on ? { stacked: true } : { stacked: false, shelf_row: null, shelf_x: null })
  // Mover cosas a un lugar libre del estante (ups: [{ eid, row, x, stacked?, position? }])
  async function move(ups) {
    const it = {}, de = {}
    for (const u of ups) {
      const patch = { shelf_row: u.row, shelf_x: u.x }
      if (u.stacked !== undefined) patch.stacked = u.stacked
      if (u.position !== undefined && u.position !== null) patch.position = u.position
      if (u.eid.startsWith('i:')) it[u.eid.slice(2)] = patch; else de[u.eid.slice(2)] = patch
    }
    remember(it, de)
    setItems((xs) => xs.map((x) => (it[x.id] ? { ...x, ...it[x.id] } : x)))
    setDecos((xs) => xs.map((x) => (de[x.id] ? { ...x, ...de[x.id] } : x)))
    const res = await Promise.all([
      ...Object.entries(it).map(([id, p]) => sb.from('items').update(p).eq('id', id)),
      ...Object.entries(de).map(([id, p]) => sb.from('user_decos').update(p).eq('id', id)),
    ])
    const err = res.find((r) => r.error)?.error
    if (err) say(dbMsg(err, 'No se pudo guardar dónde va'))
  }
  function writeSign(d) {
    const cur = (d.text || 'HOY\nVEMOS\nUNA PELI').split('\n').join(' / ')
    const t = prompt('¿Qué dice tu cartelera? Separá los renglones con /  (hasta 4)', cur)
    if (t == null) return
    const text = t.split('/').map((x) => x.trim().toUpperCase().slice(0, 14)).filter(Boolean).slice(0, 4).join('\n')
    patchDeco(d, { text: text || null })
  }
  return { reorder, orient, place, placeAt, unplace, buy, setStyle, setPhoto, stack, writeSign, move, undo, canUndo: pasos > 0, clearHistory }
}

function PriceChip({ n, state }) {
  if (state === 'own') return <span style={{ fontWeight: 300, fontSize: 10.5 }}>en uso</span>
  return <span style={{ display: 'inline-flex', alignItems: 'center', gap: 3, background: state === 'can' ? 'var(--lim)' : '#fff', borderRadius: 99, padding: '2px 7px 2px 3px', fontWeight: 800, fontSize: 11, boxShadow: 'inset 0 0 0 1.2px var(--ink)', opacity: state === 'lock' ? .55 : 1 }}><Coin s={13} />{n}</span>
}

export function CatChips({ cat, setCat, dark }) {
  const ref = useRef()
  // Si la categoría cambia deslizando, el chip elegido se trae a la vista
  useEffect(() => { ref.current?.querySelector('.chip.on')?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' }) }, [cat])
  return (
    <div ref={ref} className="row" style={{ gap: 6, overflowX: 'auto', scrollbarWidth: 'none', paddingBottom: 2, paddingTop: 8, marginTop: -8 }}>
      {shopCats().map((c) => <button key={c.key} className={`chip ${cat === c.key ? 'on' : ''}`} style={{ position: 'relative', flex: 'none', padding: '5px 11px', fontSize: 12.5, marginRight: c.key === 'navidad' ? 10 : 0 }} onClick={() => setCat(c.key)}>{c.name}{c.key === 'navidad' && <NuevoCinta />}</button>)}
    </div>
  )
}

// Cinta lima "NUEVO" apoyada sobre la esquina de la pestaña Navidad (bien encima, así no choca con la fila de arriba)
function NuevoCinta() {
  return <span aria-hidden="true" style={{ position: 'absolute', right: -6, top: -7, padding: '2px 6px', background: 'var(--lim)', color: 'var(--ink)', transform: 'rotate(11deg)', fontSize: 8.5, fontWeight: 800, letterSpacing: '.16em', textTransform: 'uppercase', lineHeight: 1.2 }}>Nuevo</span>
}

// Hoja para confirmar un canje. Es la misma en la tienda y en el modo acomodar.
function BuySheet({ ctx, k, onClose, onBuy }) {
  const c = DECOS[k]
  const left = ctx.coins - c.price
  return createPortal(
    <Sheet onClose={onClose}>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center' }}>
        <div style={{ width: 150, height: 150, borderRadius: 28, background: 'var(--cell)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', paddingBottom: 18 }}><DecoArt d={{ kind: k }} s={1.6} fit={110} /></div>
        <h2 className="h" style={{ fontSize: 30, marginTop: 18 }}>{c.name}</h2>
        <div className="row" style={{ gap: 6, marginTop: 10, fontWeight: 800, fontSize: 17 }}><Coin s={20} />{c.price}</div>
        <p className="body" style={{ fontSize: 14, marginTop: 8 }}>Te quedan {left} tecoins</p>
      </div>
      <button className="btn" style={{ marginTop: 22 }} onClick={onBuy}>Canjear</button>
      <button className="linkbtn" style={{ display: 'block', margin: '16px auto 0', textDecoration: 'none', fontWeight: 300 }} onClick={onClose}>Ahora no</button>
    </Sheet>,
    document.body,
  )
}

export function ShopTiles({ ctx, actions, kind, cat }) {
  const style = ctx.profile.shelf_style || 'madera'
  const owned = (k) => ctx.decos.some((d) => d.kind === k)
  const kinds = DECO_CATS.find((c) => c.key === cat)?.kinds || []
  const [ask, setAsk] = useState(null)
  return (<>
    {ask && <BuySheet ctx={ctx} k={ask} onClose={() => setAsk(null)} onBuy={async () => { setAsk(null); const ok = await actions.buy(ask, kind); if (ok) { buzz(25); confetti() } }} />}
    {kinds.map((k) => {
      const c = DECOS[k]
      const isShelf = !!c.shelf
      const has = isShelf && owned(k)
      const inUse = isShelf && style === c.shelf
      const can = ctx.coins >= c.price
      return (
        <button key={k} className="tile" onClick={async () => {
          if (isShelf && has) return actions.setStyle(inUse ? 'madera' : c.shelf)
          if (!can) return ctx.say(`Te faltan ${c.price - ctx.coins} tecoins`)
          setAsk(k)
        }}>
          <span className="box" style={{ opacity: !has && !can ? .5 : 1 }}><DecoArt d={{ kind: k }} s={.9} fit={58} /></span>
          <span className="lbl">{c.name}</span>
          {isShelf && has ? <span style={{ fontWeight: 800, fontSize: 10.5 }}>{inUse ? '✓ en uso' : 'usar'}</span> : <PriceChip n={c.price} state={can ? 'can' : 'lock'} />}
        </button>
      )
    })}
  </>)
}

// Arrastrar una deco desde la bandeja y soltarla en el estante.
// Para los costados la bandeja se desliza; hacia arriba se agarra la deco.
function useTrayDrag(onDrop) {
  const [ghost, setGhost] = useState(null)
  const dropped = useRef(0)
  function down(e, d) {
    if (e.button && e.button !== 0) return
    const x0 = e.clientX, y0 = e.clientY
    let on = false
    const move = (ev) => {
      const dx = ev.clientX - x0, dy = ev.clientY - y0
      if (!on) { if (Math.hypot(dx, dy) < 8) return; if (Math.abs(dx) > Math.abs(dy)) return end(); on = true; buzz(15) }
      ev.preventDefault()
      setGhost({ d, x: ev.clientX, y: ev.clientY })
    }
    const up = (ev) => {
      end()
      if (!on) return
      dropped.current = Date.now()
      setGhost(null)
      const rows = [...document.querySelectorAll('.case [data-row]')].map((el) => [+el.dataset.row, el.getBoundingClientRect()])
      const tray = document.querySelector('.tray')?.getBoundingClientRect()
      if (!rows.length || (tray && ev.clientY > tray.top)) return
      const py = ev.clientY
      const [row, r] = rows.find(([, b]) => py >= b.top - 10 && py <= b.bottom + 22) || rows.reduce((a, b) => (Math.abs(b[1].bottom - py) < Math.abs(a[1].bottom - py) ? b : a))
      const w = decoSize(d.kind).w
      const x = Math.round(Math.min(1, Math.max(0, (ev.clientX - r.left - w / 2) / r.width)) * 10000) / 10000
      onDrop(d, row, x)
    }
    function end() { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up) }
    window.addEventListener('pointermove', move, { passive: false }); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up)
  }
  return { ghost, down, justDropped: () => Date.now() - dropped.current < 400 }
}

export function Tray({ ctx, actions, kind, onDone }) {
  // Desde la ventana de Navidad se abre directo en Canjear › Navidad (una vez)
  const [irNav] = useState(() => { const v = sessionStorage.getItem('teca.irNavidad'); sessionStorage.removeItem('teca.irNavidad'); return !!v })
  const [tab, setTab] = useState(irNav ? 1 : 0)
  const [cat, setCat] = useState(defaultCat)
  const fresh = (d) => isGift(d.kind) && !d.estrenada
  const loose = ctx.decos.filter((d) => placeable(d.kind) && !d.teca).sort((x, y) => fresh(y) - fresh(x))
  const gifts = loose.some(fresh)
  const drag = useTrayDrag((d, row, x) => actions.placeAt(d, kind, row, x))
  const trayRef = useRef()
  // La barra negra de opciones (Toolbar) se ubica justo arriba de la bandeja, mida lo que mida.
  useEffect(() => {
    const el = trayRef.current
    if (!el) return
    const root = document.documentElement
    const set = () => root.style.setProperty('--tray-h', el.offsetHeight + 'px')
    set()
    const ro = new ResizeObserver(set)
    ro.observe(el)
    return () => { ro.disconnect(); root.style.removeProperty('--tray-h') }
  }, [])
  return (
    <div className="tray" ref={trayRef}>
      <div className="between">
        <div className="row" style={{ gap: 6 }}>{['Tus decos', 'Canjear'].map((t, i) => <button key={t} className={`chip ${tab === i ? 'on' : ''}`} onClick={() => setTab(i)}>{t}</button>)}</div>
        <div className="row" style={{ gap: 6 }}><CoinPill n={ctx.coins} />{onDone && <button className="chip on" style={{ padding: '8px 16px', fontSize: 14 }} onClick={onDone}>Listo</button>}</div>
      </div>
      {tab === 1 && <div style={{ marginTop: 10 }}><CatChips cat={cat} setCat={setCat} /></div>}
      {tab === 0 && gifts && <div className="light row" style={{ gap: 6, marginTop: 12, color: 'var(--ink)', fontWeight: 800 }}><GiftIcon s={11} />Regalo teca</div>}
      {tab === 0 && !gifts && <div style={{ height: 8 }} />}
      <div className="row" style={{ gap: 10, marginTop: 4, paddingTop: 8, overflowX: 'auto', alignItems: 'flex-start', paddingBottom: 2 }}>
        {tab === 0 ? (loose.length ? loose.map((d) => (
          <button key={d.id} className="tile" onPointerDown={(e) => drag.down(e, d)} onClick={() => !drag.justDropped() && actions.place(d, kind)} style={{ touchAction: 'pan-x', opacity: drag.ghost?.d.id === d.id ? .35 : 1 }}>
            <span className="box" style={{ position: 'relative', ...(fresh(d) ? { boxShadow: 'inset 0 0 0 2px var(--ink)' } : {}) }}><DecoArt d={d} fit={58} />{fresh(d) && <GiftBadge />}</span><span className="lbl">{decoName(d.kind)}</span>
          </button>
        )) : <p className="body" style={{ fontSize: 13.5, margin: '6px 0 14px' }}>{ctx.decos.some((d) => placeable(d.kind)) ? 'Todas tus decos ya están en algún estante.' : 'Todavía no tenés decoraciones. Canjeá tus tecoins en la pestaña Canjear.'}</p>)
          : <ShopTiles ctx={ctx} actions={actions} kind={kind} cat={cat} />}
      </div>
      {drag.ghost && createPortal(<div aria-hidden="true" style={{ position: 'fixed', left: drag.ghost.x, top: drag.ghost.y, transform: 'translate(-50%, -100%) scale(1.06)', zIndex: 60, pointerEvents: 'none', filter: 'drop-shadow(0 14px 12px rgba(0,0,0,.35))' }}><DecoArt d={drag.ghost.d} /></div>, document.body)}
    </div>
  )
}

export function Toolbar({ ctx, actions, entry, onClose, onStack }) {
  const fileRef = useRef()
  if (!entry) return null
  const btn = (on, ic, label, onClick) => (
    <button onClick={onClick} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, minWidth: 66, padding: '8px 6px 7px', border: 0, borderRadius: 12, background: on ? 'var(--lim)' : 'transparent', color: on ? 'var(--ink)' : '#fff', fontWeight: 800, fontSize: 11.5 }}>{ic}{label}</button>
  )
  const shape = (r, w, h) => <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" style={{ fill: 'none', stroke: 'currentColor', strokeWidth: 1.9 }}><rect x={12 - w / 2} y={12 - h / 2} width={w} height={h} rx="1" transform={`rotate(${r} 12 12)`} /></svg>
  if (entry.type === 'item') {
    const it = entry.ref
    const o = it.lying ? 'lie' : it.tilt ? 'tilt' : 'up'
    return (
      <div className="row" style={{ position: 'fixed', left: '50%', transform: 'translateX(-50%)', bottom: 'calc(var(--tray-h, 250px) + 12px)', zIndex: 46, background: 'var(--ink)', borderRadius: 18, padding: 5, gap: 2, boxShadow: '0 14px 26px -10px rgba(0,0,0,.55)' }}>
        {btn(o === 'up', shape(0, 6, 18), 'parado', () => actions.orient(it, 'up'))}
        {btn(o === 'lie', shape(0, 18, 6), 'acostado', () => actions.orient(it, 'lie'))}
        {btn(o === 'tilt', shape(16, 6, 18), 'inclinado', () => actions.orient(it, 'tilt'))}
        {btn(false, <Icon n="x" s={20} />, 'listo', onClose)}
      </div>
    )
  }
  const d = entry.ref
  return (
    <div className="row" style={{ position: 'fixed', left: '50%', transform: 'translateX(-50%)', bottom: 'calc(var(--tray-h, 250px) + 12px)', zIndex: 46, background: 'var(--ink)', borderRadius: 18, padding: 5, gap: 2, boxShadow: '0 14px 26px -10px rgba(0,0,0,.55)' }}>
      {onStack && d.stacked && btn(!!d.stacked, <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" style={{ fill: 'none', stroke: 'currentColor', strokeWidth: 1.9 }}><rect x="4" y="15" width="16" height="4" rx="1" /><rect x="5" y="10" width="14" height="4" rx="1" /><path d="M12 2v6M9 5l3-3 3 3" /></svg>, 'bajar', () => onStack(d))}
      {takesText(d.kind) && btn(false, <span style={{ fontWeight: 800, fontSize: 15, lineHeight: '20px' }}>Aa</span>, 'escribir', () => actions.writeSign(d))}
      {takesPhoto(d.kind) && <>{btn(false, <Icon n="photo" s={20} />, d.photo_url ? 'cambiar foto' : 'poner foto', () => fileRef.current.click())}<input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => e.target.files?.[0] && actions.setPhoto(d, e.target.files[0])} /></>}
      {btn(false, <Icon n="x" s={20} />, 'sacar', () => { actions.unplace(d); onClose() })}
      {btn(false, <Icon n="check" s={20} />, 'listo', onClose)}
    </div>
  )
}

function GiftBadge() {
  return <span style={{ position: 'absolute', top: -7, right: -7, width: 22, height: 22, borderRadius: '50%', background: 'var(--lim)', boxShadow: 'inset 0 0 0 1.5px var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink)' }}><GiftIcon s={12} /></span>
}

// Tarjeta de la tienda con las decos de regalo teca (solo si las tiene)
// Se ve una sola vez: la primera vez que se abre la tienda teniendo las decos de regalo
const GIFT_SHOP_SEEN = 'regalo_tienda'
function GiftBanner({ ctx }) {
  const gifts = ctx.decos.filter((d) => isGift(d.kind))
  const seen = (ctx.profile.tour_seen || []).includes(GIFT_SHOP_SEEN)
  const [show] = useState(() => !seen)
  useEffect(() => {
    if (!gifts.length || seen) return
    const nuevo = [...(ctx.profile.tour_seen || []), GIFT_SHOP_SEEN]
    ctx.setProfile((p) => ({ ...p, tour_seen: nuevo }))
    sb.from('profiles').update({ tour_seen: nuevo }).eq('id', ctx.uid).then(() => {})
  }, [gifts.length])
  if (!gifts.length || !show) return null
  return (
    <button onClick={ctx.arrange} style={{ display: 'block', width: '100%', textAlign: 'left', marginTop: 16, border: 0, borderRadius: 20, background: 'var(--ink)', color: '#fff', padding: 16 }}>
      <span className="light row" style={{ gap: 6, color: 'var(--lim)', fontWeight: 800 }}><GiftIcon s={12} />Regalo teca</span>
      <span style={{ display: 'block', fontWeight: 800, fontSize: 20, letterSpacing: '-0.03em', lineHeight: 1.1, marginTop: 6 }}>Llegaste primero: estas tres ya son tuyas</span>
      <span className="row" style={{ gap: 8, marginTop: 12 }}>
        {gifts.map((d) => <span key={d.id} style={{ flex: 1, height: 74, borderRadius: 12, background: 'var(--cell)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><DecoArt d={d} fit={54} /></span>)}
      </span>
    </button>
  )
}

const SHOP_COPY = 'Cambiá tus tecoins por decos para tu estante y, próximamente, muchos beneficios más.'

export function Shop({ ctx }) {
  const actions = useArrange(ctx)
  const [cat, setCat] = useState(defaultCat)
  // Deslizar la grilla para los costados pasa a la categoría de al lado
  const t0 = useRef(null)
  const swipe = {
    start: (e) => { const t = e.touches[0]; t0.current = { x: t.clientX, y: t.clientY } },
    end: (e) => {
      const a = t0.current; t0.current = null; if (!a) return
      const t = e.changedTouches[0], dx = t.clientX - a.x, dy = t.clientY - a.y
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return
      const cats = shopCats()
      const i = cats.findIndex((c) => c.key === cat)
      const n = cats[Math.min(cats.length - 1, Math.max(0, i + (dx < 0 ? 1 : -1)))]
      if (n.key !== cat) { setCat(n.key); buzz(8) }
    },
  }
  return (
    <div style={{ background: 'var(--cell)', minHeight: '100dvh', marginBottom: -120, paddingBottom: 40 }}>
      <Back onBack={ctx.back} title="Canjear tecoins" right={<CoinPill n={ctx.coins} />} />
      <div className="pad">
        <h1 className="h" style={{ fontSize: 32 }}>Decorá tu teca</h1>
        <p className="body" style={{ marginTop: 8, fontSize: 14 }}>{SHOP_COPY}</p>
        <GiftBanner ctx={ctx} />
        <div style={{ marginTop: 18 }}><CatChips cat={cat} setCat={setCat} /></div>
        <div onTouchStart={swipe.start} onTouchEnd={swipe.end} style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 14, marginTop: 16, justifyItems: 'center', minHeight: 220, alignContent: 'start' }}><ShopTiles ctx={ctx} actions={actions} kind={null} cat={cat} /></div>
        {ctx.decos.some((d) => placeable(d.kind)) && <button className="btn" style={{ marginTop: 24 }} onClick={ctx.arrange}>Acomodar mi estante</button>}
      </div>
    </div>
  )
}
