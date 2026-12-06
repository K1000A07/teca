import { useEffect, useState } from 'react'
import { sb } from '../supabase.js'
import { MOTIVOS } from './Contact.jsx'
import { MOTIVOS_REPORTE } from '../report.jsx'
import { mailResuelto } from '../../api/_mail-resuelto.js'

// Panel › Mensajes: lo que llega del formulario "Escribinos" (también llega por mail a contactoappteca@gmail.com).
// Abrir un mensaje nuevo lo pasa a Leído. Al marcarlo Resuelto se puede elegir avisarle a la persona por mail.
const MOT = Object.fromEntries(MOTIVOS)
const MOT_BG = { idea: 'var(--lim)', error: '#F6C9C2', otra: 'var(--cel)' }
const ESTADOS = [['nuevo', 'Nuevos'], ['leido', 'Leídos'], ['resuelto', 'Resueltos']]
const fecha = (d) => new Date(d).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const modal = { position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(20,18,16,.45)', display: 'grid', placeItems: 'center', padding: 20 }
const box = { background: '#fff', borderRadius: 24, padding: 24, width: '100%', maxHeight: '90vh', overflowY: 'auto' }

function MensajesList({ users, say }) {
  const [msgs, setMsgs] = useState(null)
  const [filtro, setFiltro] = useState('nuevo')
  const [open, setOpen] = useState(null)
  const [big, setBig] = useState(null)
  const load = () => sb.from('contact_messages').select('*').order('created_at', { ascending: false }).limit(300)
    .then(({ data, error }) => setMsgs(error ? 'error' : data || []))
  useEffect(() => { load() }, [])
  const byId = Object.fromEntries((users || []).map((u) => [u.id, u]))

  async function setEstado(m, status, extra = {}) {
    setMsgs((xs) => xs.map((x) => (x.id === m.id ? { ...x, status, ...extra } : x)))
    const { error } = await sb.from('contact_messages').update({ status }).eq('id', m.id)
    if (error) { say?.('No se pudo guardar'); load() }
  }
  function abrir(m) {
    setOpen(m.id)
    if (m.status === 'nuevo') setEstado(m, 'leido')
  }

  if (msgs === null) return <p className="body muted">Cargando…</p>
  if (msgs === 'error') return <p className="body">No se pudieron cargar. Si es la primera vez, falta correr <b>supabase/32_contacto.sql</b> en Supabase.</p>
  const cuenta = (k) => msgs.filter((m) => m.status === k).length
  const lista = msgs.filter((m) => m.status === filtro)
  const actual = msgs.find((m) => m.id === open)

  return (<>
    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
      {ESTADOS.map(([k, l]) => <button key={k} className={`chip ${filtro === k ? 'on' : ''}`} onClick={() => setFiltro(k)}>{l} · {cuenta(k)}</button>)}
    </div>
    {!lista.length && <p className="body muted" style={{ marginTop: 20 }}>{filtro === 'nuevo' ? 'No hay mensajes nuevos.' : 'No hay mensajes acá.'}</p>}
    <div className="admin-feed" style={{ marginTop: 18 }}>
      {lista.map((m) => {
        const u = byId[m.user_id] || {}
        return (
          <button key={m.id} onClick={() => abrir(m)} style={{ textAlign: 'left', border: 0, cursor: 'pointer', background: m.status === 'nuevo' ? '#fff' : 'var(--cell)', borderRadius: 20, padding: 18, boxShadow: m.status === 'nuevo' ? 'inset 0 0 0 1.5px var(--ink)' : 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="between" style={{ gap: 8, width: '100%' }}>
              <span style={{ background: MOT_BG[m.motivo], borderRadius: 99, padding: '3px 10px', fontWeight: 800, fontSize: 12 }}>{MOT[m.motivo] || m.motivo}</span>
              <span className="light" style={{ letterSpacing: '.08em' }}>{fecha(m.created_at)}</span>
            </div>
            <p className="body" style={{ margin: 0, fontSize: 15, display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>{m.body}</p>
            <div style={{ fontSize: 13, fontWeight: 300 }}><b style={{ fontWeight: 800 }}>{u.name || 'Sin nombre'}</b>{u.username ? ` · @${u.username}` : ''}{m.photos?.length ? ` · ${m.photos.length} foto${m.photos.length > 1 ? 's' : ''}` : ''}</div>
            {m.status === 'resuelto' && <span className="light" style={{ letterSpacing: '.08em' }}>{m.notified_at ? 'Se le avisó por mail' : 'Sin aviso por mail'}</span>}
          </button>
        )
      })}
    </div>
    {actual && <Detalle m={actual} u={byId[actual.user_id] || {}} onClose={() => setOpen(null)} onBig={setBig} setEstado={setEstado} say={say} />}
    {big && <div onClick={() => setBig(null)} style={{ ...modal, zIndex: 80, background: 'rgba(20,18,16,.8)', cursor: 'zoom-out' }}><img src={big} alt="" style={{ maxWidth: '100%', maxHeight: '90vh', borderRadius: 16 }} /></div>}
  </>)
}

function Detalle({ m, u, onClose, onBig, setEstado, say }) {
  const [resolviendo, setResolviendo] = useState(false)
  const [avisar, setAvisar] = useState(false)
  const [preview, setPreview] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const nombre = (u.name || '').split(' ')[0]

  async function confirmar() {
    setEnviando(true)
    let extra = {}
    if (avisar) {
      const token = (await sb.auth.getSession()).data.session?.access_token
      const r = await fetch('/api/contacto?tipo=resuelto', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ id: m.id }) }).then((x) => x.json()).catch(() => ({}))
      if (r.ok) { extra = { notified_at: new Date().toISOString() }; say?.('Listo, le llegó el mail') }
      else say?.(`No se mandó el mail${r.motivo ? `: ${r.motivo}` : ''}. Quedó como resuelto igual.`)
    }
    await setEstado(m, 'resuelto', extra)
    setEnviando(false); onClose()
  }

  return (
    <div style={modal} onClick={onClose}>
      <div style={{ ...box, maxWidth: preview ? 640 : 560 }} onClick={(e) => e.stopPropagation()}>
        {preview ? (<>
          <div className="between"><b style={{ fontSize: 17 }}>Así le llega el mail</b><button className="chip" onClick={() => setPreview(false)}>Volver</button></div>
          <iframe title="Vista previa del mail" srcDoc={mailResuelto({ nombre, motivo: m.motivo, mensaje: m.body })} style={{ width: '100%', height: 620, border: '1px solid var(--line)', borderRadius: 14, marginTop: 14 }} />
        </>) : (<>
          <div className="between" style={{ gap: 8 }}>
            <span style={{ background: MOT_BG[m.motivo], borderRadius: 99, padding: '3px 10px', fontWeight: 800, fontSize: 12 }}>{MOT[m.motivo] || m.motivo}</span>
            <span className="light" style={{ letterSpacing: '.08em' }}>{fecha(m.created_at)}</span>
          </div>
          <p className="body selectable" style={{ margin: '16px 0 0', fontSize: 16, whiteSpace: 'pre-wrap' }}>{m.body}</p>
          {!!m.photos?.length && <div className="row" style={{ gap: 8, marginTop: 14 }}>{m.photos.map((p) => <img key={p} src={p} alt="" onClick={() => onBig(p)} style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 12, cursor: 'zoom-in' }} />)}</div>}
          <div style={{ fontSize: 13.5, fontWeight: 300, marginTop: 16 }}><b style={{ fontWeight: 800 }}>{u.name || 'Sin nombre'}</b>{u.username ? ` · @${u.username}` : ''}{(m.email || u.email) ? <> · <a href={`mailto:${m.email || u.email}?subject=${encodeURIComponent('Re: tu mensaje a teca')}`}>{m.email || u.email}</a></> : ''}</div>
          {m.device && <div className="light" style={{ marginTop: 6, letterSpacing: '.04em', textTransform: 'none' }}>{m.device}</div>}

          {resolviendo ? (
            <div style={{ marginTop: 20, background: 'var(--cell)', borderRadius: 18, padding: 16 }}>
              <label className="row" style={{ gap: 10, cursor: 'pointer', fontWeight: 800, fontSize: 15 }}>
                <input type="checkbox" checked={avisar} onChange={(e) => setAvisar(e.target.checked)} style={{ width: 20, height: 20, accentColor: '#141210' }} />
                Avisarle por mail que está resuelto
              </label>
              <button className="linkbtn" style={{ marginTop: 8, fontSize: 13, fontWeight: 300 }} onClick={() => setPreview(true)}>Ver el mail</button>
              <div className="row" style={{ gap: 8, marginTop: 14 }}>
                <button className="btn" style={{ flex: 1, padding: 12, fontSize: 15 }} disabled={enviando} onClick={confirmar}>{enviando ? 'Guardando…' : avisar ? 'Resolver y mandar mail' : 'Resolver sin mail'}</button>
                <button className="btn white" style={{ width: 'auto', padding: '12px 18px', fontSize: 15 }} onClick={() => setResolviendo(false)}>Cancelar</button>
              </div>
            </div>
          ) : (
            <div className="row" style={{ gap: 8, marginTop: 20, flexWrap: 'wrap' }}>
              {m.status !== 'resuelto' && <button className="chip lim" onClick={() => setResolviendo(true)}>Marcar como resuelto</button>}
              {m.status !== 'nuevo' && <button className="chip" onClick={() => { setEstado(m, 'nuevo'); onClose() }}>Marcar como nuevo</button>}
              {m.status === 'resuelto' && <button className="chip" onClick={() => setEstado(m, 'leido')}>Volver a leídos</button>}
              <button className="chip" style={{ marginLeft: 'auto' }} onClick={onClose}>Cerrar</button>
            </div>
          )}
          {m.status === 'resuelto' && <p className="light" style={{ marginTop: 12, letterSpacing: '.08em' }}>{m.notified_at ? `Se le avisó por mail el ${fecha(m.notified_at)}` : 'Resuelto sin aviso por mail'}</p>}
        </>)}
      </div>
    </div>
  )
}

// Panel › Mensajes: arriba se elige entre los mensajes del formulario y los reportes que llegan desde la app
export function MessagesPanel(props) {
  const [vista, setVista] = useState('mensajes')
  return (<>
    <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
      <button className={`chip ${vista === 'mensajes' ? 'on' : ''}`} onClick={() => setVista('mensajes')}>Mensajes</button>
      <button className={`chip ${vista === 'reportes' ? 'on' : ''}`} onClick={() => setVista('reportes')}>Reportes</button>
    </div>
    {vista === 'mensajes' ? <MensajesList {...props} /> : <ReportesList users={props.users} say={props.say} />}
  </>)
}

const MOT_REP = Object.fromEntries(MOTIVOS_REPORTE)
const REP_ESTADOS = [['nuevo', 'Nuevos'], ['revisado', 'Revisados'], ['descartado', 'Descartados']]

// Reportes de reseñas y personas que llegan desde la app (tabla reports, supabase/48)
function ReportesList({ users, say }) {
  const [reps, setReps] = useState(null)
  const [filtro, setFiltro] = useState('nuevo')
  const [error, setError] = useState(false)
  const [confirmando, setConfirmando] = useState(null)
  const [sus, setSus] = useState([])
  const [suspendiendo, setSuspendiendo] = useState(null)
  const load = () => {
    sb.rpc('cuentas_suspendidas').then(({ data }) => setSus(Array.isArray(data) ? data : []))
    return sb.from('reports').select('*, items(title, review)').order('created_at', { ascending: false }).limit(300)
      .then(({ data, error: e }) => (e ? setError(true) : setReps(data || [])))
  }
  useEffect(() => { load() }, [])
  const byId = Object.fromEntries((users || []).map((u) => [u.id, u]))

  async function setEstado(r, status) {
    setReps((xs) => xs.map((x) => (x.id === r.id ? { ...x, status } : x)))
    const { error: e } = await sb.from('reports').update({ status }).eq('id', r.id)
    if (e) { say?.('No se pudo guardar'); load() }
  }

  // Quita el texto de la reseña (el título queda en el estante) y guarda el texto en el reporte
  async function quitarResena(r) {
    const { error: e } = await sb.rpc('admin_quitar_resena', { p_report: r.id })
    if (e) return say?.('No se pudo quitar la reseña')
    setConfirmando(null)
    say?.('Reseña quitada. El título sigue en el estante')
    load()
  }

  // Suspender o reactivar la cuenta de la persona (le llega un aviso con el motivo)
  async function cambiarSuspension(r, on, motivo) {
    const { error: e } = await sb.rpc('admin_suspender', { p_user: r.target_user, p_on: on, p_motivo: motivo || null })
    if (e) return say?.('No se pudo cambiar la suspensión')
    setSuspendiendo(null)
    say?.(on ? 'Cuenta suspendida. Le llegó el aviso' : 'Cuenta reactivada. Le llegó el aviso')
    load()
  }

  if (error) return <p className="body">No se pudieron cargar. Si es la primera vez, falta correr <b>supabase/48_reportes_bloqueos.sql</b>, <b>49_quitar_resena.sql</b> y <b>50_suspension_y_avisos.sql</b> en Supabase.</p>
  if (reps === null) return <p className="body muted">Cargando…</p>
  const cuenta = (k) => reps.filter((r) => r.status === k).length
  const lista = reps.filter((r) => r.status === filtro)

  return (<>
    <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
      {REP_ESTADOS.map(([k, l]) => <button key={k} className={`chip ${filtro === k ? 'on' : ''}`} onClick={() => setFiltro(k)}>{l} · {cuenta(k)}</button>)}
    </div>
    {!lista.length && <p className="body muted" style={{ marginTop: 20 }}>{filtro === 'nuevo' ? 'No hay reportes nuevos.' : 'No hay reportes acá.'}</p>}
    <div className="admin-feed" style={{ marginTop: 18 }}>
      {lista.map((r) => {
        const rep = byId[r.reporter] || {}
        const tgt = byId[r.target_user] || {}
        return (
          <div key={r.id} style={{ background: r.status === 'nuevo' ? '#fff' : 'var(--cell)', borderRadius: 20, padding: 18, boxShadow: r.status === 'nuevo' ? 'inset 0 0 0 1.5px var(--ink)' : 'none', display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="between" style={{ gap: 8 }}>
              <span style={{ background: 'var(--cel)', borderRadius: 99, padding: '3px 10px', fontWeight: 800, fontSize: 12 }}>{r.kind === 'reseña' ? 'Reseña' : 'Persona'} · {MOT_REP[r.motivo] || r.motivo}</span>
              <span className="light" style={{ letterSpacing: '.08em' }}>{fecha(r.created_at)}</span>
            </div>
            {r.kind === 'reseña' && r.items && <p className="body" style={{ margin: 0, fontSize: 15 }}><b>{r.items.title}</b>{r.items.review ? <> · “{r.items.review}”</> : null}</p>}
            <div style={{ fontSize: 13.5, fontWeight: 300 }}>Reportó <b style={{ fontWeight: 800 }}>{rep.name || 'Sin nombre'}</b>{rep.username ? ` · @${rep.username}` : ''} · sobre <b style={{ fontWeight: 800 }}>{tgt.name || 'Sin nombre'}</b>{tgt.username ? ` · @${tgt.username}` : ''}</div>
            {r.kind === 'reseña' && r.resena_quitada && <p className="light" style={{ margin: 0, letterSpacing: '.04em', textTransform: 'none' }}>Reseña quitada: “{r.resena_quitada}”</p>}
            <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
              {r.kind === 'reseña' && r.item_id && r.items?.review && (confirmando === r.id
                ? <><button className="chip lim" onClick={() => quitarResena(r)}>Confirmar: quitar reseña</button><button className="chip" onClick={() => setConfirmando(null)}>No</button></>
                : <button className="chip" onClick={() => setConfirmando(r.id)}>Quitar reseña</button>)}
              {r.target_user && (sus.includes(r.target_user)
                ? <button className="chip" onClick={() => cambiarSuspension(r, false)}>Reactivar cuenta</button>
                : suspendiendo?.id === r.id
                  ? <span className="row" style={{ gap: 8, flexWrap: 'wrap', width: '100%' }}>
                      <input value={suspendiendo.motivo} onChange={(e) => setSuspendiendo({ id: r.id, motivo: e.target.value })} placeholder="Motivo que va a ver la persona" style={{ flex: 1, minWidth: 200, font: 'inherit', padding: '8px 14px', borderRadius: 99, border: 0, boxShadow: 'inset 0 0 0 1.5px var(--ink)' }} />
                      <button className="chip lim" onClick={() => cambiarSuspension(r, true, suspendiendo.motivo)}>Confirmar suspensión</button>
                      <button className="chip" onClick={() => setSuspendiendo(null)}>No</button>
                    </span>
                  : <button className="chip" onClick={() => setSuspendiendo({ id: r.id, motivo: 'no cumple las reglas de convivencia de teca' })}>Suspender cuenta</button>)}
              {r.status !== 'revisado' && <button className="chip lim" onClick={() => setEstado(r, 'revisado')}>Revisado</button>}
              {r.status !== 'descartado' && <button className="chip" onClick={() => setEstado(r, 'descartado')}>Descartar</button>}
              {r.status !== 'nuevo' && <button className="chip" onClick={() => setEstado(r, 'nuevo')}>Volver a nuevo</button>}
            </div>
          </div>
        )
      })}
    </div>
  </>)
}
