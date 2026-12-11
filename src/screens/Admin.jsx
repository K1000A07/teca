import { useEffect, useMemo, useState } from 'react'
import { sb } from '../supabase.js'
import { Avatar, Coin, Cover, Stars } from '../ui.jsx'
import { KINDS, timeAgo, fetchAllRows } from '../lib.js'
import { GiftsPanel } from './Profile.jsx'
import { Review } from './Detail.jsx'
import { BudgetPanel, DocsPanel } from './Work.jsx'
import { AdsPanel } from './Ads.jsx'
import { MetasPanel, METAS } from './Metas.jsx'
import { MessagesPanel } from './Messages.jsx'
import { ComerciosPanel } from './Solicitudes.jsx'
import { AutoPanel } from './AutoPush.jsx'
import { CargasPanel } from './Cargas.jsx'

const fmt = (d) => (d ? new Date(d).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: '2-digit' }) : '—')
const DAY = 864e5
// Qué función puede ver cada persona del equipo (la fundadora tiene todas)
export const PERMS = [
  ['usuarios', 'Usuarios y actividad', 'Resumen, lista de personas con su mail y lo que cargan, edad y lugar'],
  ['impresiones', 'Publicidad', 'Cargar avisos de marcas, sus estadísticas y las impresiones por pantalla'],
  ['avisos', 'Notificaciones', 'Mandar avisos al celu de todas las personas'],
  ['regalos', 'Links de regalo', 'Crear y ver links de regalo'],
  ['presupuesto', 'Presupuesto', 'Inversión estimada y gastos'],
  ['docs', 'Documentos', 'Marca, trámites y papeles'],
  ['mensajes', 'Mensajes', 'Lo que escriben las personas desde Escribinos'],
  ['comercios', 'Comercios', 'Solicitudes de comercios que se anotan desde /comercios, con sus datos de contacto'],
]

function Switch({ on, onChange, label, sub }) {
  return (
    <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="row" style={{ width: '100%', gap: 14, padding: '11px 0', border: 0, borderBottom: '1px solid var(--line)', background: 'none', textAlign: 'left', cursor: 'pointer' }}>
      <span style={{ flex: 1 }}><span style={{ display: 'block', fontWeight: 800, fontSize: 15.5, letterSpacing: '-0.02em' }}>{label}</span><span style={{ display: 'block', fontWeight: 300, fontSize: 12.5, marginTop: 1 }}>{sub}</span></span>
      <span style={{ flex: 'none', width: 46, height: 28, borderRadius: 99, background: on ? 'var(--lim)' : '#D9D6CF', boxShadow: 'inset 0 0 0 1.5px var(--ink)', position: 'relative', transition: 'background .15s' }}><span style={{ position: 'absolute', top: 3, left: on ? 21 : 3, width: 22, height: 22, borderRadius: 99, background: 'var(--ink)', transition: 'left .15s' }} /></span>
    </button>
  )
}

function PermsModal({ u, onClose, onSaved, say }) {
  const [perms, setPerms] = useState(u.admin_perms || [])
  const [busy, setBusy] = useState(false)
  const isNew = !u.admin_perms
  const toggle = (k, v) => setPerms((p) => (v ? [...new Set([...p, k])] : p.filter((x) => x !== k)))
  async function save() {
    setBusy(true)
    const { error } = await sb.rpc('admin_set_access', { p_user: u.id, p_perms: perms })
    setBusy(false)
    if (error) return say(error.message || 'No se pudo guardar')
    say(isNew ? 'Ya tiene acceso al panel' : 'Permisos guardados'); onSaved()
  }
  async function remove() {
    if (!confirm(`¿Sacarle a ${u.name || u.email} el acceso al panel?`)) return
    setBusy(true)
    const { error } = await sb.rpc('admin_remove_access', { p_user: u.id })
    setBusy(false)
    if (error) return say(error.message || 'No se pudo sacar')
    say('Ya no tiene acceso'); onSaved()
  }
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(20,18,16,.45)', display: 'grid', placeItems: 'center', padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Permisos" style={{ background: '#fff', borderRadius: 26, padding: 24, width: '100%', maxWidth: 460, maxHeight: '92vh', overflowY: 'auto', boxShadow: '0 0 0 1.5px var(--ink), 0 30px 60px -20px rgba(0,0,0,.5)' }}>
        <div className="light">{isNew ? 'Sumar al equipo' : 'Permisos del equipo'}</div>
        <h2 className="h" style={{ fontSize: 28, marginTop: 4 }}>{u.name || u.email}</h2>
        <p className="body" style={{ fontSize: 14, marginTop: 4 }}>Prendé lo que puede ver y usar en el panel. Vos siempre tenés acceso a todo y nadie más puede cambiar esto.</p>
        <div style={{ marginTop: 10 }}>{PERMS.map(([k, l, d]) => <Switch key={k} on={perms.includes(k)} onChange={(v) => toggle(k, v)} label={l} sub={d} />)}</div>
        <div className="between" style={{ marginTop: 12 }}>
          <button type="button" className="linkbtn" onClick={() => setPerms(perms.length === PERMS.length ? [] : PERMS.map(([k]) => k))}>{perms.length === PERMS.length ? 'Apagar todo' : 'Prender todo'}</button>
          {!isNew && <button type="button" className="linkbtn" style={{ color: '#B33' }} onClick={remove} disabled={busy}>Sacar del equipo</button>}
        </div>
        <div className="row" style={{ gap: 8, marginTop: 18 }}>
          <button className="btn" style={{ flex: 1, width: 'auto' }} onClick={save} disabled={busy}>{busy ? 'Un segundo…' : isNew ? 'Dar acceso' : 'Guardar'}</button>
          <button className="btn white" style={{ width: 'auto', padding: '0 22px' }} onClick={onClose}>Cancelar</button>
        </div>
        {isNew && !perms.length && <p className="muted" style={{ fontSize: 12.5, marginTop: 10 }}>Si no prendés nada, entra al panel pero no ve nada.</p>}
      </div>
    </div>
  )
}

function BorrarModal({ u, onClose, onDone, say }) {
  const [busy, setBusy] = useState(false)
  async function borrar() {
    setBusy(true)
    const { error } = await sb.rpc('admin_borrar_cuenta', { p_user: u.id })
    setBusy(false)
    if (error) return say(error.message || 'No se pudo borrar la cuenta')
    say('Cuenta borrada'); onDone()
  }
  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 50, background: 'rgba(20,18,16,.45)', display: 'grid', placeItems: 'center', padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Borrar cuenta" style={{ background: '#fff', borderRadius: 26, padding: 24, width: '100%', maxWidth: 460, boxShadow: '0 0 0 1.5px var(--ink), 0 30px 60px -20px rgba(0,0,0,.5)' }}>
        <div className="light">Borrar cuenta</div>
        <h2 className="h" style={{ fontSize: 28, marginTop: 4 }}>{u.name || u.email}</h2>
        <p className="body" style={{ fontSize: 14, marginTop: 4 }}>Se borran su acceso, sus títulos y sus tecoins. No se puede deshacer.</p>
        <div className="row" style={{ gap: 8, marginTop: 18 }}>
          <button className="btn" style={{ flex: 1, width: 'auto', background: '#B33', color: '#fff' }} onClick={borrar} disabled={busy}>{busy ? 'Borrando…' : 'Sí, borrar la cuenta'}</button>
          <button className="btn white" style={{ width: 'auto', padding: '0 22px' }} onClick={onClose} disabled={busy}>Cancelar</button>
        </div>
      </div>
    </div>
  )
}

function RowMenu({ m, onPick, onBorrar, onClose }) {
  const has = !!m.u.admin_perms
  const item = (l, f, danger) => <button type="button" onClick={f} style={{ display: 'block', width: '100%', textAlign: 'left', border: 0, background: 'none', padding: '11px 16px', fontWeight: 800, fontSize: 14.5, cursor: 'pointer', color: danger ? '#B33' : 'var(--ink)' }}>{l}</button>
  return (
    <div onClick={onClose} onContextMenu={(e) => { e.preventDefault(); onClose() }} style={{ position: 'fixed', inset: 0, zIndex: 40 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ position: 'fixed', left: Math.min(m.x, window.innerWidth - 230), top: Math.min(m.y, window.innerHeight - 120), width: 220, background: '#fff', borderRadius: 16, overflow: 'hidden', boxShadow: '0 0 0 1.5px var(--ink), 0 18px 36px -12px rgba(0,0,0,.4)' }}>
        <div className="light" style={{ padding: '10px 16px 2px' }}>{m.u.name || m.u.email}</div>
        {item(has ? 'Cambiar permisos…' : 'Agregar al equipo…', () => onPick(m.u))}
        {onBorrar && item('Borrar cuenta…', () => onBorrar(m.u), true)}
      </div>
    </div>
  )
}

function Stat({ n, label, sub, bg = '#fff' }) {
  return (
    <div style={{ background: bg, borderRadius: 22, padding: '18px 20px', boxShadow: bg === '#fff' ? 'inset 0 0 0 1.5px var(--ink)' : 'none' }}>
      <div style={{ fontWeight: 800, fontSize: 52, letterSpacing: '-0.05em', lineHeight: .9 }}>{n}</div>
      <div className="light" style={{ color: 'var(--ink)', marginTop: 8 }}>{label}</div>
      {sub && <div style={{ fontWeight: 300, fontSize: 13, marginTop: 4 }}>{sub}</div>}
    </div>
  )
}

function Bars({ items }) {
  const days = [...Array(14)].map((_, i) => { const d = new Date(Date.now() - (13 - i) * DAY); d.setHours(0, 0, 0, 0); return d })
  const counts = days.map((d) => items.filter((it) => { const t = new Date(it.created_at); return t >= d && t < new Date(d.getTime() + DAY) }).length)
  const max = Math.max(1, ...counts)
  return (
    <div className="card" style={{ padding: 20 }}>
      <div className="between"><span style={{ fontWeight: 800, fontSize: 17, letterSpacing: '-0.03em' }}>Títulos cargados por día</span><span className="light">últimos 14 días</span></div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 6, height: 140, marginTop: 18 }}>
        {counts.map((c, i) => (
          <div key={i} style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }} title={`${days[i].toLocaleDateString('es-AR')}: ${c}`}>
            <span style={{ fontWeight: 800, fontSize: 11 }}>{c || ''}</span>
            <div style={{ width: '100%', height: Math.max(3, (c / max) * 100), background: i === 13 ? 'var(--lim)' : 'var(--cel)', borderRadius: 6, boxShadow: i === 13 ? 'inset 0 0 0 1.5px var(--ink)' : 'none' }} />
            <span style={{ fontWeight: 300, fontSize: 10, color: 'var(--gris)' }}>{days[i].getDate()}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

// De dónde viene cada persona (ver supabase/29_origen.sql). Si el SQL no se corrió, usa el código de regalo.
const ORIG = { invitacion: 'Invitación personal', regalo: 'Link de regalo', landing: 'appteca.com.ar', app: 'App instalada', directo: 'Directo a la app', none: 'Sin dato' }
const ORIG_BG = { invitacion: '#E6F04A', regalo: '#A9C6F2', landing: '#141210', app: '#E3EDFB', directo: '#E3EDFB', none: 'rgba(20,18,16,.12)' }
const origOf = (u) => u.origin || (u.gift_code ? 'regalo' : 'none')
const origDetail = (u) => u.origin_detail || u.gift_code || ''
function OriginCell({ u }) {
  const o = origOf(u), d = origDetail(u)
  const t = o === 'invitacion' ? <>Invitación de <b>@{d}</b></> : o === 'regalo' ? <>Regalo · <b>{d}</b></> : o === 'none' ? <span className="muted">sin dato</span> : ORIG[o]
  return <td style={{ fontWeight: 300, fontSize: 12.5, whiteSpace: 'nowrap' }}>{t}{u.origin_web && <div className="muted" style={{ fontSize: 11.5 }}>desde {u.origin_web}</div>}</td>
}
function Origins({ users }) {
  const groups = {}
  users.forEach((u) => { const o = origOf(u); (groups[o] = groups[o] || { n: 0, det: {} }).n++; const d = origDetail(u); if (d && (o === 'invitacion' || o === 'regalo')) groups[o].det[d] = (groups[o].det[d] || 0) + 1 })
  const rows = Object.entries(groups).sort((a, b) => (a[0] === 'none') - (b[0] === 'none') || b[1].n - a[1].n)
  const max = Math.max(1, ...rows.map(([, g]) => g.n))
  return (
    <div className="card" style={{ padding: 20 }}>
      <div className="between"><span style={{ fontWeight: 800, fontSize: 17, letterSpacing: '-0.03em' }}>De dónde vienen</span><span className="light">{users.length} personas</span></div>
      <div style={{ marginTop: 14, display: 'grid', gap: 12 }}>
        {rows.map(([o, g]) => (
          <div key={o}>
            <div className="between" style={{ fontSize: 14 }}><span style={{ fontWeight: 800 }}>{ORIG[o] || o}</span><span><b>{g.n}</b> <span className="muted" style={{ fontSize: 12.5 }}>· {Math.round((g.n / users.length) * 100)}%</span></span></div>
            <div style={{ height: 10, borderRadius: 99, background: 'var(--cell)', marginTop: 6, overflow: 'hidden' }}><div style={{ width: `${(g.n / max) * 100}%`, height: '100%', background: ORIG_BG[o] || 'var(--cel)', borderRadius: 99, boxShadow: o === 'invitacion' ? 'inset 0 0 0 1.5px var(--ink)' : 'none' }} /></div>
            {Object.keys(g.det).length > 0 && <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 8 }}>{Object.entries(g.det).sort((a, b) => b[1] - a[1]).map(([d, n]) => <span key={d} className="chip" style={{ fontSize: 12, padding: '4px 10px' }}>{o === 'invitacion' ? '@' + d : d} · {n}</span>)}</div>}
            {o === 'none' && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Cuentas creadas antes de que se empezara a guardar el origen.</div>}
          </div>
        ))}
      </div>
    </div>
  )
}

// Celu y avisos de cada persona (ver supabase/33_avisos_automaticos.sql)
const CELU = (u) => !u.device ? null : u.device === 'ios' ? (u.installed ? 'iPhone · app instalada' : 'iPhone · Safari') : u.device === 'android' ? (u.installed ? 'Android · app instalada' : 'Android · navegador') : 'Compu'
const AV = { on: ['Activados', '#E6F04A', '#B9C51A'], ios: ['iPhone sin instalar', '#141210', '#141210'], pend: ['Pendientes', '#A9C6F2', '#A9C6F2'], blk: ['Bloqueados', '#E8A3A3', '#D96A6A'], pc: ['En compu', '#C2B9A8', '#C2B9A8'], na: ['Sin dato', 'rgba(20,18,16,.15)', '#ccc'] }
const AV_ONE = { on: 'Activados', ios: 'Falta instalar', pend: 'Pendiente', blk: 'Bloqueados', pc: 'Compu (no se pide)', na: 'Sin dato' }
const AV_SUB = { ios: 'En Safari no se pueden pedir: primero tienen que agregar teca al inicio.', pend: 'Pueden activarlos: tocaron "Ahora no" o todavía no vieron el cartel.', blk: 'Tocaron "No permitir". Solo se destraba desde los ajustes del celu.', pc: 'En compu no se piden.', na: 'No volvieron a abrir teca desde que se empezó a medir.' }
const avOf = (u) => u.has_push ? 'on' : !u.device ? 'na' : u.push_state === 'denied' ? 'blk' : u.device === 'ios' && !u.installed ? 'ios' : u.device === 'desktop' ? 'pc' : 'pend'
function BarCard({ title, rows, total }) {
  const max = Math.max(1, ...rows.map((r) => r.n))
  return (
    <div className="card" style={{ padding: 20 }}>
      <div className="between"><span style={{ fontWeight: 800, fontSize: 17, letterSpacing: '-0.03em' }}>{title}</span><span className="light">{total} personas</span></div>
      <div style={{ marginTop: 14, display: 'grid', gap: 12 }}>
        {rows.filter((r) => r.n).map((r) => (
          <div key={r.l}>
            <div className="between" style={{ fontSize: 14 }}><span style={{ fontWeight: 800 }}>{r.l}</span><b>{r.n}</b></div>
            <div style={{ height: 10, borderRadius: 99, background: 'var(--cell)', marginTop: 6, overflow: 'hidden' }}><div style={{ width: `${(r.n / max) * 100}%`, height: '100%', background: r.bg, borderRadius: 99 }} /></div>
            {r.sub && <div className="muted" style={{ fontSize: 12, marginTop: 5 }}>{r.sub}</div>}
          </div>))}
      </div>
    </div>
  )
}
function PushCards({ users }) {
  const c = {}; users.forEach((u) => { const k = avOf(u); c[k] = (c[k] || 0) + 1 })
  const d = {}; users.forEach((u) => { const k = CELU(u) || 'Sin dato'; d[k] = (d[k] || 0) + 1 })
  const DBG = { 'iPhone · app instalada': '#E6F04A', 'iPhone · Safari': '#141210', 'Android · app instalada': '#A9C6F2', 'Android · navegador': '#7E9CC9', Compu: '#C2B9A8', 'Sin dato': 'rgba(20,18,16,.15)' }
  return (
    <div className="admin-two" style={{ marginTop: 18 }}>
      <BarCard title="Avisos" total={users.length} rows={Object.keys(AV).map((k) => ({ l: AV[k][0], n: c[k] || 0, bg: AV[k][1], sub: AV_SUB[k] }))} />
      <BarCard title="Desde dónde usan teca" total={users.length} rows={Object.keys(DBG).map((k) => ({ l: k, n: d[k] || 0, bg: DBG[k] }))} />
    </div>
  )
}

function UserRow({ u, open, onToggle, canManage, onMenu }) {
  const [items, setItems] = useState(null)
  useEffect(() => { if (open && !items) sb.from('items').select('*').eq('user_id', u.id).order('created_at', { ascending: false }).then(({ data }) => setItems(data || [])) }, [open])
  const p = { name: u.name || u.email, username: u.username, emoji: u.emoji, color: u.color || '#EEE', avatar_url: u.avatar_url }
  return (<>
    <tr onClick={onToggle} onContextMenu={canManage && !u.is_founder ? (e) => { e.preventDefault(); onMenu(u, e.clientX, e.clientY) } : undefined} style={{ cursor: 'pointer', background: open ? 'var(--cell)' : undefined }}>
      <td><div className="row" style={{ gap: 10 }}><Avatar p={p} s={34} /><div><div style={{ fontWeight: 800 }}>{u.name || <span className="muted">sin perfil</span>}{u.is_founder ? <span className="tape" style={{ fontSize: 9, padding: '2px 6px', marginLeft: 8 }}>FUNDADORA</span> : u.admin_perms ? <span className="tape" style={{ fontSize: 9, padding: '2px 6px', marginLeft: 8, background: 'var(--cel)' }}>EQUIPO</span> : null}</div><div className="muted" style={{ fontSize: 12.5 }}>{u.username ? '@' + u.username : ''}</div></div></div></td>
      <td style={{ fontWeight: 300 }}>{u.email}</td>
      <td>{fmt(u.signed_up)}</td>
      <td>{u.last_seen ? timeAgo(u.last_seen) : '—'}</td>
      <td><b>{u.titles}</b> <span className="muted" style={{ fontSize: 12 }}>· {u.books}L {u.movies}P {u.shows}S</span></td>
      <td><span className="row" style={{ gap: 4 }}><Coin s={14} />{u.coins}</span></td>
      <td>{u.friends}</td>
      <OriginCell u={u} />
      <td style={{ fontSize: 12.5, whiteSpace: 'nowrap' }}>{CELU(u) || <span className="muted">—</span>}</td>
      <td style={{ fontSize: 12.5, whiteSpace: 'nowrap' }}><span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: '50%', marginRight: 6, background: AV[avOf(u)][2] }} />{AV_ONE[avOf(u)]}</td>
      {canManage && <td style={{ width: 40, textAlign: 'right' }}>{!u.is_founder && <button type="button" aria-label="Más opciones" className="linkbtn" style={{ fontSize: 20, padding: '2px 8px' }} onClick={(e) => { e.stopPropagation(); const r = e.currentTarget.getBoundingClientRect(); onMenu(u, r.left - 180, r.bottom + 4) }}>⋯</button>}</td>}
    </tr>
    {open && (
      <tr><td colSpan={11} style={{ background: 'var(--cell)', padding: '6px 16px 18px' }}>
        {items === null ? 'Cargando…' : !items.length ? <span className="muted">Todavía no cargó nada.</span> : (
          <div style={{ display: 'flex', gap: 14, overflowX: 'auto', paddingTop: 6 }}>
            {items.map((it) => <div key={it.id} style={{ flex: 'none', width: 92 }}><Cover it={it} w={92} /><div style={{ fontWeight: 800, fontSize: 12.5, marginTop: 6, lineHeight: 1.1 }}>{it.title}</div><div className="muted" style={{ fontSize: 11 }}>{KINDS[it.kind].label} · {fmt(it.created_at)}</div></div>)}
          </div>
        )}
      </td></tr>
    )}
  </>)
}

// Íconos del menú lateral (trazo, heredan el color del texto)
const ICO = {
  resumen: <><rect x="3" y="3" width="7" height="9" rx="2" /><rect x="14" y="3" width="7" height="5" rx="2" /><rect x="14" y="12" width="7" height="9" rx="2" /><rect x="3" y="16" width="7" height="5" rx="2" /></>,
  metas: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /><circle cx="12" cy="12" r="1" /></>,
  usuarios: <><circle cx="9" cy="8" r="4" /><path d="M2 21c0-4 3-6 7-6s7 2 7 6" /><path d="M16 4a4 4 0 0 1 0 8M22 21c0-3-2-5-4-5.5" /></>,
  actividad: <path d="M5 4h3v16H5zM10 4h3v16h-3zM15.5 5l3-.8 3.7 15.5-3 .8z" />,
  impresiones: <><path d="M3 10v4h3l7 5V5L6 10z" /><path d="M17 9a4 4 0 0 1 0 6" /></>,
  mensajes: <><rect x="3" y="5" width="18" height="14" rx="3" /><path d="m3 7 9 6 9-6" /></>,
  comercios: <><path d="M4 9l1.5-5h13L20 9" /><path d="M4 9h16v1.5a2.7 2.7 0 0 1-5.3 0 2.7 2.7 0 0 1-5.4 0 2.7 2.7 0 0 1-5.3 0z" /><path d="M5 13v7h14v-7M10 20v-4h4v4" /></>,
  avisos: <><path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z" /><path d="M10 21h4" /></>,
  links: <><rect x="3" y="9" width="18" height="12" rx="2" /><path d="M12 9v12M3 13h18M12 9C10 4 6 5 7 8M12 9c2-5 6-4 5-1" /></>,
  presupuesto: <><rect x="3" y="6" width="18" height="13" rx="3" /><path d="M16 12.5h2M3 10h18" /></>,
  docs: <><path d="M6 3h8l4 4v14H6z" /><path d="M14 3v4h4M9 12h6M9 16h6" /></>,
}
const Ico = ({ k, s = 18 }) => <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{ICO[k]}</svg>
const ini = (x) => (x || '?').trim().charAt(0).toLowerCase()
const ORIGEN_L = { buscador: 'Del buscador', escrito: 'Escrito a mano', guardados: 'Desde guardados', amigo: 'De un amigo' }
const H2 = { margin: 0, fontWeight: 800, fontSize: 17, letterSpacing: '-0.03em' }

// Donut de origen: cada grupo es un arco
function OriginDonut({ users }) {
  const g = {}; users.forEach((u) => { const o = origOf(u); g[o] = (g[o] || 0) + 1 })
  const rows = Object.entries(g).sort((a, b) => (a[0] === 'none') - (b[0] === 'none') || b[1] - a[1])
  const tot = users.length || 1
  let acc = 0
  const det = {}; users.forEach((u) => { const o = origOf(u), d = origDetail(u); if (d && (o === 'invitacion' || o === 'regalo')) det[(o === 'invitacion' ? '@' : '') + d] = (det[(o === 'invitacion' ? '@' : '') + d] || 0) + 1 })
  const top = Object.entries(det).sort((a, b) => b[1] - a[1]).slice(0, 4)
  return (
    <section className="adm-card">
      <div className="between"><h2 style={H2}>De dónde vienen</h2><span className="adm-tape">{users.length}</span></div>
      <div className="row" style={{ gap: 16, marginTop: 14, alignItems: 'center' }}>
        <svg width="100" height="100" viewBox="0 0 42 42" role="img" aria-label={rows.map(([o, n]) => `${ORIG[o] || o}: ${n}`).join(', ')} style={{ flex: 'none' }}>
          <circle cx="21" cy="21" r="15.9" fill="none" stroke="var(--cell)" strokeWidth="6" />
          {rows.map(([o, n]) => { const p = (n / tot) * 100; const el = <circle key={o} cx="21" cy="21" r="15.9" fill="none" stroke={ORIG_BG[o] || 'var(--cel)'} strokeWidth="6" strokeDasharray={`${p} ${100 - p}`} strokeDashoffset={25 - acc} />; acc += p; return el })}
        </svg>
        <div style={{ flex: 1, minWidth: 0, display: 'grid', gap: 7, fontSize: 13 }}>
          {rows.map(([o, n]) => <div key={o} className="row" style={{ gap: 8 }}><span style={{ width: 10, height: 10, borderRadius: 99, flex: 'none', background: ORIG_BG[o] || 'var(--cel)', boxShadow: 'inset 0 0 0 1.5px var(--ink)' }} /><span style={{ flex: 1, fontWeight: 300 }}>{ORIG[o] || o}</span><b>{n}</b></div>)}
        </div>
      </div>
      {top.length > 0 && <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 12 }}>{top.map(([d, n]) => <span key={d} className="chip" style={{ fontSize: 12, padding: '4px 10px' }}>{d} · {n}</span>)}</div>}
    </section>
  )
}

// Títulos por día: total arriba de cada barra y selector Números / % (en % cada día es su parte de los 14 días)
function DayBars({ items }) {
  const [modo, setModo] = useState(() => { try { return sessionStorage.getItem('teca.adminDias') || 'n' } catch { return 'n' } })
  const pick = (m) => { setModo(m); try { sessionStorage.setItem('teca.adminDias', m) } catch {} }
  const days = [...Array(14)].map((_, i) => { const d = new Date(Date.now() - (13 - i) * DAY); d.setHours(0, 0, 0, 0); return d })
  const per = days.map((d) => { const end = d.getTime() + DAY; const r = { n: 0, book: 0, movie: 0, show: 0 }; items.forEach((it) => { const t = new Date(it.created_at).getTime(); if (t >= d.getTime() && t < end) { r.n++; if (r[it.kind] !== undefined) r[it.kind]++ } }); return r })
  const max = Math.max(1, ...per.map((r) => r.n))
  const tot = per.reduce((a, r) => a + r.n, 0)
  const k = per.reduce((a, r) => ({ book: a.book + r.book, movie: a.movie + r.movie, show: a.show + r.show }), { book: 0, movie: 0, show: 0 })
  const tk = k.book + k.movie + k.show
  const pct = (x, t) => (t ? Math.round((x / t) * 100) : 0)
  const pctMode = modo === 'p'
  const chip = (m, l) => <button type="button" onClick={() => pick(m)} aria-pressed={modo === m} style={{ border: 0, cursor: 'pointer', fontFamily: 'inherit', fontWeight: 800, fontSize: 11.5, padding: '4px 10px', borderRadius: 99, background: modo === m ? 'var(--ink)' : 'transparent', color: modo === m ? 'var(--lim)' : 'var(--ink)' }}>{l}</button>
  return (
    <section className="adm-card">
      <div className="between" style={{ gap: 8 }}>
        <h2 style={H2}>Títulos por día</h2>
        <div className="row" style={{ gap: 8 }}>
          <span role="group" aria-label="Ver en números o porcentaje" style={{ display: 'inline-flex', padding: 2, borderRadius: 99, boxShadow: 'inset 0 0 0 1.5px var(--ink)' }}>{chip('n', 'N°')}{chip('p', '%')}</span>
          <span className="adm-tape" style={{ background: 'var(--cel)' }}>14 DÍAS</span>
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 5, height: 132, marginTop: 14 }}>
        {per.map((r, i) => (
          <div key={i} title={`${days[i].toLocaleDateString('es-AR')}: ${r.n} ${r.n === 1 ? 'título' : 'títulos'} · ${r.book} libros · ${r.movie} pelis · ${r.show} series${tot ? ` · ${pct(r.n, tot)}% de los 14 días` : ''}`} style={{ flex: 1, minWidth: 0, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', gap: 3 }}>
            <span style={{ fontWeight: 800, fontSize: 10, lineHeight: 1, whiteSpace: 'nowrap', letterSpacing: '-0.02em' }}>{pctMode ? `${pct(r.n, tot)}%` : r.n}</span>
            <div style={{ width: '100%', height: `${Math.max(3, (r.n / max) * 84)}%`, background: i === 13 ? 'var(--lim)' : 'var(--cel)', borderRadius: '5px 5px 2px 2px', boxShadow: i === 13 ? 'inset 0 0 0 1.5px var(--ink)' : 'none' }} />
          </div>
        ))}
      </div>
      <div className="between" style={{ fontSize: 11, fontWeight: 300, marginTop: 6 }}><span>{days[0].getDate()}/{days[0].getMonth() + 1}</span><span>Hoy</span></div>
      <div className="row" style={{ gap: 12, fontSize: 12.5, marginTop: 10, flexWrap: 'wrap' }}>
        <span><b>{tot}</b> <span style={{ fontWeight: 300 }}>en total</span></span>
        <span><b>{pctMode ? `${pct(k.book, tk)}%` : k.book}</b> <span style={{ fontWeight: 300 }}>libros</span></span>
        <span><b>{pctMode ? `${pct(k.movie, tk)}%` : k.movie}</b> <span style={{ fontWeight: 300 }}>pelis</span></span>
        <span><b>{pctMode ? `${pct(k.show, tk)}%` : k.show}</b> <span style={{ fontWeight: 300 }}>series</span></span>
      </div>
    </section>
  )
}

const MOTIVO = { idea: 'Una idea', error: 'Algo no anda', otra: 'Otra cosa' }
function Pendientes({ msgs, byId, onOpen }) {
  return (
    <section className="adm-card">
      <div className="between"><h2 style={{ ...H2, display: 'flex', alignItems: 'center', gap: 8 }}>Pendientes {msgs.length > 0 && <span style={{ width: 9, height: 9, borderRadius: 99, background: 'var(--lim)', boxShadow: '0 0 0 1.5px var(--ink)' }} />}</h2><button type="button" className="linkbtn" style={{ fontWeight: 800, fontSize: 12.5, textDecoration: 'underline' }} onClick={onOpen}>Ver todos</button></div>
      <div style={{ display: 'grid', gap: 8, marginTop: 12 }}>
        {!msgs.length && <div style={{ background: 'var(--cell)', borderRadius: 18, padding: '14px 16px', fontSize: 13.5, fontWeight: 300 }}>Nada por responder.</div>}
        {msgs.slice(0, 3).map((m, i) => (
          <button type="button" key={m.id} onClick={onOpen} className="row" style={{ width: '100%', minWidth: 0, boxSizing: 'border-box', fontFamily: 'inherit', color: 'var(--ink)', gap: 10, textAlign: 'left', cursor: 'pointer', border: 0, borderRadius: 18, padding: '10px 12px', background: i === 0 ? 'var(--cell)' : '#fff', boxShadow: i === 0 ? 'none' : 'inset 0 0 0 1.5px var(--ink)' }}>
            <span className="adm-ini" style={{ width: 34, height: 34, fontSize: 18, background: ['var(--lim)', 'var(--cel)', '#F4D8CE'][i] }}>{ini(byId[m.user_id]?.name || m.email)}</span>
            <span style={{ flex: 1, minWidth: 0 }}><span style={{ display: 'block', fontWeight: 800, fontSize: 13 }}>{(byId[m.user_id]?.name || m.email || 'Alguien').split(' ')[0]} · {MOTIVO[m.motivo] || m.motivo || 'Mensaje'}</span><span style={{ display: 'block', fontWeight: 300, fontSize: 12, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{m.body}</span></span>
            <span className="chip" style={{ fontSize: 12, padding: '5px 10px', flex: 'none' }}>Abrir</span>
          </button>
        ))}
      </div>
    </section>
  )
}

const LANZ = new Date('2026-12-14T00:00:00-03:00')
function saludoFecha() {
  const hoy = new Date()
  const f = hoy.toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long' })
  const d = Math.ceil((LANZ - hoy) / DAY)
  return f.charAt(0).toUpperCase() + f.slice(1) + (d > 1 ? ` · faltan ${d} días para el 14/12` : d === 1 ? ' · mañana es el 14/12' : '')
}

export function AdminApp({ session, profile, say }) {
  const [tab, setTab] = useState('resumen')
  const [users, setUsers] = useState(null)
  const [items, setItems] = useState(null)
  const [totalItems, setTotalItems] = useState(null)
  const [recent, setRecent] = useState(null)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(null)
  const [kind, setKind] = useState('all')
  const [como, setComo] = useState('all')
  const [access, setAccess] = useState(null)
  const [menu, setMenu] = useState(null)
  const [perms, setPerms] = useState(null)
  const [borrar, setBorrar] = useState(null)
  const [side, setSide] = useState(() => { try { return localStorage.getItem('teca.adminSide') !== 'cerrado' } catch { return true } })
  const [nuevos, setNuevos] = useState([])
  const [mob, setMob] = useState(() => typeof window !== 'undefined' && window.matchMedia('(max-width: 760px)').matches)
  const [mobMenu, setMobMenu] = useState(false)
  useEffect(() => {
    const mq = window.matchMedia('(max-width: 760px)')
    const on = () => { setMob(mq.matches); if (!mq.matches) setMobMenu(false) }
    mq.addEventListener('change', on); return () => mq.removeEventListener('change', on)
  }, [])
  const toggleSide = () => setSide((v) => { try { localStorage.setItem('teca.adminSide', v ? 'cerrado' : 'abierto') } catch {} return !v })
  const ALL = PERMS.map(([k]) => k)
  // Qué puede hacer esta cuenta en el panel (si todavía no se corrió el SQL 23, vale lo de antes: administradora = todo)
  useEffect(() => {
    sb.rpc('my_access').then(({ data, error }) => setAccess(!error && data ? data : { founder: !!profile?.is_admin, perms: profile?.is_admin ? ALL : [], legacy: true }))
  }, [profile?.is_admin])
  const can = (k) => !!access && (access.founder || access.perms.includes(k))
  const hasAccess = !!access && (access.founder || access.perms.length > 0)
  const loadUsers = () => sb.rpc('admin_users').then(({ data, error }) => setUsers(error || !Array.isArray(data) ? [] : data))
  useEffect(() => {
    if (!access || !can('usuarios')) return
    loadUsers()
    sb.from('items').select('*').order('created_at', { ascending: false }).limit(500).then(({ data }) => setItems(data || []))
    // Conteos sin tope: total exacto y todos los títulos de los últimos 14 días (los 500 de arriba son solo para las listas)
    sb.from('items').select('id', { count: 'exact', head: true }).then(({ count }) => setTotalItems(count ?? null))
    const since = new Date(Date.now() - 15 * DAY).toISOString()
    fetchAllRows((a, b) => sb.from('items').select('id,created_at,kind,imported').gte('created_at', since).order('created_at', { ascending: false }).order('id').range(a, b)).then(setRecent)
  }, [access])
  // Mensajes sin leer: punto en el menú y bloque de Pendientes en el resumen
  useEffect(() => {
    if (!access || !can('mensajes')) return
    sb.from('contact_messages').select('id,user_id,motivo,body,email,created_at').eq('status', 'nuevo').order('created_at', { ascending: false }).limit(50).then(({ data }) => setNuevos(data || []))
  }, [access, tab])
  const byId = useMemo(() => Object.fromEntries((users || []).map((u) => [u.id, u])), [users])

  if (!access) return <p className="body muted" style={{ padding: 40 }}>Cargando…</p>
  if (!hasAccess) return (
    <div style={{ maxWidth: 520, margin: '0 auto', padding: '120px 24px', textAlign: 'center' }}>
      <div className="serif" style={{ fontSize: 80, lineHeight: .8 }}>teca</div>
      <h1 className="h" style={{ fontSize: 30, marginTop: 24 }}>Esta parte es solo para administración</h1>
      <p className="body" style={{ marginTop: 10 }}>Tu cuenta ({session.user.email}) no tiene acceso al panel.</p>
      <a href="/app" className="btn" style={{ marginTop: 24, textDecoration: 'none' }}>Ir a mi teca</a>
    </div>
  )

  const week = Date.now() - 7 * DAY
  const filteredUsers = (users || []).filter((u) => !q || [u.name, u.username, u.email].some((x) => (x || '').toLowerCase().includes(q.toLowerCase())))
  const feed = (items || []).filter((i) => (kind === 'all' || i.kind === kind) && (como === 'all' || (como === 'imp') === !!i.imported))
  // Dos mundos: la app (lo que pasa adentro de teca) y el tablero de trabajo (lo que hacés vos)
  const NEED = { resumen: 'usuarios', metas: 'usuarios', usuarios: 'usuarios', actividad: 'usuarios', impresiones: 'impresiones', avisos: 'avisos', links: 'regalos', presupuesto: 'presupuesto', docs: 'docs', mensajes: 'mensajes', comercios: 'comercios' }
  const GROUPS = {
    app: [['resumen', 'Resumen'], ['metas', 'Metas'], ['usuarios', 'Usuarios'], ['actividad', 'Actividad'], ['impresiones', 'Publicidad'], ['comercios', 'Comercios'], ['mensajes', 'Mensajes'], ['avisos', 'Notificaciones'], ['links', 'Links de regalo']].filter(([k]) => can(NEED[k])),
    work: [['presupuesto', 'Presupuesto'], ['docs', 'Documentos']].filter(([k]) => can(NEED[k])),
  }
  const firstTab = GROUPS.app[0]?.[0] || GROUPS.work[0]?.[0]
  const mine = [...GROUPS.app, ...GROUPS.work].some(([k]) => k === tab)
  if (!mine) { if (firstTab) setTimeout(() => setTab(firstTab)); return null }
  const group = GROUPS.work.some(([k]) => k === tab) ? 'work' : 'app'
  const T = GROUPS[group]
  const LABEL = Object.fromEntries([...GROUPS.app, ...GROUPS.work])
  const nombre = (profile?.name || '').split(' ')[0] || profile?.username || ''
  const full = side || mob
  const irA = (k) => { setTab(k); setMobMenu(false); if (mob) window.scrollTo(0, 0) }
  const navBtn = ([k, l]) => (
    <button key={k} type="button" onClick={() => irA(k)} className={`adm-nav ${tab === k ? 'on' : ''}`} title={full ? undefined : l} aria-label={full ? undefined : l}>
      <Ico k={k} />
      {full && <span style={{ flex: 1 }}>{l}</span>}
      {full && k === 'mensajes' && nuevos.length > 0 && <span className="adm-badge">{nuevos.length}</span>}
      {!full && k === 'mensajes' && nuevos.length > 0 && <span className="dot" style={{ top: 6, right: 6 }} />}
    </button>
  )
  const semana = users ? users.filter((u) => new Date(u.signed_up) > week).length : 0
  const meta = METAS[0]
  const reg = users ? users.filter((u) => !u.is_founder).length : 0
  const pct = Math.min(100, Math.round((reg / meta.meta) * 100))
  return (
    <div className="adm-wrap">
      <div className="adm-mtop">
        <div className="between" style={{ gap: 10 }}>
          <div className="row" style={{ gap: 10 }}>
            <button type="button" className="adm-round" style={{ width: 40, height: 40 }} onClick={() => setMobMenu(true)} aria-label="Abrir el menú"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg></button>
            <span className="serif" style={{ fontSize: 30, lineHeight: 1 }}>teca</span>
            <span style={{ background: 'var(--cell)', borderRadius: 99, fontSize: 10.5, fontWeight: 800, letterSpacing: '.06em', padding: '3px 8px' }}>PANEL</span>
          </div>
          {can('mensajes') && <button type="button" className="adm-pill" style={{ height: 38, padding: '0 12px' }} onClick={() => irA('mensajes')} aria-label={`${nuevos.length} mensajes sin leer`}><Ico k="avisos" s={15} />{nuevos.length}{nuevos.length > 0 && <span style={{ width: 8, height: 8, borderRadius: 99, background: 'var(--lim)', boxShadow: '0 0 0 1.5px var(--ink)' }} />}</button>}
        </div>
        <div className="adm-chips">
          {[...GROUPS.app, ...GROUPS.work].map(([k, l]) => <button key={k} type="button" ref={tab === k ? (el) => el && el.scrollIntoView({ block: 'nearest', inline: 'center' }) : undefined} className={`adm-chip ${tab === k ? 'on' : ''}`} onClick={() => irA(k)}>{l}{k === 'mensajes' && nuevos.length > 0 ? ` · ${nuevos.length}` : ''}</button>)}
        </div>
      </div>
      {mobMenu && <div className="adm-scrim" onClick={() => setMobMenu(false)} />}
      <div className="adm-shell">
        <aside className={`adm-side ${full ? '' : 'mini'} ${mobMenu ? 'open' : ''}`} aria-hidden={mob && !mobMenu ? true : undefined}>
          <div className="between" style={{ gap: 8, marginBottom: 18, paddingLeft: 4, flexDirection: full ? 'row' : 'column' }}>
            <div className="row" style={{ gap: 10 }}>
              <span className="adm-logo">t</span>
              {full && <div><div className="serif" style={{ fontSize: 30, lineHeight: .8 }}>teca</div><div style={{ fontSize: 10, fontWeight: 800, letterSpacing: '.08em', marginTop: 4 }}>PANEL</div></div>}
            </div>
            <button type="button" className="adm-round" onClick={mob ? () => setMobMenu(false) : toggleSide} aria-label={mob ? 'Cerrar el menú' : side ? 'Plegar el menú' : 'Desplegar el menú'}><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true"><path d={mob ? 'M6 6l12 12M18 6 6 18' : side ? 'M15 6l-6 6 6 6' : 'M9 6l6 6-6 6'} /></svg></button>
          </div>
          {GROUPS.app.length > 0 && full && <div className="adm-group">La app</div>}
          {GROUPS.app.map(navBtn)}
          {GROUPS.work.length > 0 && full && <div className="adm-group" style={{ paddingTop: 18 }}>Tablero de trabajo</div>}
          {GROUPS.work.length > 0 && !full && <div style={{ height: 1, background: 'rgba(20,18,16,.12)', margin: '10px 8px' }} />}
          {GROUPS.work.map(navBtn)}
          <div style={{ flex: 1, minHeight: 24 }} />
          <div className="row" style={{ gap: 10, padding: '0 4px 12px', justifyContent: full ? 'flex-start' : 'center' }}>
            <Avatar p={profile} s={34} />
            {full && <div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 800, fontSize: 13.5 }}>{profile?.name || nombre}</div><button type="button" className="linkbtn" style={{ fontWeight: 300, fontSize: 12.5, padding: 0 }} onClick={() => sb.auth.signOut()}>Salir</button></div>}
          </div>
          <a href="/app" className="adm-go">{full ? 'Ir a la app →' : '→'}</a>
        </aside>

        <main className="adm-main">
          {tab === 'resumen' ? (
            <header className="adm-top">
              <div className="row" style={{ gap: 14 }}>
                <span className="adm-ini" style={{ width: 52, height: 52, fontSize: 28, background: 'var(--cel)', boxShadow: 'inset 0 0 0 1.5px var(--ink)' }}>{ini(nombre)}</span>
                <div><h1 style={{ margin: 0, fontSize: 26, fontWeight: 800, letterSpacing: '-0.04em', lineHeight: 1.05 }}>Hola, {nombre}</h1><div style={{ fontWeight: 300, fontSize: 14, marginTop: 3 }}>{saludoFecha()}</div></div>
              </div>
              {can('mensajes') && <button type="button" className="adm-pill" onClick={() => setTab('mensajes')} aria-label={`${nuevos.length} mensajes sin leer`}><Ico k="avisos" s={16} />{nuevos.length}{nuevos.length > 0 && <span style={{ width: 9, height: 9, borderRadius: 99, background: 'var(--lim)', boxShadow: '0 0 0 1.5px var(--ink)' }} />}</button>}
            </header>
          ) : (
            <header className="adm-top"><h1 style={{ margin: 0, fontSize: 28, fontWeight: 800, letterSpacing: '-0.04em' }}>{LABEL[tab]}</h1></header>
          )}
          <div style={{ marginTop: 22 }}>
      {tab === 'mensajes' ? <MessagesPanel users={users} say={say} /> : tab === 'comercios' ? <ComerciosPanel say={say} /> : tab === 'presupuesto' ? <BudgetPanel say={say} /> : tab === 'docs' ? <DocsPanel say={say} /> : tab === 'impresiones' ? <AdsPanel say={say} /> : tab === 'avisos' ? <PushPanel session={session} say={say} /> : tab === 'metas' ? <MetasPanel users={users} /> : (!users || !items) && tab !== 'links' ? <p className="body muted">Cargando…</p> : tab === 'resumen' ? (<>
        <div className="adm-row2">
          <section className="adm-card cell" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="between" style={{ flexWrap: 'wrap', gap: 10 }}><span className="adm-tape" style={{ transform: 'rotate(-2deg)' }}>ESTA SEMANA</span><a href="https://www.appteca.com.ar" target="_blank" rel="noreferrer" style={{ fontWeight: 800, fontSize: 13, color: 'var(--ink)' }}>www.appteca.com.ar</a></div>
            <div>
              <div style={{ fontWeight: 300, fontSize: 15 }}>Personas en teca</div>
              <div className="row" style={{ gap: 12, flexWrap: 'wrap', alignItems: 'baseline', marginTop: 4 }}><span style={{ fontSize: 64, fontWeight: 800, letterSpacing: '-0.05em', lineHeight: .9 }}>{users.length}</span><span className="adm-ink-chip">+{semana} esta semana</span></div>
            </div>
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              <span className="adm-white-chip"><b>{users.filter((u) => u.last_seen && new Date(u.last_seen) > week).length}</b> activas</span>
              <span className="adm-white-chip"><b>{users.filter((u) => ['regalo', 'invitacion'].includes(origOf(u))).length}</b> por link o invitación</span>
              <span className="adm-white-chip"><b>{users.filter((u) => u.has_push).length}</b> con avisos</span>
            </div>
            <div className="row" style={{ gap: 10, flexWrap: 'wrap', marginTop: 'auto' }}>
              <button type="button" className="adm-btn ink" onClick={() => setTab('usuarios')}>Ver usuarios</button>
              {can('regalos') && <button type="button" className="adm-btn" onClick={() => setTab('links')}>+ Link de regalo</button>}
              {can('avisos') && <button type="button" className="adm-btn" onClick={() => setTab('avisos')}>Mandar aviso</button>}
            </div>
          </section>
          <section className="adm-card" style={{ background: 'var(--lim)', display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="between"><span className="adm-ink-chip" style={{ fontSize: 11.5 }}>META AL 22/4</span><button type="button" className="linkbtn" style={{ fontWeight: 800, fontSize: 13, textDecoration: 'underline' }} onClick={() => setTab('metas')}>Metas</button></div>
            <div>
              <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.06em' }}>PERSONAS REGISTRADAS</div>
              <div className="row" style={{ gap: 10, alignItems: 'baseline', flexWrap: 'wrap' }}><span style={{ fontSize: 44, fontWeight: 800, letterSpacing: '-0.05em', lineHeight: 1 }}>{pct}%</span><span style={{ fontSize: 14 }}><b>{reg}</b> <span style={{ fontWeight: 300 }}>de {meta.meta} · piso {meta.piso}</span></span></div>
            </div>
            <div style={{ position: 'relative', height: 12, borderRadius: 99, background: '#fff', boxShadow: 'inset 0 0 0 1.5px var(--ink)', overflow: 'hidden' }}><div style={{ width: `${pct}%`, height: '100%', background: 'var(--ink)' }} /><div style={{ position: 'absolute', top: 0, bottom: 0, left: `${(meta.piso / meta.meta) * 100}%`, width: 2, background: 'var(--ink)' }} /></div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
              <div className="adm-mini"><div className="adm-mini-l">TÍTULOS CARGADOS</div><div className="adm-mini-n">{totalItems ?? items.length}</div></div>
              <div className="adm-mini" style={{ background: 'var(--cel)' }}><div className="adm-mini-l">ESTA SEMANA</div><div className="adm-mini-n">{(recent || items).filter((i) => new Date(i.created_at) > week).length}</div></div>
            </div>
          </section>
        </div>
        <div className="adm-row3">
          <OriginDonut users={users} />
          <DayBars items={recent || items} />
          {can('mensajes') && <Pendientes msgs={nuevos} byId={byId} onOpen={() => setTab('mensajes')} />}
        </div>
        <div className="adm-row2" style={{ marginTop: 18 }}>
          <section className="adm-card">
            <div className="between" style={{ marginBottom: 6 }}><h2 style={H2}>Últimos en sumarse</h2><button type="button" className="linkbtn" style={{ fontWeight: 800, fontSize: 12.5, textDecoration: 'underline' }} onClick={() => setTab('usuarios')}>Usuarios</button></div>
            {users.slice(0, 6).map((u) => <div key={u.id} className="row" style={{ gap: 12, padding: '9px 0', borderBottom: '1px solid var(--line)' }}><Avatar p={{ ...u, color: u.color || '#EEE' }} s={32} /><div style={{ flex: 1, minWidth: 0, fontSize: 14 }}><b>{u.name || u.email}</b> <span style={{ fontWeight: 300, fontSize: 13 }}>{u.username ? '@' + u.username : 'sin perfil todavía'}</span></div><span className="adm-tag" style={{ background: ORIG_BG[origOf(u)] === '#141210' ? 'var(--cell)' : ORIG_BG[origOf(u)] }}>{ORIG[origOf(u)]}</span><span style={{ fontWeight: 300, fontSize: 12.5, minWidth: 52, textAlign: 'right' }}>{timeAgo(u.signed_up)}</span></div>)}
          </section>
          <section className="adm-card">
            <div className="between" style={{ marginBottom: 6 }}><h2 style={H2}>Lo último que se cargó</h2><button type="button" className="linkbtn" style={{ fontWeight: 800, fontSize: 12.5, textDecoration: 'underline' }} onClick={() => setTab('actividad')}>Actividad</button></div>
            {items.slice(0, 6).map((it) => <div key={it.id} className="row" style={{ gap: 12, padding: '7px 0', borderBottom: '1px solid var(--line)' }}><Cover it={it} w={26} /><div style={{ flex: 1, minWidth: 0 }}><div style={{ fontWeight: 800, fontSize: 14 }}>{it.title}</div><div style={{ fontWeight: 300, fontSize: 12.5 }}>{byId[it.user_id]?.name || ''} · {KINDS[it.kind].label}</div></div><span style={{ fontWeight: 300, fontSize: 12.5 }}>{timeAgo(it.created_at)}</span></div>)}
          </section>
        </div>
        <PushCards users={users} />
      </>) : tab === 'usuarios' ? (<>
        <input className="input" style={{ maxWidth: 360 }} value={q} onChange={(e) => setQ(e.target.value)} placeholder="Buscar por nombre, usuario o mail" />
        <div style={{ overflowX: 'auto', marginTop: 16 }}>
          <table className="admin-table">
            <thead><tr><th>Persona</th><th>Mail</th><th>Se sumó</th><th>Última vez</th><th>Títulos</th><th>Tecoins</th><th>Amigos</th><th>De dónde viene</th><th>Celu</th><th>Avisos</th>{access.founder && !access.legacy && <th />}</tr></thead>
            <tbody>{filteredUsers.map((u) => <UserRow key={u.id} u={u} open={open === u.id} onToggle={() => setOpen(open === u.id ? null : u.id)} canManage={access.founder && !access.legacy} onMenu={(usr, x, y) => setMenu({ u: usr, x, y })} />)}</tbody>
          </table>
        </div>
        <p className="muted" style={{ fontSize: 13, marginTop: 10 }}>Tocá una fila para ver lo que cargó esa persona.{access.founder && !access.legacy ? ' Clic derecho en una persona (o el botón ⋯) para sumarla al equipo y elegir qué puede ver.' : ''}</p>
        {menu && <RowMenu m={menu} onClose={() => setMenu(null)} onPick={(u) => { setMenu(null); setPerms(u) }} onBorrar={(u) => { setMenu(null); setBorrar(u) }} />}
        {perms && <PermsModal u={perms} say={say} onClose={() => setPerms(null)} onSaved={() => { setPerms(null); loadUsers() }} />}
        {borrar && <BorrarModal u={borrar} say={say} onClose={() => setBorrar(null)} onDone={() => { setBorrar(null); loadUsers() }} />}
      </>) : tab === 'actividad' ? (<>
        <CargasPanel items={recent || items} byId={byId} />
        <h2 style={{ ...H2, margin: '30px 0 12px' }}>Lo último que se cargó</h2>
        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
          {[['all', 'todo'], ['book', 'libros'], ['movie', 'pelis'], ['show', 'series']].map(([k, l]) => <button key={k} className={`chip ${kind === k ? 'lim' : ''}`} onClick={() => setKind(k)}>{l}</button>)}
          <span style={{ width: 1.5, alignSelf: 'stretch', background: 'rgba(20,18,16,.2)', margin: '0 6px' }} />
          {[['all', 'de todo tipo'], ['mano', 'a mano'], ['imp', 'importados']].map(([k, l]) => <button key={k} className={`chip ${como === k ? 'lim' : ''}`} onClick={() => setComo(k)}>{l}</button>)}
        </div>
        <div className="admin-feed" style={{ marginTop: 16 }}>
          {feed.map((it) => { const u = byId[it.user_id]; return (
            <div key={it.id} className="card row" style={{ alignItems: 'flex-start', gap: 14 }}>
              <Cover it={it} w={64} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div className="row" style={{ gap: 8 }}><Avatar p={{ ...u, color: u?.color || '#EEE' }} s={22} /><span style={{ fontSize: 13 }}><b>{u?.name}</b> <span className="muted">· {timeAgo(it.created_at)}</span></span></div>
                <div style={{ fontWeight: 800, fontSize: 18, letterSpacing: '-0.03em', marginTop: 6 }}>{it.title}</div>
                <div className="muted" style={{ fontSize: 12.5, margin: '2px 0 6px' }}>{[KINDS[it.kind].label, it.creator, it.platform].filter(Boolean).join(' · ')}</div>
                <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}><Stars n={it.stars || 0} s={13} />{it.imported ? <span className="adm-tag adm-origen" style={{ background: 'var(--lim)', boxShadow: 'inset 0 0 0 1.5px var(--ink)' }}>Importado · {it.kind === 'book' ? 'Goodreads' : 'Letterboxd'}</span> : ORIGEN_L[it.origen] && <span className="adm-tag adm-origen" style={{ background: 'var(--cell)' }}>{ORIGEN_L[it.origen]}</span>}</div>
                {it.review && <div style={{ marginTop: 6 }}><Review text={it.review} lines={3} size={14} /></div>}
              </div>
            </div>) })}
        </div>
      </>) : <GiftsPanel uid={session.user.id} say={say} wide />}
          </div>
        </main>
      </div>
      <nav className="adm-mbar" aria-label="Secciones principales">
        {['resumen', 'usuarios', 'actividad', 'mensajes', 'avisos'].map((k) => [k, LABEL[k]]).filter(([, l]) => l).map(([k, l]) => (
          <button key={k} type="button" className={tab === k ? 'on' : ''} onClick={() => irA(k)} aria-label={l} aria-current={tab === k ? 'page' : undefined}>
            <Ico k={k} s={19} />{k === 'mensajes' && nuevos.length > 0 && <span className="dot" style={{ top: 8, right: 8 }} />}
          </button>
        ))}
      </nav>
    </div>
  )
}

function PushPanel({ session, say }) {
  const [mode, setMode] = useState('now')
  return (<>
    <div className="row" style={{ gap: 0, background: 'var(--cell)', borderRadius: 99, padding: 4, width: 'fit-content', marginBottom: 22 }}>
      {[['now', 'Mandar ahora'], ['auto', 'Automáticas']].map(([k, l]) => <button key={k} onClick={() => setMode(k)} style={{ border: 0, borderRadius: 99, padding: '9px 18px', fontWeight: 800, fontSize: 14.5, letterSpacing: '-0.02em', cursor: 'pointer', background: mode === k ? 'var(--ink)' : 'transparent', color: mode === k ? 'var(--lim)' : 'var(--ink)' }}>{l}</button>)}
    </div>
    {mode === 'auto' ? <AutoPanel say={say} /> : <PushNow session={session} say={say} />}
  </>)
}

function PushNow({ session, say }) {
  const [count, setCount] = useState(null)
  const [title, setTitle] = useState('')
  const [body, setBody] = useState('')
  const [url, setUrl] = useState('/app')
  const [busy, setBusy] = useState(false)
  const [last, setLast] = useState(null)
  useEffect(() => { sb.rpc('admin_push_count').then(({ data }) => setCount(data ?? 0)) }, [])
  async function send(e) {
    e.preventDefault()
    if (!confirm(`¿Mandar este aviso a ${count} personas?`)) return
    setBusy(true)
    const r = await fetch('/api/push', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ title, body, url }) })
    const j = await r.json().catch(() => ({}))
    setBusy(false)
    if (!r.ok) return say(j.error || 'No se pudo mandar')
    setLast(j); setTitle(''); setBody('')
  }
  return (
    <div className="adm-split" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 440px) minmax(0, 1fr)', gap: 40, alignItems: 'start' }}>
      <form onSubmit={send}>
        <Stat n={count ?? '…'} label="Personas con avisos activados" sub="Les llega al celu, aunque tengan la app cerrada" bg="#E6F04A" />
        <label className="field"><span className="light">Título · hasta 80 caracteres</span><input className="input" maxLength={80} required value={title} onChange={(e) => setTitle(e.target.value)} placeholder="¡Llegó el ranking del año! 🏆" /></label>
        <label className="field"><span className="light">Texto · hasta 200 caracteres</span><textarea className="input" maxLength={200} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Armá tu top 3 de libros, pelis y series de 2026." /></label>
        <div className="field"><span className="light">Al tocarla, abre</span><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{[['/app', 'Mi teca'], ['/app?tab=friends', 'Amigos'], ['/app?tab=rank', 'Ranking'], ['/app?tab=me', 'Mi perfil']].map(([u, l]) => <button type="button" key={u} className={`chip ${url === u ? 'on' : ''}`} onClick={() => setUrl(u)}>{l}</button>)}</div></div>
        <div style={{ marginTop: 18 }}><button className="btn" disabled={busy || !count}>{busy ? 'Mandando…' : 'Mandar aviso'}</button></div>
        {last && <p className="body" style={{ fontSize: 14, marginTop: 12 }}>Listo: llegó a {last.sent} {last.sent === 1 ? 'celu' : 'celus'}{last.gone ? ` (${last.gone} ya no tenían la app y los sacamos de la lista)` : ''}.</p>}
      </form>
      <div>
        <div className="light">Así se ve en el celu</div>
        <div style={{ marginTop: 10, maxWidth: 380, background: 'rgba(245,245,245,.95)', borderRadius: 22, padding: 14, boxShadow: '0 10px 30px -10px rgba(0,0,0,.3)', display: 'flex', gap: 12 }}>
          <img src="/icons/icon-192.png" alt="" style={{ width: 38, height: 38, borderRadius: 9 }} />
          <div style={{ flex: 1, minWidth: 0 }}><div className="between"><b style={{ fontSize: 14 }}>{title || 'Título del aviso'}</b><span className="muted" style={{ fontSize: 12 }}>ahora</span></div><div style={{ fontSize: 14, fontWeight: 300, marginTop: 2 }}>{body || 'El texto aparece acá.'}</div></div>
        </div>
        <p className="muted" style={{ fontSize: 13, marginTop: 14, lineHeight: 1.45 }}>Les llega a quienes tocaron “activar” en la app. En iPhone, solo si tienen teca agregada al inicio. Mandá pocos y que valgan la pena: si son muchos, la gente los apaga.</p>
      </div>
    </div>
  )
}
