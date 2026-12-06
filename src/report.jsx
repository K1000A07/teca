import { useEffect, useState } from 'react'
import { sb } from './supabase.js'
import { Sheet, Back, Avatar } from './ui.jsx'

// Motivos de reporte: los mismos para reseñas y personas
export const MOTIVOS_REPORTE = [
  ['spam', 'Spam o publicidad'],
  ['insulto', 'Insultos o acoso'],
  ['spoiler', 'Spoiler sin aviso'],
  ['inapropiado', 'Contenido inapropiado'],
  ['otro', 'Otro'],
]

// Botón ⋯ con menú: "Reportar" y "Bloquear". kind: 'reseña' (con item) o 'persona'.
// onDone: se llama después de bloquear (por ejemplo, para salir de la teca de esa persona).
export function MasMenu({ ctx, person, item, kind = 'persona', onDone }) {
  const [open, setOpen] = useState(false)
  const [reportando, setReportando] = useState(false)
  const [bloqueando, setBloqueando] = useState(false)
  const esReseña = kind === 'reseña'
  return (
    <>
      <div style={{ position: 'relative', flex: 'none' }}>
        <button aria-label="Más opciones" aria-haspopup="menu" aria-expanded={open} onClick={(e) => { e.stopPropagation(); setOpen((o) => !o) }}
          style={{ border: 0, background: 'none', padding: '2px 4px', fontSize: 20, fontWeight: 800, lineHeight: 1, letterSpacing: '0.08em', color: 'var(--ink)', cursor: 'pointer' }}>⋯</button>
        {open && (<>
          <div onClick={(e) => { e.stopPropagation(); setOpen(false) }} style={{ position: 'fixed', inset: 0, zIndex: 40 }} />
          <div role="menu" style={{ position: 'absolute', right: 0, top: 40, zIndex: 41, background: '#fff', borderRadius: 16, boxShadow: 'inset 0 0 0 1.5px var(--ink)', minWidth: 210, overflow: 'hidden' }}>
            <button role="menuitem" onClick={(e) => { e.stopPropagation(); setOpen(false); setReportando(true) }} className="between" style={menuItem}>{esReseña ? 'Reportar reseña' : 'Reportar persona'}</button>
            <button role="menuitem" onClick={(e) => { e.stopPropagation(); setOpen(false); setBloqueando(true) }} className="between" style={{ ...menuItem, color: '#B4321E', borderBottom: 0 }}>Bloquear a {person?.name?.split(' ')[0] || 'esta persona'}</button>
          </div>
        </>)}
      </div>
      {reportando && <ReportSheet ctx={ctx} person={person} item={item} kind={kind} onClose={() => setReportando(false)} />}
      {bloqueando && <BlockSheet ctx={ctx} person={person} onClose={() => setBloqueando(false)} onDone={onDone} />}
    </>
  )
}
const menuItem = { width: '100%', border: 0, background: '#fff', padding: '13px 16px', fontSize: 15, fontWeight: 800, letterSpacing: '-0.02em', textAlign: 'left', borderBottom: '1px solid var(--line)' }

export function ReportSheet({ ctx, person, item, kind, onClose }) {
  const [motivo, setMotivo] = useState(null)
  const [enviando, setEnviando] = useState(false)
  async function enviar() {
    if (!motivo || enviando) return
    setEnviando(true)
    const { error } = await sb.from('reports').insert({ kind, item_id: item?.id || null, target_user: person?.id || item?.user_id || null, motivo })
    setEnviando(false)
    if (error) return ctx.say('No se pudo mandar el reporte')
    ctx.say('Gracias, lo revisamos')
    onClose()
  }
  return (
    <Sheet onClose={onClose}>
      <h2 className="h" style={{ fontSize: 26 }}>{kind === 'reseña' ? '¿Qué pasa con esta reseña?' : `¿Qué pasa con ${person?.name?.split(' ')[0] || 'esta persona'}?`}</h2>
      <p className="body muted" style={{ fontSize: 14, marginTop: 6 }}>El reporte es anónimo para la otra persona. Lo ve el equipo de teca.</p>
      <div style={{ marginTop: 12 }} role="radiogroup">
        {MOTIVOS_REPORTE.map(([k, l]) => (
          <button key={k} role="radio" aria-checked={motivo === k} onClick={() => setMotivo(k)} className="row" style={{ width: '100%', border: 0, background: 'none', padding: '12px 0', borderBottom: '1px solid var(--line)', fontSize: 15, fontWeight: motivo === k ? 800 : 300, textAlign: 'left', color: 'inherit', gap: 12 }}>
            <span style={{ width: 18, height: 18, borderRadius: '50%', flex: 'none', boxShadow: 'inset 0 0 0 1.5px var(--ink)', background: motivo === k ? 'var(--lim)' : '#fff' }} />{l}
          </button>
        ))}
      </div>
      <button className="btn" style={{ marginTop: 16 }} disabled={!motivo || enviando} onClick={enviar}>{enviando ? 'Mandando…' : 'Enviar reporte'}</button>
      <button className="btn white" style={{ marginTop: 8 }} onClick={onClose}>Cancelar</button>
    </Sheet>
  )
}

export function BlockSheet({ ctx, person, onClose, onDone }) {
  const nombre = person?.name?.split(' ')[0] || 'esta persona'
  async function bloquear() {
    const { error } = await sb.from('blocks').insert({ blocker: ctx.uid, blocked: person.id })
    if (error && error.code !== '23505') return ctx.say('No se pudo bloquear')
    // Si eran amigos, se corta la amistad
    const rel = ctx.friendships.find((f) => f.requester === person.id || f.addressee === person.id)
    if (rel) await sb.from('friendships').delete().eq('id', rel.id)
    ctx.say(`Bloqueaste a ${nombre}`)
    onClose(); onDone?.(); ctx.reload()
  }
  return (
    <Sheet onClose={onClose}>
      <h2 className="h" style={{ fontSize: 26 }}>¿Bloquear a {nombre}?</h2>
      <p className="body" style={{ fontSize: 15, marginTop: 10 }}>No va a ver tus títulos ni tu perfil, y vos tampoco los de {nombre}. Si eran amigos, deja de serlo. Podés desbloquearla cuando quieras desde Ajustes.</p>
      <button className="btn" style={{ marginTop: 16, background: '#B4321E', color: '#fff', boxShadow: 'none' }} onClick={bloquear}>Bloquear</button>
      <button className="btn white" style={{ marginTop: 8 }} onClick={onClose}>Cancelar</button>
    </Sheet>
  )
}

// Pantalla de una cuenta suspendida: lo único que ve la persona, con el motivo
export function Suspendida({ profile }) {
  return (
    <div className="pad" style={{ paddingTop: 70 }}>
      <h1 className="h" style={{ fontSize: 34 }}>Tu cuenta está suspendida</h1>
      <p className="body" style={{ marginTop: 14 }}>Motivo: {profile.suspendida_motivo || 'no cumple las reglas de convivencia de teca'}.</p>
      <p className="body muted" style={{ marginTop: 10 }}>Mientras dure, no podés usar teca y tus títulos no los ven otras personas. Si creés que es un error, escribinos a contactoappteca@gmail.com.</p>
      <button className="btn white" style={{ marginTop: 24 }} onClick={() => sb.auth.signOut()}>Cerrar sesión</button>
    </div>
  )
}

// Ajustes › Usuarios bloqueados: lista y desbloquear
export function Bloqueados({ ctx }) {
  const [rows, setRows] = useState(null)
  useEffect(() => {
    sb.from('blocks').select('blocked, created_at, profiles!blocked(id, name, username, emoji, color, avatar_url)').eq('blocker', ctx.uid).order('created_at', { ascending: false })
      .then(({ data, error }) => setRows(error ? 'error' : data || []))
  }, [ctx.uid])
  async function desbloquear(id, nombre) {
    const { error } = await sb.from('blocks').delete().eq('blocker', ctx.uid).eq('blocked', id)
    if (error) return ctx.say('No se pudo desbloquear')
    setRows((rs) => rs.filter((r) => r.blocked !== id))
    ctx.say(`Desbloqueaste a ${nombre}`); ctx.reload()
  }
  return (<>
    <Back onBack={ctx.back} title="Bloqueados" />
    <div className="pad" style={{ paddingBottom: 40 }}>
      <h1 className="h" style={{ fontSize: 28 }}>Usuarios bloqueados</h1>
      <p className="body muted" style={{ fontSize: 14, marginTop: 8 }}>Mientras estén bloqueados, no ven tu teca y vos no ves la de ellos.</p>
      {rows === null && <p className="body muted" style={{ marginTop: 18 }}>Cargando…</p>}
      {rows === 'error' && <p className="body" style={{ marginTop: 18 }}>No se pudo cargar la lista.</p>}
      {Array.isArray(rows) && !rows.length && <p className="body muted" style={{ marginTop: 18 }}>No bloqueaste a nadie.</p>}
      {Array.isArray(rows) && rows.map((r) => {
        const p = r.profiles || { id: r.blocked, name: 'Cuenta eliminada' }
        return (
          <div key={r.blocked} className="row" style={{ gap: 12, padding: '13px 0', borderBottom: '1px solid var(--line)' }}>
            <Avatar p={p} s={40} />
            <div style={{ flex: 1, minWidth: 0 }}><b style={{ fontSize: 15 }}>{p.name || 'Sin nombre'}</b>{p.username && <div className="light" style={{ letterSpacing: '.1em' }}>@{p.username}</div>}</div>
            <button className="chip" onClick={() => desbloquear(r.blocked, p.name || 'esa persona')}>Desbloquear</button>
          </div>
        )
      })}
    </div>
  </>)
}
