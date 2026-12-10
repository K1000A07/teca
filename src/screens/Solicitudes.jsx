import { useEffect, useState } from 'react'
import { sb } from '../supabase.js'

// Panel › Comercios: solicitudes del formulario de /comercios (supabase/56_comercios.sql, permiso "comercios").
// También llegan por mail a contactoappteca@gmail.com con asunto "[teca · comercios] ...".
// Estados: Nueva → Contactada → En charla → Activa (o Descartada). Notas internas para el seguimiento de Gonza.
export const ESTADOS_COMERCIO = [['nueva', 'Nuevas'], ['contactada', 'Contactadas'], ['charla', 'En charla'], ['activa', 'Activas'], ['descartada', 'Descartadas']]
const UNO = { nueva: 'Nueva', contactada: 'Contactada', charla: 'En charla', activa: 'Activa', descartada: 'Descartada' }
const BG = { nueva: 'var(--lim)', contactada: 'var(--cell)', charla: 'var(--cell)', activa: 'var(--ink)', descartada: '#EFEDE8' }
const fecha = (d) => new Date(d).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const wa = (n) => { const d = String(n || '').replace(/\D/g, ''); return d ? `https://wa.me/${d.length <= 10 ? '549' + d : d}` : null }
const ig = (s) => { const u = String(s || '').trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?instagram\.com\//, '').replace(/\/$/, ''); return u ? `https://instagram.com/${u}` : null }
const modal = { position: 'fixed', inset: 0, zIndex: 70, background: 'rgba(20,18,16,.45)', display: 'grid', placeItems: 'center', padding: 20 }
const box = { background: '#fff', borderRadius: 24, padding: 24, width: '100%', maxWidth: 520, maxHeight: '90vh', overflowY: 'auto' }

const Estado = ({ s }) => <span style={{ background: BG[s], color: s === 'activa' ? '#fff' : 'var(--ink)', borderRadius: 99, padding: '3px 10px', fontWeight: 800, fontSize: 12, whiteSpace: 'nowrap' }}>{UNO[s] || s}</span>

export function ComerciosPanel({ say }) {
  const [rows, setRows] = useState(null)
  const [filtro, setFiltro] = useState('nueva')
  const [open, setOpen] = useState(null)
  const [notas, setNotas] = useState('')
  const load = () => sb.from('comercio_solicitudes').select('*').order('created_at', { ascending: false }).limit(500)
    .then(({ data, error }) => setRows(error ? 'error' : data || []))
  useEffect(() => { load() }, [])

  async function guardar(r, cambios) {
    setRows((xs) => xs.map((x) => (x.id === r.id ? { ...x, ...cambios } : x)))
    const { error } = await sb.from('comercio_solicitudes').update(cambios).eq('id', r.id)
    if (error) { say?.('No se pudo guardar'); load() } else say?.('Guardado')
  }

  if (rows === null) return <p className="body muted">Cargando…</p>
  if (rows === 'error') return <p className="body">No se pudieron cargar. Si es la primera vez, falta correr <b>supabase/56_comercios.sql</b> en Supabase.</p>
  const cuenta = (k) => rows.filter((r) => r.status === k).length
  const lista = rows.filter((r) => r.status === filtro)
  const actual = rows.find((r) => r.id === open)

  return (<>
    <p className="body" style={{ marginTop: 0, fontSize: 14 }}>Los comercios que se anotan desde <a href="/comercios" target="_blank" rel="noopener">appteca.com.ar/comercios</a>.</p>
    <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 12 }}>
      {ESTADOS_COMERCIO.map(([k, l]) => <button key={k} className={`chip ${filtro === k ? 'on' : ''}`} onClick={() => setFiltro(k)}>{l} · {cuenta(k)}</button>)}
    </div>
    {!lista.length && <p className="body muted" style={{ marginTop: 20 }}>{filtro === 'nueva' ? 'No hay solicitudes nuevas.' : 'No hay solicitudes acá.'}</p>}
    <div className="admin-feed" style={{ marginTop: 18 }}>
      {lista.map((r) => (
        <button key={r.id} onClick={() => { setOpen(r.id); setNotas(r.notas || '') }} style={{ textAlign: 'left', border: 0, cursor: 'pointer', background: r.status === 'nueva' ? '#fff' : 'var(--cell)', borderRadius: 20, padding: 18, boxShadow: r.status === 'nueva' ? 'inset 0 0 0 1.5px var(--ink)' : 'none', display: 'flex', flexDirection: 'column', gap: 8 }}>
          <div className="between" style={{ gap: 8, width: '100%' }}><Estado s={r.status} /><span className="light" style={{ letterSpacing: '.08em' }}>{fecha(r.created_at)}</span></div>
          <b style={{ fontWeight: 800, fontSize: 18, letterSpacing: '-0.02em' }}>{r.comercio}</b>
          <span style={{ fontSize: 13, fontWeight: 300 }}>{[r.rubro, r.donde].filter(Boolean).join(' · ')}</span>
          <span style={{ fontSize: 13, fontWeight: 300 }}><b style={{ fontWeight: 800 }}>{r.nombre}</b>{r.idea ? ` · “${r.idea.slice(0, 60)}${r.idea.length > 60 ? '…' : ''}”` : ''}</span>
        </button>
      ))}
    </div>

    {actual && (
      <div style={modal} onClick={(e) => { if (e.target === e.currentTarget) setOpen(null) }}>
        <div style={box}>
          <div className="between" style={{ gap: 12, alignItems: 'flex-start' }}>
            <div><b style={{ fontWeight: 800, fontSize: 24, letterSpacing: '-0.03em' }}>{actual.comercio}</b><div style={{ marginTop: 6 }}><Estado s={actual.status} /></div></div>
            <button className="chip" onClick={() => setOpen(null)} aria-label="Cerrar">✕</button>
          </div>
          <div style={{ fontSize: 14, lineHeight: 1.7, marginTop: 14 }}>
            {[['Rubro', actual.rubro], ['Dónde', actual.donde], ['Instagram', actual.instagram], ['Contacto', actual.nombre], ['WhatsApp', actual.whatsapp], ['Mail', actual.email], ['Llegó', fecha(actual.created_at)]].filter(([, v]) => v).map(([k, v]) => (
              <div key={k}><span className="muted">{k}</span> · {k === 'Instagram' && ig(v) ? <a href={ig(v)} target="_blank" rel="noopener">{v}</a> : k === 'Mail' ? <a href={`mailto:${v}`}>{v}</a> : v}</div>
            ))}
          </div>
          {actual.idea && <div style={{ background: 'var(--cell)', borderRadius: 14, padding: 14, fontSize: 14, lineHeight: 1.45, marginTop: 12 }}><span className="light" style={{ letterSpacing: '.1em' }}>IDEA DE BENEFICIO</span><br />{actual.idea}</div>}
          {wa(actual.whatsapp) && <a className="btn" href={wa(actual.whatsapp)} target="_blank" rel="noopener" style={{ display: 'block', textAlign: 'center', textDecoration: 'none', marginTop: 16 }}>Escribir por WhatsApp</a>}
          <div style={{ marginTop: 18 }}>
            <div className="light" style={{ letterSpacing: '.1em', marginBottom: 8 }}>ESTADO</div>
            <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
              {ESTADOS_COMERCIO.map(([k]) => <button key={k} className={`chip ${actual.status === k ? 'on' : ''}`} onClick={() => actual.status !== k && guardar(actual, { status: k })}>{UNO[k]}</button>)}
            </div>
          </div>
          <div style={{ marginTop: 18 }}>
            <div className="light" style={{ letterSpacing: '.1em', marginBottom: 8 }}>NOTAS</div>
            <textarea className="input" rows={4} value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Qué hablaron, próximo paso, cuándo volver a escribir" style={{ fontWeight: 300, resize: 'vertical' }} />
            {notas !== (actual.notas || '') && <button className="btn" style={{ marginTop: 10 }} onClick={() => guardar(actual, { notas })}>Guardar notas</button>}
          </div>
        </div>
      </div>
    )}
  </>)
}
