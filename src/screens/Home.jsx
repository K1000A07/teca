import { useEffect, useRef, useState } from 'react'
import { CoinPill, Icon, Sheet, Teca, useWidth } from '../ui.jsx'
import { confetti } from '../fx.js'
import { Shelf, buildEntries } from '../shelf.jsx'
import { Tray, Toolbar, useArrange } from './Arrange.jsx'
import { isPlant, DecoArt } from '../decos.jsx'
import { BrowseBar, ListView, useBrowse } from '../browse.jsx'
import { YearChips, countsText, inYear, yearOf } from '../years.jsx'
import { GENRES, KINDS, KIND_ORDER, dustInfo, genreList, plantState } from '../lib.js'
import { sb } from '../supabase.js'
import { Coin } from '../ui.jsx'
import { pushSupported, enablePush } from '../push.js'
import { isStandalone, InstallCard } from './Tutorial.jsx'

export function TopBar({ title, ctx, coins = true, extra = null }) {
  return (
    <div className="top">
      <h1 className="h" style={{ fontSize: 34 }}>{title}</h1>
      <div className="row" style={{ gap: 8 }}>
        {coins && <span data-tour="coins" style={{ display: 'inline-flex', borderRadius: 99 }}><CoinPill n={ctx.coins} onClick={() => ctx.go('tecoins')} /></span>}
        {extra}
        <button className="iconbtn" aria-label="Novedades" onClick={() => ctx.go('news')}><Icon n="bell" s={19} />{ctx.hasNews && <span className="dot" />}</button>
      </div>
    </div>
  )
}

export function TecaTabs({ kind, setKind }) {
  return (<>
    <div className="seg" data-tour="tabs" style={{ margin: '8px 20px 0' }}>
      {KIND_ORDER.map((k) => <button key={k} className={k === kind ? 'on' : ''} onClick={() => setKind(k)}><Icon n={KINDS[k].icon} s={15} w={2} />{KINDS[k].plural}</button>)}
    </div>
    <div className="pagedots">{KIND_ORDER.map((k) => <span key={k} className={k === kind ? 'on' : ''} />)}</div>
  </>)
}

export function useSwipe(kind, setKind) {
  const start = useRef(null)
  return {
    onTouchStart: (e) => { start.current = [e.touches[0].clientX, e.touches[0].clientY] },
    onTouchEnd: (e) => {
      if (!start.current) return
      const dx = e.changedTouches[0].clientX - start.current[0], dy = e.changedTouches[0].clientY - start.current[1]
      start.current = null
      if (Math.abs(dx) < 60 || Math.abs(dy) > Math.abs(dx)) return
      const i = KIND_ORDER.indexOf(kind) + (dx < 0 ? 1 : -1)
      if (i >= 0 && i < 3) setKind(KIND_ORDER[i])
    },
  }
}

export function Home({ ctx }) {
  const w = useWidth()
  const kind = ctx.teca, setKind = ctx.setTeca
  const [editing, setEditing] = useState(false)
  const [sel, setSel] = useState(null)
  const cur = new Date().getFullYear()
  const [yr, setYr] = useState(cur)
  const yOf = (i) => yearOf(i, cur)
  // Años con títulos de este tipo (libros, pelis o series). Si el año elegido no tiene de este tipo, se muestra el más reciente que tenga.
  const years = [...new Set(ctx.items.filter((i) => i.kind === kind).map(yOf))].sort((a, b) => b - a)
  const yrV = years.includes(yr) || !years.length ? yr : years[0]
  const actions = useArrange(ctx, yrV)
  const yItems = ctx.items.filter((i) => inYear(i, yrV, cur))
  const mine = yItems.filter((i) => i.kind === kind)
  const b = useBrowse(yItems, kind)
  useEffect(() => { setYr(cur) }, [ctx.items.length])
  useEffect(() => { b.reset() }, [kind])
  useEffect(() => { if (ctx.arrangeReq) { setEditing(true); ctx.clearArrange() } }, [ctx.arrangeReq])
  useEffect(() => { if (editing) { setYr(cur); b.reset(); b.setView('shelf'); b.setOpen(false) } }, [editing])
  const yDecos = ctx.decos.filter((d) => (d.year || cur) === yrV)
  const allEntries = buildEntries(yItems, yDecos, kind)
  const entries = b.active && !editing ? allEntries.filter((e) => e.type === 'item' && b.match(e.ref)) : allEntries
  const swipe = useSwipe(kind, (k) => { if (cleaning) return; setSel(null); setKind(k) })
  useEffect(() => { ctx.setHideNav(editing); return () => ctx.setHideNav(false) }, [editing])
  const selIdx = entries.findIndex((e) => e.eid === sel)
  const selEntry = entries[selIdx]

  const stackSel = (d) => actions.stack(d, false)
  const done = () => { setEditing(false); setSel(null); actions.clearHistory() }
  useEffect(() => { if (editing) actions.clearHistory() }, [editing])
  const dust = dustInfo(ctx.profile.last_visit)
  const [cleaning, setCleaning] = useState(false)
  const [askPush, setAskPush] = useState(() => pushSupported() && Notification.permission === 'default' && (isStandalone() || /android/i.test(navigator.userAgent)) && !localStorage.getItem('teca.pushask') && false)
  async function turnOnPush() {
    localStorage.setItem('teca.pushask', '1'); setAskPush(false)
    try { if (await enablePush(ctx.uid)) ctx.say('¡Listo! Te vamos a avisar las novedades') } catch { ctx.say('No se pudieron activar los avisos') }
  }
  const [impecable, setImpecable] = useState(false)
  const [riego, setRiego] = useState(null)
  const thirsty = () => ctx.decos.filter((d) => d.teca === kind && isPlant(d.kind) && plantState(d.watered_at) !== 'ok')
  function startClean() { setCleaning(true) }
  async function cleaned() {
    const { error } = await sb.rpc('clean_shelf')
    setCleaning(false)
    if (error) return ctx.say('No se pudo limpiar')
    ctx.setProfile((p) => ({ ...p, last_visit: new Date().toISOString() }))
    setImpecable(true)
    const t = thirsty()
    if (t.length) setRiego(t[0].id)
  }
  function water(d) {
    if (plantState(d.watered_at) === 'ok') return ctx.say('Tu plantita está divina 🌿')
    setRiego(d.id)
  }
  async function regar(d) {
    if (ctx.coins < 10) { setRiego(null); return ctx.say('Regarla cuesta 10 tecoins y no te alcanzan') }
    const { error } = await sb.rpc('water_plant', { p_id: d.id })
    setRiego(null)
    if (error) return ctx.say(error.message.includes('alcanzan') ? 'Regarla cuesta 10 tecoins y no te alcanzan' : 'No se pudo regar')
    ctx.setSpent((x) => x + 10)
    ctx.setDecos((xs) => xs.map((x) => (x.id === d.id ? { ...x, watered_at: new Date().toISOString() } : x)))
    confetti()
    ctx.say('¡Regada! 💧')
  }
  const riegoD = riego && ctx.decos.find((d) => d.id === riego)
  const riegoSt = riegoD ? plantState(riegoD.watered_at) : 'ok'
  return (
    <div {...(editing ? {} : swipe)} style={{ paddingBottom: editing ? 320 : 0 }}>
      {editing ? (
        <div className="top"><h1 className="h" style={{ fontSize: 30 }}>Acomodando</h1>
          <button className="iconbtn" aria-label="Deshacer" disabled={!actions.canUndo} onClick={() => { setSel(null); actions.undo() }} style={{ opacity: actions.canUndo ? 1 : .3, transition: 'opacity .2s' }}><Icon n="undo" s={19} /></button>
        </div>
      ) : <TopBar title={<Teca pre={`Mi ${KINDS[kind].teca}`} />} ctx={ctx} />}
      <div className="pad" style={{ marginTop: 2, position: 'relative', zIndex: 5 }}>
        <div style={{ fontSize: 13, fontWeight: 800 }}>{editing ? 'Arrastrá a donde quieras' : ctx.items.length ? countsText(yItems) : 'Todavía está vacía'}</div>
      </div>
      {!editing && <YearChips years={years} yr={yrV} setYr={setYr} setSel={setSel} />}
      <TecaTabs kind={kind} setKind={(k) => { setSel(null); setKind(k) }} />
      {impecable && !editing && (
        <div className="row" style={{ margin: '12px 20px 0', padding: '10px 12px 10px 16px', background: '#141210', borderRadius: 16, gap: 10 }}>
          <div style={{ flex: 1, color: '#E6F04A', fontSize: 14, fontWeight: 800 }}>¡Quedó impecable! ✨</div>
          <button aria-label="Cerrar" onClick={() => setImpecable(false)} style={{ background: 'none', border: 0, padding: 4, color: '#E6F04A', display: 'flex', cursor: 'pointer' }}>
            <svg width="14" height="14" viewBox="0 0 14 14" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M2 2l10 10M12 2L2 12" /></svg>
          </button>
        </div>
      )}
      {askPush && !editing && (
        <div className="row" style={{ margin: '12px 20px 0', padding: '10px 12px', background: 'var(--cell)', borderRadius: 16, gap: 10 }}>
          <span style={{ fontSize: 22 }}>🔔</span>
          <div style={{ flex: 1, fontSize: 13.5, lineHeight: 1.3 }}><b>¿Te avisamos cuando haya novedades?</b><br /><span style={{ fontWeight: 300 }}>Estrenos, rankings y cosas de tus amigos.</span></div>
          <div className="stack" style={{ gap: 4, alignItems: 'flex-end' }}><button className="chip lim" onClick={turnOnPush}>activar</button><button className="linkbtn" style={{ fontWeight: 300, fontSize: 12 }} onClick={() => { localStorage.setItem('teca.pushask', '1'); setAskPush(false) }}>ahora no</button></div>
        </div>
      )}
      {dust.level > 0 && !editing && (
        <div className="row" style={{ margin: '12px 20px 0', padding: '10px 12px', background: cleaning ? 'var(--lim)' : '#EFE9DD', borderRadius: 16, gap: 10, boxShadow: 'inset 0 0 0 1.5px var(--ink)' }}>
          <span style={{ fontSize: 22 }}>{cleaning ? '🧽' : '🕸️'}</span>
          <div style={{ flex: 1, fontSize: 13.5, lineHeight: 1.3 }}>{cleaning ? <b>Deslizá el dedo sobre el estante para sacar el polvo</b> : <><b>Tu teca juntó polvo</b><br /><span style={{ fontWeight: 300 }}>Hace {dust.days} días que no pasabas.</span></>}</div>
          {cleaning ? <button className="linkbtn" style={{ fontWeight: 300, fontSize: 13 }} onClick={() => setCleaning(false)}>cancelar</button>
            : <button className="chip on" onClick={startClean}>limpiar</button>}
        </div>
      )}
      {riegoD && (
        <Sheet onClose={() => setRiego(null)}>
          <div className="stack" style={{ alignItems: 'center', textAlign: 'center', gap: 10, padding: '8px 24px 24px' }}>
            <div style={{ width: 72, height: 88, borderRadius: 14, background: '#E3EDFB', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
              <DecoArt d={riegoD} fit={56} />
            </div>
            <div className="h" style={{ fontSize: 22, letterSpacing: '-0.035em' }}>Tu plantita está {riegoSt === 'dry' ? 'seca' : 'marchita'}</div>
            <div className="body" style={{ fontSize: 14 }}>Hace {Math.floor((Date.now() - new Date(riegoD.watered_at).getTime()) / 864e5)} días que no la regás.</div>
            <button className="chip on" style={{ width: '100%', justifyContent: 'center', background: '#E6F04A', color: '#141210', padding: '14px 0', fontSize: 16, fontWeight: 800 }} onClick={() => regar(riegoD)}>Regar · 10 <Coin s={16} ring="#E6F04A" /></button>
            <button className="linkbtn" style={{ fontWeight: 300, fontSize: 14 }} onClick={() => setRiego(null)}>Ahora no</button>
          </div>
        </Sheet>
      )}
      {!editing && mine.length > 0 && <BrowseBar b={b} kind={kind} tour="browse" />}
      <div style={{ height: !editing && mine.length > 0 ? 24 : 14 }} />
      {!editing && <InstallCard onOpen={() => ctx.openSheet({ t: 'install' })} />}
      {b.view === 'list' && !editing ? <ListView items={b.shown} kind={kind} onOpen={(it, list) => ctx.openSheet({ t: 'detail', it, list })} empty="No hay nada con esa búsqueda." /> :
      <div data-tour="shelf" style={{ width: w, margin: '0 auto' }}><Shelf entries={entries} kind={kind} width={w} styleName={ctx.profile.shelf_style} editing={editing} selected={sel}
        onOpen={(it, list) => ctx.openSheet({ t: 'detail', it, list })} onSelect={(e) => setSel(sel === e ? null : e)}
        onLongPress={(e) => { setEditing(true); setSel(e) }} onMove={actions.move} onFull={ctx.say} packed={b.active} onAdd={editing ? null : () => ctx.openSheet({ t: 'add' })}
        onDecoTap={(d) => isPlant(d.kind) && water(d)} dust={dust.level} cleaning={cleaning} onCleaned={cleaned} /></div>}
      {!mine.length && !editing && (
        <div className="pad" style={{ textAlign: 'center', marginTop: 22 }}>
          <div className="h" style={{ fontSize: 22, letterSpacing: '-0.035em' }}>{kind === 'book' ? '¿Qué fue lo último que leíste?' : kind === 'movie' ? '¿Qué fue la última peli que viste?' : '¿Qué serie terminaste?'}</div>
          <p className="body" style={{ marginTop: 8, fontSize: 14 }}>Cargala con el + y sumá tus primeros tecoins.</p>
        </div>
      )}
      {editing && <><Toolbar ctx={ctx} actions={actions} entry={selEntry} onStack={stackSel} onClose={() => setSel(null)} /><Tray ctx={ctx} actions={actions} kind={kind} onDone={done} /></>}
    </div>
  )
}
