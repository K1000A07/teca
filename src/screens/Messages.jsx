import { useEffect, useState } from 'react'
import { sb } from '../supabase.js'
import { MOTIVOS } from './Contact.jsx'
import { mailResuelto } from '../../api/_mail-resuelto.js'

// Panel › Mensajes: lo que llega del formulario "Escribinos" (también llega por mail a contactoappteca@gmail.com).
// Abrir un mensaje nuevo lo pasa a Leído. Al marcarlo Resuelto se puede elegir avisarle a la persona por mail.
const MOT = Object.fromEntries(MOTIVOS)
const MOT_BG = { idea: 'var(--lim)', error: '#F6C9C2', otra: 'var(--cel)' }
const ESTADOS = [['nuevo', 'Nuevos'], ['leido', 'Leídos'], ['resuelto', 'Resueltos']]
const fecha = (d) => new Date(d).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const modal = { position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(20,18,16,.45)', display: 'grid', placeItems: 'center', padding: 20 }
const box = { background: '#fff', borderRadius: 24, padding: 24, width: '100%', maxHeight: '90vh', overflowY: 'auto' }

export function MessagesPanel({ users, say }) {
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
