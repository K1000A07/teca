// Desafíos con fecha (el primero: "Finde largo en teca").
// La base decide quién lo ve (supabase/40_desafios.sql: 'yo' o 'todos'), marca los días y da los tecoins.
// Acá: tarjeta en Conecta, pantalla del desafío, ventana al abrir, avance al cargar un título y festejo al completarlo.
import { useEffect, useRef, useState } from 'react'
import { sb } from '../supabase.js'
import { Avatar, Coin, Icon, Sheet } from '../ui.jsx'
import { NovedadVentana } from './Novedad.jsx'
import { confetti, buzz } from '../fx.js'
import { useDesafioAd, useViewTracking, logAdClick } from '../ads.jsx'

const TZ = 'America/Argentina/Buenos_Aires'
const DAY = 864e5
export const desafioVentanaKey = (d) => `desafio_${d.id}`
export const desafioOkKey = (d) => `desafio_ok_${d.id}`
export const desafioFinKey = (d) => `desafio_fin_${d.id}`
// Después de terminar, la tarjeta queda 1 día (para quien participó) y se va
export const finVisible = (d) => Date.now() < new Date(d.termina).getTime() + DAY

const T = () => <span className="teca">teca</span>
// "Finde largo en teca" con la palabra teca en serif
export function Titulo({ d }) {
  const parts = (d?.titulo || '').split(/(teca)/)
  return <>{parts.map((p, i) => (p === 'teca' ? <T key={i} /> : p))}</>
}

// ----- cálculos -----
export function fase(d) {
  const now = Date.now()
  if (now < new Date(d.empieza).getTime()) return 'antes'
  if (now < new Date(d.termina).getTime()) return 'corre'
  return 'fin'
}
const ymd = (t) => new Date(t).toLocaleDateString('en-CA', { timeZone: TZ })
const wd = (t) => new Date(t).toLocaleDateString('es-AR', { weekday: 'short', timeZone: TZ }).replace('.', '')
const dnum = (t) => Number(new Date(t).toLocaleDateString('es-AR', { day: 'numeric', timeZone: TZ }))
const mes = (t) => new Date(t).toLocaleDateString('es-AR', { month: 'long', timeZone: TZ })
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1)

export function diasDelDesafio(d) {
  const a = new Date(d.empieza).getTime(), b = new Date(d.termina).getTime()
  const out = []
  for (let t = a + DAY / 2; t < b; t += DAY) out.push({ ymd: ymd(t), label: cap(wd(t)), t })
  return out
}
export function rangoTexto(d) {
  const ds = diasDelDesafio(d); if (!ds.length) return ''
  const f = ds[0], l = ds[ds.length - 1]
  return `${cap(wd(f.t))} ${dnum(f.t)} – ${wd(l.t)} ${dnum(l.t)} de ${mes(l.t)}`
}
export const empiezaTexto = (d) => { const t = new Date(d.empieza).getTime() + DAY / 2; return `el ${wd(t).replace('sáb', 'sábado').replace('dom', 'domingo')} ${dnum(t)}` }
export function quedanDias(d) {
  const n = diasDelDesafio(d).filter((x) => x.ymd >= ymd(Date.now())).length
  return n <= 1 ? 'Último día' : `Quedan ${n} días`
}
// Títulos que cuentan (los mismos que cuenta la base: cargados desde que empezó o te anotaste, sin importados)
export function titulosQueCuentan(ctx, d) {
  const desde = Math.max(new Date(d.empieza).getTime(), new Date(d.mio?.anotado_at || d.empieza).getTime())
  const hasta = new Date(d.termina).getTime()
  const xs = ctx.items.filter((i) => !i.imported && new Date(i.created_at).getTime() >= desde && new Date(i.created_at).getTime() < hasta)
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
  return { libro: xs.find((i) => i.kind === 'book' || i.kind === 'show'), pelis: xs.filter((i) => i.kind === 'movie').slice(0, 3) }
}
function faltan(d) {
  const m = d.mio; if (!m) return ''
  const hoy = ymd(Date.now())
  const restantes = diasDelDesafio(d).filter((x) => x.ymd > hoy).length
  const diasFalta = Math.max(0, 4 - (m.dias || []).length)
  const xs = []
  if (!m.libros) xs.push('terminar un libro o serie')
  if (m.pelis < 3) xs.push(3 - m.pelis === 1 ? '1 peli' : `${3 - m.pelis} pelis`)
  if (!m.invito) xs.push('sumar a alguien')
  if (diasFalta > 0 && restantes > 0) xs.push(`entrar ${Math.min(diasFalta, restantes) === 1 ? '1 día más' : `${Math.min(diasFalta, restantes)} días más`}`)
  if (!xs.length) return ''
  const plural = xs.length > 1 || /^[2-9]/.test(xs[0])
  return `Te falta${plural ? 'n' : ''} ` + (xs.length === 1 ? xs[0] : xs.slice(0, -1).join(', ') + ' y ' + xs[xs.length - 1]) + '.'
}

// ----- piezas -----
export function DesafioArte({ h = 138 }) {
  const s = h / 138
  return (
    <div aria-hidden="true" style={{ height: h, background: 'var(--lim)', position: 'relative', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', right: -34 * s, top: -34 * s, width: 160 * s, height: 160 * s, borderRadius: '50%', background: 'var(--cel)' }} />
      <div style={{ position: 'absolute', left: 34 * s, bottom: 22 * s, width: 64 * s, height: 96 * s, background: '#fff', borderRadius: 3, boxShadow: 'inset 0 0 0 1.5px var(--ink)', transform: 'rotate(-7deg)' }}><div style={{ position: 'absolute', left: 8, top: 0, bottom: 0, width: 1.5, background: 'var(--ink)' }} /></div>
      <svg width={98 * s} height={92 * s} viewBox="0 0 98 92" style={{ position: 'absolute', left: 116 * s, bottom: 20 * s }}><rect x="8" y="34" width="82" height="54" rx="4" fill="#fff" stroke="#141210" strokeWidth="1.5" /><g transform="rotate(-9 8 34)"><rect x="8" y="14" width="82" height="20" rx="3" fill="#141210" /><path d="M24 14l-8 20M42 14l-8 20M60 14l-8 20M78 14l-8 20" stroke="#fff" strokeWidth="6" /></g><path d="M22 52h54M22 64h36" stroke="#141210" strokeWidth="1.5" strokeLinecap="round" /></svg>
      <div style={{ position: 'absolute', right: 26 * s, bottom: 24 * s }}><Coin s={Math.round(46 * s)} /></div>
    </div>
  )
}
// Banners con foto por desafío (fotos en public/desafio; diseño en el canvas "teca — Banners del desafío").
// Si un desafío no tiene, se usa la ilustración.
const BANNERS = {
  'finde-largo-2026': {
    frase: ['finde largo', 'y tu cuerpo', 'lo sabe'], frase2: ['finde largo y tu', 'cuerpo lo sabe'],
    alt: 'Nena con anteojos de sol recostada en una reposera al sol, con una botellita de jugo en la mano',
    card: { src: '/desafio/finde.jpg', pos: '100% 55%' },
    detalle: { src: '/desafio/finde-detalle.jpg', pos: '85% 69%' },
    cabecera: { src: '/desafio/finde-cabecera.jpg', pos: '95% 55%' },
  },
}
const LUGAR = {
  card: { h: 138, foto: 'card', size: 28, left: 16, bottom: 14 },
  ventana: { h: 120, foto: 'card', size: 30, left: 16, bottom: 12 },
  detalle: { h: 236, foto: 'detalle', size: 42, left: 20, bottom: 45 },
  cabecera: { h: 150, foto: 'cabecera', size: 26, left: 20, bottom: 14 },
  anotada: { h: 112, foto: 'card', size: 28, left: 16, bottom: 14, dos: true },
}
export const tieneBanner = (d) => !!BANNERS[d?.id]
export function Banner({ d, lugar, children, style }) {
  const b = BANNERS[d.id], L = LUGAR[lugar]
  if (!b) return <div style={{ position: 'relative', ...style }}><DesafioArte h={L.h} />{children}</div>
  const f = b[L.foto]
  return (
    <div style={{ position: 'relative', height: L.h, overflow: 'hidden', background: '#6E7378', ...style }}>
      <img src={f.src} alt={b.alt} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: f.pos }} />
      <div aria-hidden="true" style={{ position: 'absolute', left: L.left, bottom: L.bottom, color: '#fff', fontWeight: 800, fontSize: L.size, letterSpacing: '-0.1em', lineHeight: 0.82, whiteSpace: 'nowrap' }}>
        {(L.dos ? b.frase2 : b.frase).map((x, i) => <div key={i}>{x}</div>)}
      </div>
      {children}
    </div>
  )
}
const Pill = ({ children, dark }) => <span style={{ display: 'inline-block', borderRadius: 99, padding: '5px 10px', fontWeight: 800, fontSize: 12, ...(dark ? { background: 'var(--ink)', color: 'var(--lim)' } : { background: '#fff', boxShadow: 'inset 0 0 0 1.5px var(--ink)' }) }}>{children}</span>
export function Barra({ pct, h = 14 }) {
  return (
    <div role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} style={{ position: 'relative', height: h, borderRadius: 99, background: '#fff', boxShadow: 'inset 0 0 0 1.5px var(--ink)', overflow: 'hidden' }}>
      <div style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: `${pct}%`, minWidth: pct > 0 ? h : 0, borderRadius: 99, background: 'var(--lim)', boxShadow: 'inset 0 0 0 1.5px var(--ink)', transition: 'width .9s cubic-bezier(.3,.7,.3,1)' }} />
    </div>
  )
}
const Caras = ({ ps }) => <span style={{ display: 'inline-flex' }}>{ps.map((p, i) => <span key={p.id} style={{ marginLeft: i ? -7 : 0, borderRadius: '50%', boxShadow: '0 0 0 2px #fff' }}><Avatar p={p} s={26} plain /></span>)}</span>
function anotadosTexto(d, cerca) {
  const n = d.anotados || 0, am = d.amigos || []
  if (!n) return 'Sé de los primeros en anotarte'
  if (!am.length) return n === 1 ? '1 persona ya se anotó' : `${n} personas ya se anotaron`
  const nombre = am[0].name || am[0].username
  const otros = n - 1 - (d.mio ? 1 : 0)
  if (cerca && am[1]) { const o = n - 2 - (d.mio ? 1 : 0); return `${nombre}, ${am[1].name || am[1].username}${o > 0 ? ` y ${o} más` : ''} ya se anotaron` }
  return otros > 0 ? `${nombre} y ${otros} más ya se anotaron` : `${nombre} ya se anotó`
}
async function copiarLink(ctx) {
  const url = `${location.origin}/r/${ctx.profile.username}`
  try { await navigator.clipboard.writeText(url); ctx.say('Link copiado') }
  catch { if (navigator.share) navigator.share({ title: 'teca', url }).catch(() => {}); else ctx.say(url) }
}
export async function anotarme(ctx) {
  const { data, error } = await sb.rpc('desafio_anotarme', { p_id: ctx.desafio.id })
  if (error || !data) return ctx.say('No se pudo anotar')
  ctx.setDesafio(data); buzz(20)
  ctx.say(fase(data) === 'antes' ? `¡Listo! Lo que cargues desde ${empiezaTexto(data)} suma solo` : '¡Listo! Ya estás participando')
}

// ----- Tarjeta en Conecta -----
export function DesafioCard({ ctx }) {
  const d = ctx.desafio
  const ad = useDesafioAd(d?.id), ref = useRef(null)
  useViewTracking(ref, d && ad, 'desafio_tarjeta')
  if (!d) return null
  const f = fase(d), m = d.mio
  if (f === 'fin' && (!m || !finVisible(d))) return null
  const open = (e) => { e?.stopPropagation(); logAdClick(ad, 'desafio_tarjeta'); ctx.go('desafio') }
  const box = { margin: '0 20px', borderRadius: 22, overflow: 'hidden', boxShadow: 'inset 0 0 0 1.5px var(--ink)', background: '#fff', cursor: 'pointer' }
  // Toda la tarjeta abre el desafío (además del botón)
  const tap = { onClick: open, role: 'link', tabIndex: 0, 'aria-label': `Ver el desafío ${d.titulo}`, onKeyDown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(e) } } }
  const head = <div style={{ padding: '14px 20px 10px' }}><h2 className="h" style={{ fontSize: 26 }}>Desafíos</h2></div>
  if (!m) return (<>
    {head}
    <div ref={ref} style={box} {...tap}>
      <Banner d={d} lugar="card"><div style={{ position: 'absolute', top: 14, left: 14 }}><Pill>{f === 'antes' ? `Empieza ${empiezaTexto(d)}` : quedanDias(d)}</Pill></div><div style={{ position: 'absolute', top: 14, right: 14 }}><Pill dark>hasta 250 tecoins</Pill></div></Banner>
      <div style={{ padding: '14px 16px 16px' }}>
        <div className="light">Desafío · fin de semana largo</div>
        <div style={{ fontWeight: 800, fontSize: 22, letterSpacing: '-0.04em', marginTop: 6, lineHeight: 1 }}><Titulo d={d} /></div>
        <div style={{ fontWeight: 300, fontSize: 14, marginTop: 6, lineHeight: 1.3 }}>Terminá un libro o una serie, mirá 3 pelis y sumá a alguien a <T />.</div>
        <div className="row" style={{ marginTop: 14 }}>
          {(d.amigos || []).length > 0 && <Caras ps={d.amigos} />}
          <span style={{ flex: 1, fontWeight: 800, fontSize: 13, lineHeight: 1.2 }}>{anotadosTexto(d)}</span>
          <button className="chip lim" style={{ padding: '10px 18px', fontSize: 14 }} onClick={open}>Ver más</button>
        </div>
      </div>
    </div>
  </>)
  const sub = f === 'antes' ? 'Ya te anotaste' : f === 'fin' ? (m.pct === 100 ? '¡Lo completaste!' : 'Terminó el desafío') : m.pct === 100 ? '¡Lo completaste!' : 'Ya estás participando'
  const pill = f === 'antes' ? `Empieza ${empiezaTexto(d)}` : f === 'fin' ? 'Finalizado' : quedanDias(d)
  const puestoTxt = m.puesto && m.puesto_de > 1 ? ` y quedaste ${m.puesto}º entre tus amigos` : ''
  const texto = f === 'antes' ? 'Lo que cargues desde el sábado suma solo.' : f === 'fin' ? `Ganaste ${m.coins} tecoins${puestoTxt}.` : m.pct === 100 ? `Ganaste los ${m.coins} tecoins.` : faltan(d)
  return (<>
    {head}
    <div ref={ref} style={box} {...tap}>
      {tieneBanner(d) ? <>
        <Banner d={d} lugar="anotada"><div style={{ position: 'absolute', top: 14, left: 16 }}><Pill>{pill}</Pill></div></Banner>
        <div style={{ padding: '14px 16px 0', fontWeight: 300, fontSize: 14 }}>{sub}</div>
      </> : <div style={{ background: 'var(--lim)', position: 'relative', padding: '14px 16px 16px', overflow: 'hidden' }}>
        <div style={{ position: 'absolute', right: -34, top: -40, width: 120, height: 120, borderRadius: '50%', background: 'var(--cel)' }} />
        <div style={{ position: 'relative' }}><Pill>{pill}</Pill></div>
        <div style={{ position: 'relative', fontWeight: 800, fontSize: 22, letterSpacing: '-0.04em', marginTop: 12, lineHeight: 1 }}><Titulo d={d} /></div>
        <div style={{ position: 'relative', fontWeight: 300, fontSize: 14, marginTop: 4 }}>{sub}</div>
      </div>}
      <div style={{ padding: tieneBanner(d) ? '8px 16px 16px' : '14px 16px 16px' }}>
        <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
          <span style={{ fontWeight: 800, fontSize: 26, letterSpacing: '-0.045em' }}>{m.pct}% <span style={{ fontWeight: 300, fontSize: 14, letterSpacing: 0 }}>completado</span></span>
          <span className="row" style={{ gap: 5, fontWeight: 800, fontSize: 14 }}>{m.coins} de 250 <Coin s={17} /></span>
        </div>
        <div style={{ marginTop: 8 }}><Barra pct={m.pct} h={12} /></div>
        <div className="row" style={{ marginTop: 14 }}>
          <span style={{ flex: 1, fontWeight: 300, fontSize: 13, lineHeight: 1.3 }}>{texto}</span>
          <button className="chip" style={{ padding: '10px 18px', fontSize: 14 }} onClick={open}>Ver</button>
        </div>
      </div>
    </div>
  </>)
}

// ----- Pantalla del desafío -----
function Paso({ n, t, sub }) {
  return (
    <div className="row" style={{ alignItems: 'flex-start', gap: 12, marginTop: 14 }}>
      <span style={{ flex: 'none', width: 30, height: 30, borderRadius: '50%', background: 'var(--lim)', boxShadow: 'inset 0 0 0 1.5px var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 15 }}>{n}</span>
      <div><div style={{ fontWeight: 800, fontSize: 16, letterSpacing: '-0.02em', lineHeight: 1.15 }}>{t}</div><div style={{ fontWeight: 300, fontSize: 13.5, color: 'var(--gris)', marginTop: 3, lineHeight: 1.35 }}>{sub}</div></div>
    </div>
  )
}
function Tarea({ t, sub, coins, done, children }) {
  return (
    <div style={{ marginTop: 10, padding: '12px 14px', borderRadius: 16, boxShadow: 'inset 0 0 0 1.5px var(--ink)', background: done ? 'var(--lim)' : '#fff' }}>
      <div className="row" style={{ gap: 12 }}>
        <span style={{ flex: 'none', width: 30, height: 30, borderRadius: '50%', background: done ? 'var(--ink)' : '#fff', boxShadow: 'inset 0 0 0 1.5px var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{done && <Icon n="check" s={17} w={2.6} c="#E6F04A" />}</span>
        <div style={{ flex: 1 }}><div style={{ fontWeight: 800, fontSize: 16, letterSpacing: '-0.02em', lineHeight: 1.1 }}>{t}</div><div style={{ fontWeight: 300, fontSize: 13, marginTop: 2, lineHeight: 1.3 }}>{sub}</div></div>
        <span className="row" style={{ gap: 4, fontWeight: 800, fontSize: 14, whiteSpace: 'nowrap' }}>{coins} <Coin s={16} /></span>
      </div>
      {children}
    </div>
  )
}
function Info({ icon, t, sub }) {
  return (
    <div className="row" style={{ gap: 12, marginTop: 12 }}>
      <span style={{ flex: 'none', width: 48, height: 48, borderRadius: 14, background: 'var(--cell)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>{icon}</span>
      <div><div style={{ fontWeight: 800, fontSize: 17, letterSpacing: '-0.025em' }}>{t}</div><div style={{ fontWeight: 300, fontSize: 14, color: 'var(--gris)' }}>{sub}</div></div>
    </div>
  )
}
const Cal = () => <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" style={{ fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round', strokeLinejoin: 'round' }}><rect x="4" y="5.5" width="16" height="14.5" rx="2.5" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></svg>
const LinkIco = () => <svg aria-hidden="true" width="17" height="17" viewBox="0 0 24 24" style={{ fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round' }}><path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1" /><path d="M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1" /></svg>

export function FilaRanking({ r, pos, yo }) {
  return (
    <div className="row" style={{ gap: 12, padding: '9px 12px', marginTop: 8, borderRadius: 16, background: yo ? 'var(--lim)' : '#fff', boxShadow: `inset 0 0 0 1.5px ${yo ? 'var(--ink)' : '#D9D6D0'}` }}>
      <span style={{ width: 20, fontWeight: 800, fontSize: 16, textAlign: 'center' }}>{pos}</span>
      <Avatar p={r} s={34} plain />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontWeight: 800, fontSize: 16, letterSpacing: '-0.02em' }}>{yo ? 'Vos' : r.name || r.username}</div>
        <div style={{ marginTop: 5, height: 6, borderRadius: 99, background: yo ? '#fff' : '#EFEDE8', boxShadow: `inset 0 0 0 1px ${yo ? 'var(--ink)' : '#D9D6D0'}`, overflow: 'hidden' }}><div style={{ width: `${r.pct}%`, height: '100%', background: yo ? 'var(--ink)' : 'var(--lim)', borderRadius: 99 }} /></div>
      </div>
      <span style={{ fontWeight: 800, fontSize: 15, width: 44, textAlign: 'right' }}>{r.pct}%</span>
    </div>
  )
}
function Ranking({ ctx, d }) {
  const [todos, setTodos] = useState(false)
  const [rows, setRows] = useState(null)
  useEffect(() => { setRows(null); sb.rpc('desafio_ranking', { p_id: d.id, p_todos: todos }).then(({ data }) => setRows(Array.isArray(data) ? data : [])) }, [todos, d.id, d.mio?.pct])
  return (<>
    <div style={{ marginTop: 28 }}><h2 className="h" style={{ fontSize: 24 }}>Ranking</h2></div>
    <div className="seg" style={{ marginTop: 12 }}><button className={!todos ? 'on' : ''} onClick={() => setTodos(false)}>Amigos</button><button className={todos ? 'on' : ''} onClick={() => setTodos(true)}>Todos</button></div>
    {rows === null ? <p className="body muted" style={{ fontSize: 14 }}>Cargando…</p>
      : rows.length ? rows.map((r, i) => <FilaRanking key={r.id} r={r} pos={i + 1} yo={r.id === ctx.uid} />)
      : <p className="body muted" style={{ fontSize: 14, marginTop: 12 }}>{todos ? 'Todavía no hay nadie.' : 'Ninguno de tus amigos se anotó todavía.'}</p>}
  </>)
}

export function DesafioScreen({ ctx }) {
  const d = ctx.desafio
  useEffect(() => { ctx.loadDesafio() }, [])
  const ad = useDesafioAd(d?.id), ref = useRef(null)
  useViewTracking(ref, d && ad, 'desafio_pantalla')
  if (!d) return (
    <div><div className="pad" style={{ paddingTop: 22 }}><button className="iconbtn" aria-label="Volver" onClick={ctx.back}><Icon n="back" s={20} w={2} /></button></div><p className="pad body muted" style={{ marginTop: 20 }}>No hay ningún desafío ahora.</p></div>
  )
  const f = fase(d), m = d.mio
  const back = <div style={{ position: 'absolute', top: 22, left: 20 }}><button className="iconbtn" aria-label="Volver" onClick={ctx.back}><Icon n="back" s={20} w={2} /></button></div>
  const titulo = <><div className="light">Desafío · fin de semana largo</div><h1 className="h" style={{ fontSize: 32, marginTop: 6, lineHeight: .98 }}><Titulo d={d} /></h1></>

  if (!m || f === 'antes') return (
    <div style={{ paddingBottom: 30 }}>
      <div ref={ref}><Banner d={d} lugar="detalle">{back}</Banner></div>
      <div className="pad" style={{ paddingTop: 18 }}>
        {titulo}
        <div style={{ fontWeight: 300, fontSize: 15, marginTop: 8, lineHeight: 1.35 }}>Terminá un libro o una serie, mirá 3 pelis, sumá a alguien a <T /> y entrá cada día del finde largo.</div>
        <Info icon={<Cal />} t={rangoTexto(d)} sub={f === 'antes' ? 'Anotate desde hoy · cuenta desde el sábado' : f === 'fin' ? 'Ya terminó' : quedanDias(d)} />
        <Info icon={<Icon n="friends" s={22} w={1.8} />} t={anotadosTexto(d, true)} sub={m ? 'Ya te anotaste' : 'Todavía estás a tiempo de sumarte'} />
        <div className="row" style={{ gap: 12, marginTop: 18, background: 'var(--ink)', borderRadius: 20, padding: '14px 16px' }}>
          <span style={{ flex: 'none', width: 44, height: 44, borderRadius: '50%', background: 'var(--lim)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Coin s={34} /></span>
          <div><div style={{ color: '#fff', fontWeight: 800, fontSize: 17, letterSpacing: '-0.02em' }}>Ganás hasta 250 tecoins</div><div style={{ color: '#CFCBC4', fontWeight: 300, fontSize: 13, marginTop: 2 }}>Para canjear por beneficios</div></div>
        </div>
        <div style={{ marginTop: 28 }}><h2 className="h" style={{ fontSize: 24 }}>Cómo funciona</h2></div>
        <Paso n={1} t="Anotate desde hoy" sub={`Tocá Participar. Lo que cargues empieza a contar ${empiezaTexto(d)}.`} />
        <Paso n={2} t="Entrá cada día y cargá lo que veas y leas" sub="Lo que marques como terminado o visto entre el sábado y el martes suma solo, sin hacer nada más." />
        <Paso n={3} t="Sumá a alguien y llegá al 100%" sub="Pasale el link de tu perfil a alguien que todavía no tenga teca. Cuenta cuando se la baja y se crea la cuenta. Cada cosa que cumplís te da tecoins y al llegar al 100% ganás un bonus." />
        <div style={{ marginTop: 28 }}><h2 className="h" style={{ fontSize: 24 }}>Qué tenés que hacer</h2></div>
        <Tarea t="Entrá cada día del finde" sub="Sábado, domingo, lunes y martes" coins="+10 c/u" />
        <Tarea t="Terminá 1 libro o serie" sub="Marcalo como terminado" coins="+50" />
        <Tarea t="Mirá 3 pelis" sub="Cargalas como vistas" coins="+20 c/u" />
        <Tarea t="Sumá a alguien a teca" sub="La primera persona que se sume con tu link" coins="+50" />
        <Tarea t="Bonus por llegar al 100%" sub="Cuando completás todo" coins="+50" />
        {f === 'antes' ? <><div style={{ marginTop: 28 }}><h2 className="h" style={{ fontSize: 24 }}>Ranking</h2></div>
        <div style={{ marginTop: 12, padding: '14px 16px', borderRadius: 16, background: 'var(--cell)', fontWeight: 300, fontSize: 14, lineHeight: 1.35 }}>El ranking arranca {empiezaTexto(d)}, cuando empiezan a contar los títulos. Vas a ver el porcentaje de cada uno.</div></> : <Ranking ctx={ctx} d={d} />}
        <div style={{ marginTop: 22 }}>
          {m ? (
            <div className="row" style={{ gap: 12, padding: '14px 16px', borderRadius: 18, background: 'var(--lim)', boxShadow: 'inset 0 0 0 1.5px var(--ink)' }}>
              <span style={{ flex: 'none', width: 30, height: 30, borderRadius: '50%', background: 'var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon n="check" s={17} w={2.6} c="#E6F04A" /></span>
              <div><div style={{ fontWeight: 800, fontSize: 16, letterSpacing: '-0.02em' }}>Listo, ya te anotaste</div><div style={{ fontWeight: 300, fontSize: 13, marginTop: 2 }}>Lo que cargues desde {empiezaTexto(d)} suma solo.</div></div>
            </div>
          ) : f !== 'fin' && <button className="btn" onClick={() => { logAdClick(ad, 'desafio_pantalla'); anotarme(ctx) }}>Participar</button>}
        </div>
      </div>
    </div>
  )

  const { libro, pelis } = titulosQueCuentan(ctx, d)
  const hoy = ymd(Date.now())
  const dias = diasDelDesafio(d)
  const nd = (m.dias || []).length
  return (
    <div style={{ paddingBottom: 30 }}>
      {tieneBanner(d) ? <Banner d={d} lugar="cabecera">{back}</Banner>
        : <div style={{ position: 'relative', background: 'var(--lim)', height: 150, overflow: 'hidden' }}><div style={{ position: 'absolute', right: -30, top: -44, width: 150, height: 150, borderRadius: '50%', background: 'var(--cel)' }} />{back}</div>}
      <div className="pad" style={{ paddingTop: 18 }}>
        {titulo}
        <div style={{ fontWeight: 300, fontSize: 14, marginTop: 6 }}>{rangoTexto(d)} · <b style={{ fontWeight: 800 }}>{f === 'fin' ? 'terminó' : quedanDias(d).toLowerCase()}</b></div>
        <div style={{ marginTop: 16, padding: 16, borderRadius: 20, background: 'var(--cell)', boxShadow: 'inset 0 0 0 1.5px var(--ink)' }}>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span style={{ fontWeight: 800, fontSize: 34, letterSpacing: '-0.05em' }}>{m.pct}% <span style={{ fontWeight: 300, fontSize: 15, letterSpacing: 0 }}>completado</span></span>
            <span className="row" style={{ gap: 5, fontWeight: 800, fontSize: 15 }}>{m.coins} de 250 <Coin s={18} /></span>
          </div>
          <div style={{ marginTop: 12 }}><Barra pct={m.pct} /></div>
        </div>
        <div style={{ marginTop: 26 }}><h2 className="h" style={{ fontSize: 24 }}>Tu avance</h2></div>
        <div className="row" style={{ gap: 8, marginTop: 14, alignItems: 'flex-start' }}>
          {dias.map((x) => { const ok = (m.dias || []).includes(x.ymd), esHoy = x.ymd === hoy; return (
            <div key={x.ymd} style={{ flex: 1, textAlign: 'center' }}>
              <div style={{ height: 44, borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center', background: ok ? 'var(--lim)' : '#fff', boxShadow: `inset 0 0 0 1.5px var(--ink)${esHoy ? ', 0 0 0 3px #A9C6F2' : ''}` }}>{ok && <Icon n="check" s={20} w={2.6} />}</div>
              <div style={{ fontSize: 12, fontWeight: 800, marginTop: 5 }}>{x.label}{esHoy ? ' · hoy' : ''}</div>
            </div>) })}
        </div>
        <div style={{ marginTop: 26 }}><h2 className="h" style={{ fontSize: 24 }}>Qué tenés que hacer</h2></div>
        <Tarea t="Entrá cada día del finde" sub={`${nd} de 4 días`} coins="+10 c/u" done={nd >= 4} />
        <Tarea t="Terminá 1 libro o serie" sub={libro ? libro.title : 'Marcalo como terminado'} coins="+50" done={!!m.libros} />
        <Tarea t="Mirá 3 pelis" sub={m.pelis ? `${m.pelis} de 3 · ${pelis.map((p) => p.title).join(', ')}` : 'Cargalas como vistas'} coins="+20 c/u" done={m.pelis >= 3} />
        <Tarea t="Sumá a alguien a teca" sub={m.invito ? '¡Ya se sumó alguien con tu link!' : 'Pasale el link de tu perfil. Cuenta la primera persona que se baja teca y se crea la cuenta.'} coins="+50" done={m.invito}>
          {!m.invito && f === 'corre' && <>
            <button className="btn" style={{ marginTop: 12, padding: 11, fontSize: 15 }} onClick={() => copiarLink(ctx)}><LinkIco />Copiar mi link</button>
            <div style={{ fontWeight: 300, fontSize: 12, textAlign: 'center', marginTop: 6, color: 'var(--gris)' }}>Al tocarlo se copia tu link: {location.host}/r/{ctx.profile.username}</div>
          </>}
        </Tarea>
        <Tarea t="Bonus por llegar al 100%" sub={m.pct === 100 ? '¡Lo lograste!' : `Te falta un ${100 - m.pct}%`} coins="+50" done={m.pct === 100} />
        <Ranking ctx={ctx} d={d} />
        {f === 'corre' && <>
          <div style={{ fontWeight: 300, fontSize: 13, color: 'var(--gris)', marginTop: 14, lineHeight: 1.35 }}>Lo que cargues y marques como terminado o visto entre el sábado y el martes suma solo.</div>
          <div style={{ marginTop: 22 }}><button className="btn" onClick={() => ctx.openSheet({ t: 'add' })}>Cargar un título</button></div>
        </>}
      </div>
    </div>
  )
}

// ----- Ventana al abrir la app -----
export function DesafioVentana({ ctx, onLater, onJoin }) {
  const d = ctx.desafio
  const ad = useDesafioAd(d?.id), ref = useRef(null)
  useViewTracking(ref, ad, 'desafio_ventana')
  return (
    <NovedadVentana
      media={<div ref={ref} style={{ width: '100%', height: '100%', borderRadius: 18, overflow: 'hidden' }}><Banner d={d} lugar="ventana" /></div>}
      title={<Titulo d={d} />} label={d.titulo}
      text={<>Del {rangoTexto(d).toLowerCase()}: terminá un libro o una serie, mirá 3 pelis y sumá a alguien a <T />. Ganás hasta 250 tecoins.{fase(d) === 'antes' && <><br /><b style={{ fontWeight: 800 }}>Anotate desde hoy. Los títulos cuentan desde el sábado.</b></>}</>}
      cta="Participar" onCta={() => { logAdClick(ad, 'desafio_ventana'); onJoin() }} onLater={onLater} />
  )
}

// ----- Avance al cargar un título (dentro de la tarjeta de "Sumaste") -----
export function DesafioSumaste({ up }) {
  const [pct, setPct] = useState(up.from)
  useEffect(() => { const t = setTimeout(() => setPct(up.to), 450); return () => clearTimeout(t) }, [up.to])
  const [n, setN] = useState(up.from)
  useEffect(() => {
    if (pct === up.from) return
    let v = up.from; const step = Math.max(1, Math.round((up.to - up.from) / 18))
    const id = setInterval(() => { v = Math.min(up.to, v + step); setN(v); if (v >= up.to) clearInterval(id) }, 40)
    return () => clearInterval(id)
  }, [pct])
  const item = up.item
  const quePaso = item.kind === 'movie' ? `Peli ${Math.min(up.d.mio.pelis, 3)} de 3` : item.kind === 'book' ? 'Libro terminado' : 'Serie terminada'
  return (
    <div style={{ marginTop: 20, padding: '14px 16px 16px', borderRadius: 18, background: 'var(--cell)', boxShadow: 'inset 0 0 0 1.5px var(--ink)', textAlign: 'left' }}>
      <div className="row" style={{ justifyContent: 'space-between' }}><span style={{ fontWeight: 800, fontSize: 15, letterSpacing: '-0.02em' }}>¡Sumaste al desafío!</span><span className="row" style={{ gap: 4, fontWeight: 800, fontSize: 14 }}>+{up.coins} <Coin s={17} /></span></div>
      <div style={{ fontWeight: 300, fontSize: 13, marginTop: 2 }}>{quePaso} · <Titulo d={up.d} /></div>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end', marginTop: 12 }}>
        <span style={{ fontWeight: 800, fontSize: 28, letterSpacing: '-0.05em', lineHeight: 1 }}>{n}%</span>
        <span style={{ background: 'var(--ink)', color: 'var(--lim)', borderRadius: 99, padding: '4px 10px', fontWeight: 800, fontSize: 13, opacity: pct === up.to ? 1 : 0, transform: pct === up.to ? 'scale(1)' : 'scale(.6)', transition: 'all .35s .5s cubic-bezier(.3,1.6,.5,1)' }}>+{up.to - up.from}%</span>
      </div>
      <div style={{ marginTop: 8 }}><Barra pct={pct} /></div>
      <div style={{ fontWeight: 300, fontSize: 13, marginTop: 8 }}>{up.to === 100 ? '¡Completaste el desafío!' : `completado · ${faltan(up.d).replace(/^Te falta/, 'te falta').replace(/\.$/, '')}`}</div>
    </div>
  )
}

// ----- Festejo al completarlo -----
export function DesafioCompleto({ ctx, onClose, final }) {
  const d = ctx.desafio
  const [rows, setRows] = useState([])
  const m = d.mio, lleno = m.pct === 100
  useEffect(() => { buzz([20, 40, 20]); const t = setTimeout(() => { if (lleno) confetti() }, 300); sb.rpc('desafio_ranking', { p_id: d.id, p_todos: false }).then(({ data }) => setRows(Array.isArray(data) ? data : [])); return () => clearTimeout(t) }, [])
  const pos = rows.findIndex((r) => r.id === ctx.uid)
  const ver = rows.length > 1 ? rows.slice(0, 3) : []
  if (pos > 2 && rows[pos]) ver.push(rows[pos])
  return (
    <Sheet onClose={onClose}>
      <div style={{ textAlign: 'center', paddingTop: 4 }}>
        <div className="light">{final ? 'Terminó el desafío' : 'Desafío completado'}</div>
        <div className="row" style={{ justifyContent: 'center', gap: 8, fontWeight: 800, fontSize: 56, letterSpacing: '-0.05em', marginTop: 6 }}>+{m.coins} <Coin s={50} /></div>
        <h2 className="h" style={{ fontSize: 30, marginTop: 12 }}>{lleno ? '¡Lo lograste!' : m.coins ? `Llegaste al ${m.pct}%` : 'Esta vez no sumaste'}</h2>
        <p className="body" style={{ marginTop: 8 }}>{lleno ? <>Completaste <Titulo d={d} /> al 100%.</> : m.coins ? <>Ganaste {m.coins} tecoins en <Titulo d={d} />.</> : <>No llegaste a sumar en <Titulo d={d} />. Atento al próximo desafío.</>}</p>
      </div>
      <div className="row" style={{ justifyContent: 'space-between', alignItems: 'baseline', marginTop: 18 }}><span style={{ fontWeight: 800, fontSize: 26, letterSpacing: '-0.045em' }}>{m.pct}% <span style={{ fontWeight: 300, fontSize: 14, letterSpacing: 0 }}>completado</span></span><span style={{ fontWeight: 800, fontSize: 14 }}>{m.coins} de 250</span></div>
      <div style={{ marginTop: 8 }}><Barra pct={m.pct} /></div>
      {ver.length > 0 && (
        <div style={{ marginTop: 16, padding: 14, borderRadius: 18, background: 'var(--cell)', boxShadow: 'inset 0 0 0 1.5px var(--ink)' }}>
          <div className="row" style={{ justifyContent: 'space-between', fontWeight: 800, fontSize: 15 }}><span>Entre tus amigos quedaste</span><span style={{ fontSize: 22, letterSpacing: '-0.04em' }}>{pos + 1}º</span></div>
          {ver.map((r) => <FilaRanking key={r.id} r={r} pos={rows.indexOf(r) + 1} yo={r.id === ctx.uid} />)}
        </div>
      )}
      <div className="row" style={{ gap: 10, marginTop: 18 }}>
        <button className="btn white" style={{ flex: 1 }} onClick={() => { onClose(); ctx.go('desafio') }}>Ver ranking</button>
        <button className="btn" style={{ flex: 1.3 }} onClick={() => { onClose(); ctx.go('shop') }}>Canjear tecoins</button>
      </div>
    </Sheet>
  )
}
