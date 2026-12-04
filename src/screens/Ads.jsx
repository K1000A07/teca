import { useEffect, useMemo, useRef, useState } from 'react'
import { sb } from '../supabase.js'
import { ImpressionsPanel } from './Impressions.jsx'
import { adUrl } from '../ads.jsx'
import { reporteHtml } from '../desafioReporte.js'

// Panel › Publicidad: Avisos (cargar y programar), Estadísticas (reporte por aviso) y Pantallas (impresiones por pantalla).
// Base: supabase/43_publicidad.sql. Formatos del documento "teca — Espacios publicitarios".
const ZONAS = [['CABA', 'CABA'], ['GBA', 'GBA'], ['pais', 'Todo el país']]
export const FORMATS = {
  apertura: { n: '01', label: 'Pantalla de apertura', sub: 'Apenas carga la app, entre la portada y la biblioteca. Se puede cerrar a los 3 segundos.', img: [1080, 1920], places: ['apertura'], cap: 1 },
  banner_chico: { n: '02 · 03', label: 'Banner estándar', sub: 'Hoja de carga y/o pantalla de Tecoins.', img: [700, 240], pick: [['sumaste', 'Hoja "¡Sumaste tecoins!"'], ['tecoins', 'Pantalla de Tecoins']], cap: 3 },
  banner_grande: { n: '04', label: 'Banner grande', sub: 'Buscador, sobre los resultados.', img: [700, 400], places: ['buscador'], cap: 3 },
  promo: { n: '05', soon: true, label: 'Promoción destacada', sub: 'Descubrí, sobre el feed. Imagen, texto y botón.', img: [640, 340], places: ['descubri'], fields: [['logo', 'Logo de la marca', 'image'], ['titulo', 'Título', 'text', 'Novelas argentinas en 2x1 este finde'], ['texto', 'Texto', 'textarea', 'Mostrando teca en la caja.'], ['boton', 'Texto del botón', 'text', 'Ver la promo']] },
  evento: { n: '06', soon: true, label: 'Evento destacado', sub: 'Descubrí, «Pasa cerca de vos». Con check-in.', img: [560, 340], places: ['eventos'], fields: [
    ['tipo', 'Tipo', 'chips', [['presentacion', 'Presentación'], ['cine', 'Cine'], ['feria', 'Feria'], ['club', 'Club de lectura'], ['otro', 'Otro']]],
    ['nombre', 'Nombre del evento', 'text', 'Inés Arrieta presenta su novela'], ['lugar', 'Lugar', 'text', 'Café Mirlo'], ['barrio', 'Barrio o ciudad', 'text', 'Palermo'],
    ['direccion', 'Dirección', 'text'], ['cuando', 'Día y hora del evento', 'datetime'], ['entrada', 'Entrada', 'text', 'Libre'],
    ['checkin', 'Check-in al llegar', 'bool'], ['tecoins', 'Tecoins por ir', 'number', '15'], ['beneficio', 'Beneficio en el lugar', 'text', '10% en el café mostrando teca'],
    ['deco', 'Deco exclusiva', 'text', 'Taza Mirlo'], ['zonas', 'A quién se muestra', 'multi', ZONAS]] },
  beneficio: { n: '07', soon: true, label: 'Beneficio canjeable', sub: 'Tecoins › Beneficios. Se canjea con tecoins.', places: ['beneficios'], fields: [
    ['logo', 'Logo de la marca · 112 × 112', 'image'], ['etiqueta', 'Etiqueta', 'text', 'Solo jueves'], ['titulo', 'Título', 'text', '2x1 en entradas de cine'],
    ['precio', 'Precio en tecoins', 'number', '60'], ['condiciones', 'Condiciones', 'textarea', 'Válido de lunes a jueves. No acumulable.'], ['codigo', 'Código para canjear', 'text', 'Uno fijo o se generan solos'],
    ['stock', 'Cuántos hay', 'number', 'Sin límite'], ['vence', 'Vence', 'datetime']] },
  desafio: { n: 'DS', internal: true, label: 'Desafío', sub: 'Propio de teca. Se mide solo: ventana, tarjeta y pantalla del desafío.', places: ['desafio_ventana', 'desafio_tarjeta', 'desafio_pantalla'] },
  conseguilo: { n: '08', soon: true, label: '«Conseguilo en…»', sub: 'Ficha de cada título. Necesita integrar el catálogo de la marca.', places: ['detalle'], fields: [['logo', 'Logo de la tienda', 'image'], ['tienda', 'Nombre de la tienda', 'text', 'Librería Brisa'], ['precio', 'Precio (texto)', 'text', '$ precio']] },
}
const PLACE_LABEL = { desafio_ventana: 'Ventana del desafío', desafio_tarjeta: 'Tarjeta en Conecta', desafio_pantalla: 'Pantalla del desafío', apertura: 'Apertura', sumaste: 'Hoja de carga', tecoins: 'Tecoins', buscador: 'Buscador', descubri: 'Descubrí', eventos: 'Eventos', beneficios: 'Beneficios', detalle: 'Ficha del título' }
const num = (n, d = 0) => Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: d, minimumFractionDigits: d })
const fmtDate = (iso) => (iso ? new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }) : '')
const toLocal = (iso) => { if (!iso) return ''; const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) }
const fromLocal = (v) => (v ? new Date(v).toISOString() : null)

export function adState(a) {
  const now = Date.now()
  if (FORMATS[a.format]?.soon) return ['Próximamente', '#141210', 'var(--lim)']
  if (a.paused && !FORMATS[a.format]?.internal) return ['Pausado', '#E6E2DA', 'var(--ink)']
  if (a.ends_at && new Date(a.ends_at) <= now) return ['Terminado', '#E6E2DA', 'var(--gris)']
  if (a.starts_at && new Date(a.starts_at) > now) return ['Programado', 'var(--cel)', 'var(--ink)']
  if (!a.image_url && !FORMATS[a.format]?.internal) return ['Falta la imagen', '#F6D5D5', 'var(--ink)']
  return ['Activo', 'var(--lim)', 'var(--ink)']
}
const Chip = ({ s }) => <span style={{ fontSize: 10.5, fontWeight: 800, letterSpacing: '.04em', borderRadius: 99, padding: '3px 9px', background: s[1], color: s[2], whiteSpace: 'nowrap', textTransform: 'uppercase' }}>{s[0]}</span>
const Code = ({ c }) => <span style={{ fontFamily: 'ui-monospace, Menlo, monospace', fontSize: 12, background: 'var(--cell)', borderRadius: 6, padding: '2px 6px' }}>{c || 'sin guardar'}</span>
const Field = ({ t, children, style }) => <div className="field" style={style}><span className="light">{t}</span>{children}</div>

export function AdsPanel({ say }) {
  const [mode, setMode] = useState('avisos')
  const [statsFor, setStatsFor] = useState(null)
  return (<>
    <div className="row" style={{ gap: 0, background: 'var(--cell)', borderRadius: 99, padding: 4, width: 'fit-content', marginBottom: 22 }}>
      {[['avisos', 'Avisos'], ['stats', 'Estadísticas'], ['pantallas', 'Pantallas']].map(([k, l]) => <button key={k} onClick={() => setMode(k)} style={{ border: 0, borderRadius: 99, padding: '9px 18px', fontWeight: 800, fontSize: 14.5, letterSpacing: '-0.02em', cursor: 'pointer', background: mode === k ? 'var(--ink)' : 'transparent', color: mode === k ? 'var(--lim)' : 'var(--ink)' }}>{l}</button>)}
    </div>
    {mode === 'pantallas' ? <ImpressionsPanel say={say} /> : mode === 'stats' ? <AdStats say={say} initial={statsFor} /> : <AdsList say={say} onStats={(id) => { setStatsFor(id); setMode('stats') }} />}
  </>)
}

// ---------- Avisos ----------
function AdsList({ say, onStats }) {
  const [ads, setAds] = useState(null)
  const [sum, setSum] = useState({})
  const [err, setErr] = useState('')
  const [edit, setEdit] = useState(null) // aviso abierto o { format } nuevo
  const [picking, setPicking] = useState(false)
  async function load(keepId) {
    const { data, error } = await sb.from('ads').select('*').order('created_at', { ascending: false })
    if (error) { setErr(error.message); setAds([]); return }
    setErr(''); setAds(data || [])
    const s = await sb.rpc('admin_ads_summary')
    setSum(Object.fromEntries((s.data || []).map((x) => [x.ad_id, x])))
    if (keepId) setEdit((data || []).find((a) => a.id === keepId) || null)
  }
  useEffect(() => { load() }, [])
  if (ads === null) return <p className="body muted">Cargando…</p>
  if (err) return <p className="body">Todavía no está la base de publicidad. Falta correr <b>supabase/43_publicidad.sql</b> en Supabase.</p>
  if (picking) return <FormatPicker onPick={(f) => { setPicking(false); setEdit({ format: f, placements: FORMATS[f].places || FORMATS[f].pick.map(([k]) => k), weight: 1, cap_per_day: FORMATS[f].cap || null, data: f === 'evento' ? { checkin: true, zonas: ['CABA', 'GBA'] } : {}, brand: '', campaign: '', link: '', paused: false }) }} onCancel={() => setPicking(false)} />
  return (
    <div style={{ display: 'grid', gridTemplateColumns: edit ? 'minmax(260px, 330px) minmax(0, 1fr)' : 'minmax(0, 1fr)', gap: 34, alignItems: 'start' }}>
      <div>
        {!ads.length && <p className="body" style={{ marginBottom: 14 }}>Todavía no hay avisos. Cargá el primero.</p>}
        {ads.map((a) => { const st = adState(a), s = sum[a.id], F = FORMATS[a.format]; return (
          <button key={a.id} onClick={() => setEdit(a)} style={{ display: 'grid', gridTemplateColumns: '84px minmax(0,1fr)', gap: 12, alignItems: 'center', width: '100%', textAlign: 'left', border: 0, background: '#fff', borderRadius: 18, padding: 12, marginBottom: 10, cursor: 'pointer', boxShadow: edit?.id === a.id ? 'inset 0 0 0 2px var(--ink)' : 'inset 0 0 0 1.5px #E6E2DA', opacity: st[0] === 'Terminado' ? 0.6 : 1 }}>
            <div style={{ height: 52, borderRadius: 10, background: 'var(--cell)', overflow: 'hidden', display: 'grid', placeItems: 'center' }}>{(a.image_url || a.data?.logo) ? <img src={a.image_url || a.data.logo} alt="" style={{ width: '100%', height: '100%', objectFit: a.image_url ? 'cover' : 'contain' }} /> : <span style={{ fontWeight: 800, fontSize: 11 }}>{F?.internal ? 'Desafío' : F?.n}</span>}</div>
            <div style={{ minWidth: 0 }}>
              <div className="between" style={{ gap: 8 }}><b style={{ fontSize: 15, letterSpacing: '-0.02em', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.brand || 'Sin marca'}</b><Chip s={st} /></div>
              <div style={{ fontSize: 12.5, fontWeight: 300, color: 'var(--gris)' }}>{F?.label}{a.starts_at || a.ends_at ? ` · ${fmtDate(a.starts_at) || 'ya'} al ${fmtDate(a.ends_at) || 'sin fin'}` : ''}</div>
              <div className="row" style={{ gap: 8, marginTop: 5, alignItems: 'center' }}><Code c={a.code} />{s && <span style={{ fontSize: 12, fontWeight: 300, color: 'var(--gris)' }}>{num(s.views)} vistas · {num(s.clicks)} toques</span>}</div>
            </div>
          </button>) })}
        <button className="chip" style={{ padding: '10px 16px', fontSize: 14 }} onClick={() => { setEdit(null); setPicking(true) }}>+ Nuevo aviso</button>
      </div>
      {edit && <AdEditor key={edit.id || 'new-' + edit.format} ad={edit} ads={ads} say={say} onSaved={(id) => load(id)} onClose={() => setEdit(null)} onStats={onStats} />}
    </div>
  )
}

function FormatPicker({ onPick, onCancel }) {
  const Mini = ({ f }) => {
    const box = { border: '1.5px solid #141210', borderRadius: 9, background: '#E3EDFB', display: 'grid', placeItems: 'center', fontSize: 11, fontWeight: 800 }
    if (f === 'apertura') return <div style={{ ...box, width: 54, height: 96, borderRadius: 12 }}>1080×1920</div>
    if (f === 'banner_chico') return <div style={{ ...box, width: 150, height: 52 }}>350 × 120</div>
    if (f === 'banner_grande') return <div style={{ ...box, width: 150, height: 86 }}>350 × 200</div>
    if (f === 'promo') return <div style={{ width: 140, background: '#fff', border: '1.5px solid #141210', borderRadius: 10, padding: 6 }}><div style={{ height: 34, borderRadius: 5, background: 'var(--lim)' }} /><div style={{ fontSize: 8, fontWeight: 800, marginTop: 4 }}>Título de la promo</div></div>
    if (f === 'evento') return <div style={{ width: 120, background: '#fff', border: '1.5px solid #141210', borderRadius: 10, overflow: 'hidden' }}><div style={{ height: 36, background: 'var(--lim)' }} /><div style={{ padding: '4px 6px', fontSize: 7.5, fontWeight: 800 }}>Nombre del evento</div></div>
    if (f === 'beneficio') return <div style={{ width: 136, height: 58, borderRadius: 10, background: '#E3EDFB', display: 'flex' }}><div style={{ flex: 1, padding: 6, fontSize: 7.5, fontWeight: 800 }}>2x1 en cine</div><div style={{ width: 36, background: 'var(--cel)', borderRadius: '0 10px 10px 0' }} /></div>
    return <div style={{ width: 140, height: 28, background: 'var(--lim)', border: '1.5px solid #141210', borderRadius: 8, display: 'flex', alignItems: 'center', padding: '0 6px', fontSize: 7, fontWeight: 800 }}>Conseguilo en Marca</div>
  }
  return (
    <div>
      <div className="between"><h2 className="h" style={{ fontSize: 28 }}>¿Qué querés programar?</h2><button className="linkbtn" onClick={onCancel}>Cancelar</button></div>
      <p className="muted" style={{ fontSize: 13, marginTop: 4 }}>Los que dicen Próximamente se cargan y programan igual, pero no se ven en la app hasta que el espacio esté listo.</p>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))', gap: 14, marginTop: 18 }}>
        {Object.entries(FORMATS).filter(([, F]) => !F.internal).map(([k, F]) => (
          <button key={k} onClick={() => onPick(k)} style={{ position: 'relative', textAlign: 'left', border: 0, background: '#fff', borderRadius: 20, padding: 16, cursor: 'pointer', boxShadow: 'inset 0 0 0 1.5px #E6E2DA' }}>
            {F.soon && <span style={{ position: 'absolute', top: 22, left: 22, background: '#141210', color: 'var(--lim)', borderRadius: 99, padding: '3px 8px', fontSize: 9, fontWeight: 800, letterSpacing: '.08em', zIndex: 1 }}>PRÓXIMAMENTE</span>}
            <div style={{ height: 116, borderRadius: 14, background: '#F4F6FA', display: 'grid', placeItems: 'center', marginBottom: 12 }}><Mini f={k} /></div>
            <div style={{ fontWeight: 800, fontSize: 12, color: 'var(--gris)' }}>{F.n}</div>
            <div style={{ fontWeight: 800, fontSize: 16, letterSpacing: '-0.02em' }}>{F.label}</div>
            <div style={{ fontSize: 12.5, fontWeight: 300, color: 'var(--gris)', marginTop: 2 }}>{F.sub}</div>
          </button>
        ))}
      </div>
    </div>
  )
}

async function uploadImage(file, folder) {
  if (file.size > 3 * 1024 * 1024) throw new Error('La imagen pesa más de 3 MB')
  const ext = (file.type.split('/')[1] || 'jpg').replace('jpeg', 'jpg')
  const path = `${folder}/${Date.now()}.${ext}`
  const { error } = await sb.storage.from('ads').upload(path, file, { contentType: file.type, upsert: false })
  if (error) throw error
  return sb.storage.from('ads').getPublicUrl(path).data.publicUrl
}
function imgSize(url) { return new Promise((r) => { const i = new Image(); i.onload = () => r([i.naturalWidth, i.naturalHeight]); i.onerror = () => r(null); i.src = url }) }

function ImageInput({ value, onChange, size, say, folder, contain }) {
  const ref = useRef(null)
  const [busy, setBusy] = useState(false)
  const [dim, setDim] = useState(null)
  useEffect(() => { if (value) imgSize(value).then(setDim); else setDim(null) }, [value])
  async function pickFile(e) {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    setBusy(true)
    try { onChange(await uploadImage(file, folder)) } catch (err) { say(err.message?.includes('MB') ? err.message : 'No se pudo subir la imagen') }
    setBusy(false)
  }
  const ratioOk = !dim || !size || Math.abs(dim[0] / dim[1] - size[0] / size[1]) < 0.03
  return (
    <div style={{ border: '2px dashed rgba(20,18,16,.25)', borderRadius: 16, padding: 14, display: 'flex', gap: 14, alignItems: 'center' }}>
      <div style={{ width: size ? Math.min(140, (size[0] / size[1]) * 64) : 64, height: 64, flex: 'none', borderRadius: 10, background: 'var(--cell)', overflow: 'hidden' }}>{value && <img src={value} alt="" style={{ width: '100%', height: '100%', objectFit: contain ? 'contain' : 'cover' }} />}</div>
      <div style={{ fontSize: 13, lineHeight: 1.4 }}>
        {dim && <div><b>{dim[0]} × {dim[1]}</b>{!ratioOk && <span style={{ color: '#B33', fontWeight: 800 }}> · no es la proporción del espacio, se va a recortar</span>}</div>}
        <div className="muted" style={{ fontSize: 12.5 }}>{size ? `JPG o PNG de ${size[0]} × ${size[1]}, hasta 3 MB.` : 'JPG o PNG, hasta 3 MB.'}</div>
        <div className="row" style={{ gap: 12, marginTop: 4 }}><button type="button" className="linkbtn" disabled={busy} onClick={() => ref.current.click()}>{busy ? 'Subiendo…' : value ? 'Cambiar' : 'Subir imagen'}</button>{value && <button type="button" className="linkbtn" style={{ fontWeight: 300 }} onClick={() => onChange(null)}>Sacar</button>}</div>
      </div>
      <input ref={ref} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={pickFile} />
    </div>
  )
}

function Toggle({ on, onChange, label }) {
  return <button type="button" role="switch" aria-checked={on} onClick={() => onChange(!on)} className="row" style={{ gap: 8, border: 0, background: 'none', padding: 0, cursor: 'pointer', alignItems: 'center', fontWeight: 800, fontSize: 13.5 }}>{label}<span style={{ width: 42, height: 24, borderRadius: 99, position: 'relative', background: on ? 'var(--ink)' : 'rgba(20,18,16,.15)' }}><span style={{ position: 'absolute', top: 3, left: on ? 21 : 3, width: 18, height: 18, borderRadius: '50%', background: on ? 'var(--lim)' : '#fff', boxShadow: '0 1px 3px rgba(0,0,0,.25)', transition: 'left .15s' }} /></span></button>
}

function AdEditor(props) { return FORMATS[props.ad.format]?.internal ? <DesafioInfo {...props} /> : <AdForm {...props} /> }
function DesafioInfo({ ad, onClose, onStats }) {
  return (
    <div style={{ maxWidth: 520 }}>
      <div className="row" style={{ gap: 10, alignItems: 'center' }}><Code c={ad.code} /><b style={{ fontSize: 17, letterSpacing: '-0.02em' }}>Desafío · {ad.campaign}</b><Chip s={adState(ad)} /></div>
      <p className="body" style={{ marginTop: 14 }}>Se mide solo, como un aviso pautado: quiénes vieron la ventana, la tarjeta en Conecta y la pantalla del desafío, quiénes tocaron y quiénes se anotaron y lo completaron. Las fechas, los textos y a quién se muestra se cambian en <b>supabase/40_desafios.sql</b>.</p>
      <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>Del {new Date(ad.starts_at).toLocaleDateString('es-AR')} al {new Date(new Date(ad.ends_at) - 1000).toLocaleDateString('es-AR')}. Al terminar llega el reporte por mail.</p>
      <div className="row" style={{ gap: 16, marginTop: 18 }}><button className="btn" style={{ width: 'auto', padding: '12px 22px' }} onClick={() => onStats(ad.id)}>Ver estadísticas</button><button className="linkbtn" onClick={onClose}>Cerrar</button></div>
    </div>
  )
}
function AdForm({ ad, ads, say, onSaved, onClose, onStats }) {
  const [d, setD] = useState({ ...ad, data: { ...(ad.data || {}) } })
  const [busy, setBusy] = useState(false)
  const F = FORMATS[d.format]
  const set = (k, v) => setD((x) => ({ ...x, [k]: v }))
  const setData = (k, v) => setD((x) => ({ ...x, data: { ...x.data, [k]: v } }))
  const folder = useMemo(() => d.code || 'nuevo-' + Date.now(), [])
  const live = !F.soon && !d.paused
  // Cuántos avisos activos comparten el espacio ahora (para explicar el peso)
  const share = useMemo(() => {
    const now = Date.now()
    const others = (ads || []).filter((a) => a.id !== d.id && !a.paused && !FORMATS[a.format]?.soon && a.image_url && (!a.ends_at || new Date(a.ends_at) > now) && (!a.starts_at || new Date(a.starts_at) <= now) && a.placements?.some((p) => d.placements.includes(p)))
    const tot = others.reduce((s, a) => s + a.weight, 0) + d.weight
    return { n: others.length, tot }
  }, [ads, d.weight, d.placements, d.id])

  async function save() {
    if (!d.brand.trim()) return say('Falta la marca')
    if (!d.placements.length) return say('Elegí dónde aparece')
    if (d.link && !adUrl(d.link, 'x', 'x')) return say('El link tiene que empezar con https://')
    if (d.starts_at && d.ends_at && new Date(d.ends_at) <= new Date(d.starts_at)) return say('La fecha de fin es antes que la de inicio')
    setBusy(true)
    const row = { format: d.format, brand: d.brand.trim(), campaign: (d.campaign || '').trim(), image_url: d.image_url || null, link: (d.link || '').trim() || null, placements: d.placements,
      starts_at: d.starts_at || null, ends_at: d.ends_at || null, weight: d.weight, cap_per_day: d.cap_per_day || null, paused: !!d.paused, data: d.data }
    const res = d.id ? await sb.from('ads').update(row).eq('id', d.id).select().single() : await sb.from('ads').insert(row).select().single()
    setBusy(false)
    if (res.error) return say('No se pudo guardar: ' + res.error.message)
    say(d.id ? 'Aviso guardado' : `Aviso creado: ${res.data.code}`)
    onSaved(res.data.id)
  }
  async function del() {
    if (!d.id) return onClose()
    if (!window.confirm(`¿Borrar ${d.code}? Se borran también sus estadísticas.`)) return
    const { error } = await sb.from('ads').delete().eq('id', d.id)
    if (error) return say('No se pudo borrar')
    say('Aviso borrado'); onClose(); onSaved(null)
  }
  const renderField = ([k, label, type, extra]) => {
    const v = d.data[k]
    if (type === 'image') return <Field key={k} t={label}><ImageInput value={v} onChange={(u) => setData(k, u)} say={say} folder={folder} contain /></Field>
    if (type === 'textarea') return <label key={k} className="field"><span className="light">{label}</span><textarea className="input" style={{ minHeight: 70 }} value={v || ''} placeholder={extra} onChange={(e) => setData(k, e.target.value)} /></label>
    if (type === 'number') return <label key={k} className="field"><span className="light">{label}</span><input className="input" inputMode="numeric" value={v ?? ''} placeholder={extra} onChange={(e) => setData(k, e.target.value.replace(/\D/g, '') ? Number(e.target.value.replace(/\D/g, '')) : null)} /></label>
    if (type === 'datetime') return <label key={k} className="field"><span className="light">{label}</span><input className="input" type="datetime-local" value={toLocal(v)} onChange={(e) => setData(k, fromLocal(e.target.value))} /></label>
    if (type === 'bool') return <Field key={k} t={label}><div className="row" style={{ gap: 6 }}><button type="button" className={`chip ${v ? 'on' : ''}`} onClick={() => setData(k, true)}>Sí</button><button type="button" className={`chip ${!v ? 'on' : ''}`} onClick={() => setData(k, false)}>No</button></div></Field>
    if (type === 'chips') return <Field key={k} t={label}><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{extra.map(([o, l]) => <button key={o} type="button" className={`chip ${v === o ? 'on' : ''}`} onClick={() => setData(k, o)}>{l}</button>)}</div></Field>
    if (type === 'multi') return <Field key={k} t={label}><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{extra.map(([o, l]) => { const on = (v || []).includes(o); return <button key={o} type="button" className={`chip ${on ? 'on' : ''}`} onClick={() => setData(k, on ? v.filter((x) => x !== o) : [...(v || []), o])}>{l}</button> })}</div></Field>
    return <label key={k} className="field"><span className="light">{label}</span><input className="input" value={v || ''} placeholder={extra} onChange={(e) => setData(k, e.target.value)} /></label>
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 470px) minmax(0, 1fr)', gap: 32, alignItems: 'start' }}>
      <div>
        <div className="between" style={{ gap: 10 }}>
          <div className="row" style={{ gap: 10, alignItems: 'center', flexWrap: 'wrap' }}><Code c={d.code} /><b style={{ fontSize: 17, letterSpacing: '-0.02em' }}>{F.label}</b>{F.soon && <Chip s={adState(d)} />}</div>
          <Toggle on={!d.paused} onChange={(on) => set('paused', !on)} label={d.paused ? 'Pausado' : 'Prendido'} />
        </div>
        <div className="row" style={{ gap: 12 }}>
          <label className="field" style={{ flex: 1 }}><span className="light">Marca</span><input className="input" value={d.brand} onChange={(e) => set('brand', e.target.value)} placeholder="teca" /></label>
          <label className="field" style={{ flex: 1 }}><span className="light">Campaña (solo la ves vos)</span><input className="input" value={d.campaign || ''} onChange={(e) => set('campaign', e.target.value)} placeholder="Seguinos en redes" /></label>
        </div>
        {F.pick && <Field t="Dónde aparece"><div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>{F.pick.map(([k, l]) => { const on = d.placements.includes(k); return <button key={k} type="button" className={`chip ${on ? 'on' : ''}`} onClick={() => set('placements', on ? d.placements.filter((x) => x !== k) : [...d.placements, k])}>{on ? '✓ ' : ''}{l}</button> })}</div></Field>}
        {F.img && <Field t={`Imagen · ${F.img[0]} × ${F.img[1]}`}><ImageInput value={d.image_url} onChange={(u) => set('image_url', u)} size={F.img} say={say} folder={folder} /></Field>}
        {F.fields?.map(renderField)}
        <label className="field"><span className="light">Al tocarlo, abre</span><input className="input" value={d.link || ''} onChange={(e) => set('link', e.target.value)} placeholder="https://instagram.com/appteca" /></label>
        {d.link && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Se le suma utm_source=teca y utm_campaign={d.code || 'el ID'} para que la marca lo vea en sus estadísticas.</div>}
        <div className="row" style={{ gap: 12 }}>
          <label className="field" style={{ flex: 1 }}><span className="light">Desde</span><input className="input" type="datetime-local" value={toLocal(d.starts_at)} onChange={(e) => set('starts_at', fromLocal(e.target.value))} /></label>
          <label className="field" style={{ flex: 1 }}><span className="light">Hasta</span><input className="input" type="datetime-local" value={toLocal(d.ends_at)} onChange={(e) => set('ends_at', fromLocal(e.target.value))} /></label>
        </div>
        <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>Sin "desde" arranca apenas lo guardás. Sin "hasta" sigue hasta que lo pausás.</div>
        <Field t="Cuánto se muestra · comparte el espacio con otros avisos">
          <div className="row" style={{ gap: 6 }}>{[[1, 'Normal'], [2, 'Doble'], [3, 'Triple']].map(([w, l]) => <button key={w} type="button" className={`chip ${d.weight === w ? 'on' : ''}`} onClick={() => set('weight', w)}>{l}</button>)}</div>
          {!F.soon && <div className="muted" style={{ fontSize: 12, marginTop: 6 }}>{share.n === 0 ? 'Hoy es el único activo en este espacio: sale siempre.' : `Hoy comparte el espacio con ${share.n} ${share.n === 1 ? 'aviso' : 'avisos'}: sale ${d.weight} de cada ${share.tot} veces.`}</div>}
        </Field>
        {!F.soon && <Field t="Tope por persona">
          <div className="row" style={{ gap: 8, alignItems: 'center' }}>
            <input className="input" inputMode="numeric" style={{ width: 70, textAlign: 'center' }} value={d.cap_per_day || ''} placeholder="—" onChange={(e) => set('cap_per_day', Number(e.target.value.replace(/\D/g, '')) || null)} />
            <span style={{ fontWeight: 300, fontSize: 14 }}>veces por día</span>
            <button type="button" className={`chip ${!d.cap_per_day ? 'on' : ''}`} onClick={() => set('cap_per_day', null)}>Sin tope</button>
          </div>
        </Field>}
        <div style={{ marginTop: 22 }}><button className="btn" disabled={busy} onClick={save}>{busy ? 'Guardando…' : d.id ? 'Guardar' : 'Crear aviso'}</button></div>
        <div className="row" style={{ justifyContent: 'center', gap: 22, marginTop: 12 }}>
          {d.id && <button className="linkbtn" onClick={() => onStats(d.id)}>Ver estadísticas</button>}
          <button className="linkbtn" style={{ fontWeight: 300, color: '#B33' }} onClick={del}>{d.id ? 'Borrar aviso' : 'Cancelar'}</button>
        </div>
      </div>
      <div style={{ position: 'sticky', top: 20 }}>
        <div className="light" style={{ marginBottom: 12 }}>Vista previa{F.soon ? ' · se verá cuando el espacio esté listo' : live ? '' : ' · pausado'}</div>
        <Preview d={d} />
      </div>
    </div>
  )
}

// Vista previa en un celu, con el aviso en su lugar
function Preview({ d }) {
  const F = FORMATS[d.format]
  const img = d.image_url
  const Banner = ({ ratio }) => <div style={{ position: 'relative', aspectRatio: ratio, borderRadius: 14, overflow: 'hidden', background: 'var(--cell)', display: 'grid', placeItems: 'center' }}>{img ? <img src={img} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span className="muted" style={{ fontSize: 12 }}>Subí la imagen</span>}</div>
  const phone = { width: 290, borderRadius: 34, boxShadow: '0 0 0 8px #141210, 0 20px 40px -18px rgba(0,0,0,.4)', background: '#fff', overflow: 'hidden', position: 'relative' }
  if (d.format === 'apertura') return <div style={{ ...phone, height: 560 }}>{img ? <img src={img} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <div style={{ height: '100%', display: 'grid', placeItems: 'center', background: 'var(--cell)' }} className="muted">Subí la imagen</div>}<span style={{ position: 'absolute', right: 12, top: 10, width: 32, height: 32, borderRadius: '50%', background: 'rgba(255,255,255,.92)', display: 'grid', placeItems: 'center', fontWeight: 800 }}>3</span></div>
  if (d.format === 'banner_chico') {
    const where = d.placements.includes('tecoins') || !d.placements.length ? 'tecoins' : 'sumaste'
    return <div style={{ ...phone, padding: '22px 16px 26px' }}>
      {where === 'tecoins' ? <><b style={{ fontSize: 24, letterSpacing: '-0.04em' }}>Tecoins</b><div style={{ fontWeight: 800, fontSize: 18, letterSpacing: '-0.03em', marginTop: 14 }}>Cómo se suman</div><div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Cada título que terminás suma.</div><div style={{ marginTop: 12 }}><Banner ratio="350 / 120" /></div><div style={{ height: 120, borderRadius: 14, background: '#F4F6FA', marginTop: 14 }} /></>
        : <div style={{ textAlign: 'center' }}><div style={{ fontWeight: 800, fontSize: 34, letterSpacing: '-0.05em' }}>+12</div><div style={{ fontWeight: 800, fontSize: 20, letterSpacing: '-0.03em', marginTop: 6 }}>¡Sumaste 12 tecoins!</div><div className="muted" style={{ fontSize: 12, margin: '6px 0 14px' }}>Ya está en tu biblioteca.</div><Banner ratio="350 / 120" /><div style={{ marginTop: 14, background: 'var(--lim)', borderRadius: 99, padding: 12, fontWeight: 800, fontSize: 13, boxShadow: 'inset 0 0 0 1.5px #141210' }}>Ver mi biblioteca</div></div>}
      {d.placements.length > 1 && <div className="muted" style={{ fontSize: 11, marginTop: 12, textAlign: 'center' }}>También aparece en la hoja de "¡Sumaste tecoins!"</div>}
    </div>
  }
  if (d.format === 'banner_grande') return <div style={{ ...phone, padding: '22px 16px 26px' }}><b style={{ fontSize: 24, letterSpacing: '-0.04em' }}>Agregar</b><div style={{ height: 40, borderRadius: 14, background: 'var(--cell)', marginTop: 14 }} /><div style={{ marginTop: 12 }}><Banner ratio="350 / 200" /></div>{[1, 2].map((i) => <div key={i} className="row" style={{ gap: 10, marginTop: 14 }}><div style={{ width: 34, height: 48, borderRadius: 4, background: 'var(--cel)' }} /><div style={{ flex: 1, height: 12, borderRadius: 6, background: '#F0F0F0' }} /></div>)}</div>
  const x = d.data
  const box = { border: '1.5px solid #141210', borderRadius: 18, overflow: 'hidden', background: '#fff', maxWidth: 320 }
  if (d.format === 'promo') return <div style={{ ...box, padding: 12 }}><div className="row" style={{ gap: 8, alignItems: 'center' }}>{x.logo ? <img src={x.logo} alt="" style={{ width: 28, height: 28, borderRadius: 7, objectFit: 'contain' }} /> : <span style={{ width: 28, height: 28, borderRadius: 7, background: '#141210' }} />}<b style={{ fontSize: 13 }}>{d.brand || 'Marca'}</b></div><div style={{ aspectRatio: '320 / 170', borderRadius: 10, background: 'var(--lim)', marginTop: 10, overflow: 'hidden' }}>{img && <img src={img} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}</div><b style={{ display: 'block', fontSize: 16, letterSpacing: '-0.02em', marginTop: 10 }}>{x.titulo || 'Título de la promoción'}</b><div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>{x.texto || 'Texto de la promo'}</div><div className="row" style={{ gap: 8, marginTop: 12 }}><span style={{ flex: 1, textAlign: 'center', background: 'var(--lim)', borderRadius: 99, padding: 9, fontWeight: 800, fontSize: 13, boxShadow: 'inset 0 0 0 1.5px #141210' }}>{x.boton || 'Ver la promo'}</span><span style={{ borderRadius: 99, padding: '9px 14px', fontWeight: 800, fontSize: 13, boxShadow: 'inset 0 0 0 1.5px #141210' }}>Guardar</span></div></div>
  if (d.format === 'evento') { const dt = x.cuando ? new Date(x.cuando) : null; const tipo = FORMATS.evento.fields[0][3].find(([k]) => k === x.tipo)?.[1] || 'Evento'; return <div style={box}><div style={{ position: 'relative', aspectRatio: '280 / 150', background: 'linear-gradient(135deg, var(--lim), var(--cel))' }}>{img && <img src={img} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}{dt && <span style={{ position: 'absolute', left: 12, top: 10, background: '#fff', border: '1.5px solid #141210', borderRadius: 8, padding: '3px 8px', fontWeight: 800, fontSize: 13, textAlign: 'center', lineHeight: 1.05 }}>{dt.getDate()}<br />{dt.toLocaleDateString('es-AR', { month: 'short' }).replace('.', '').toUpperCase()}</span>}{x.checkin && x.tecoins ? <span style={{ position: 'absolute', right: 10, top: 10, background: '#141210', color: 'var(--lim)', borderRadius: 99, padding: '3px 8px', fontSize: 10, fontWeight: 800 }}>+{x.tecoins} tecoins</span> : null}</div><div style={{ padding: '12px 14px' }}><div style={{ fontSize: 9.5, letterSpacing: '.12em' }}>{tipo.toUpperCase()} · PROMOCIONADO</div><b style={{ fontSize: 16, letterSpacing: '-0.02em', lineHeight: 1.1, display: 'block', marginTop: 4 }}>{x.nombre || 'Nombre del evento'}</b><div className="muted" style={{ fontSize: 12.5, marginTop: 4 }}>{[x.lugar || 'Lugar', dt && dt.toLocaleString('es-AR', { weekday: 'long', hour: '2-digit', minute: '2-digit' }), x.barrio].filter(Boolean).join(' · ')}</div></div></div> }
  if (d.format === 'beneficio') return <div style={{ maxWidth: 320, minHeight: 130, borderRadius: 18, background: 'var(--cell)', display: 'flex', overflow: 'hidden' }}><div style={{ flex: 1, padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>{x.etiqueta && <span style={{ alignSelf: 'flex-start', background: 'var(--lim)', borderRadius: 99, padding: '3px 10px', fontSize: 11, fontWeight: 800, boxShadow: 'inset 0 0 0 1.5px #141210' }}>{x.etiqueta}</span>}<b style={{ fontSize: 17, letterSpacing: '-0.02em', lineHeight: 1.1 }}>{x.titulo || 'Título del beneficio'}</b><b style={{ fontSize: 13, marginTop: 'auto' }}>Canjear por {x.precio || '—'}</b></div><div style={{ width: 84, background: 'var(--cel)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', paddingBottom: 14 }}><span style={{ width: 52, height: 52, borderRadius: 12, background: '#fff', border: '1.5px solid #141210', overflow: 'hidden', display: 'grid', placeItems: 'center', fontSize: 9, fontWeight: 800 }}>{x.logo ? <img src={x.logo} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : 'LOGO'}</span></div></div>
  return <div style={{ maxWidth: 320, height: 52, background: 'var(--lim)', border: '1.5px solid #141210', borderRadius: 12, display: 'flex', alignItems: 'center', gap: 10, padding: '0 12px' }}>{x.logo ? <img src={x.logo} alt="" style={{ width: 28, height: 28, borderRadius: 6, objectFit: 'contain' }} /> : <span style={{ width: 28, height: 28, borderRadius: 6, background: '#141210' }} />}<b style={{ flex: 1, fontSize: 14 }}>Conseguilo en {x.tienda || d.brand || 'Marca'}</b><b style={{ fontSize: 13 }}>{x.precio || '$ precio'}</b></div>
}

// ---------- Estadísticas ----------
const AGE = ['18-24', '25-34', '35-44', '45+', 'sin dato']
const DEVICE = { ios: 'iPhone', android: 'Android', desktop: 'Compu', 'sin dato': 'Sin dato' }
const MIN_PEOPLE = 10 // abajo de esto no se muestra de quiénes se trata

function AdStats({ say, initial }) {
  const [ads, setAds] = useState(null)
  const [sel, setSel] = useState(initial)
  const [period, setPeriod] = useState('campaign')
  const [st, setSt] = useState(null)
  useEffect(() => { sb.from('ads').select('*').order('created_at', { ascending: false }).then(({ data }) => { setAds(data || []); if (!sel && data?.length) setSel(data[0].id) }) }, [])
  const ad = (ads || []).find((a) => a.id === sel)
  const range = useMemo(() => {
    if (!ad) return null
    const to = new Date(Math.min(Date.now(), ad.ends_at ? new Date(ad.ends_at).getTime() : Date.now()) + 1000)
    const from = period === '7' ? new Date(Date.now() - 7 * 864e5) : period === '28' ? new Date(Date.now() - 28 * 864e5) : new Date(ad.starts_at || ad.created_at)
    return { from, to: period === 'campaign' ? to : new Date(Date.now() + 1000) }
  }, [ad?.id, period])
  const [ds, setDs] = useState(null)
  useEffect(() => { setDs(null); if (ad?.format === 'desafio') sb.rpc('admin_desafio_stats', { p_desafio: ad.data?.desafio_id }).then(({ data }) => setDs(data || null)) }, [ad?.id])
  useEffect(() => {
    if (!ad || !range) return
    setSt(null)
    sb.rpc('admin_ad_stats', { p_ad: ad.id, p_from: range.from.toISOString(), p_to: range.to.toISOString() }).then(({ data, error }) => setSt(error ? { error: error.message } : data))
  }, [ad?.id, range])

  if (ads === null) return <p className="body muted">Cargando…</p>
  if (!ads.length) return <p className="body">Todavía no hay avisos cargados.</p>
  const ctr = st && st.views ? (st.clicks / st.views) * 100 : 0
  const freq = st && st.people ? st.views / st.people : 0
  const days = st?.by_day || []
  const maxV = Math.max(1, ...days.map((x) => x.views))
  const enough = st && st.people >= MIN_PEOPLE
  const pct = (obj, k) => (st.people ? Math.round(((obj?.[k] || 0) / st.people) * 100) : 0)

  function report() {
    const w = window.open('', '_blank')
    if (!w) return say('Permití las ventanas emergentes para descargar el reporte')
    w.document.write(ad.format === 'desafio' && ds ? `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>teca · Reporte ${ad.code}</title></head><body style="margin:24px">${reporteHtml(ds)}</body></html>` : reportHtml(ad, st, range, { ctr, freq, enough, pct }))
    w.document.close()
    setTimeout(() => w.print(), 600)
  }

  return (
    <div>
      <div className="row" style={{ gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <select className="input" style={{ maxWidth: 380 }} value={sel || ''} onChange={(e) => setSel(e.target.value)}>
          {ads.map((a) => <option key={a.id} value={a.id}>{a.code} · {a.brand || 'Sin marca'}{a.campaign ? ' · ' + a.campaign : ''}</option>)}
        </select>
        {[['7', '7 días'], ['28', '28 días'], ['campaign', 'Toda la campaña']].map(([k, l]) => <button key={k} className={`chip ${period === k ? 'on' : ''}`} onClick={() => setPeriod(k)}>{l}</button>)}
        <button className="btn" style={{ width: 'auto', padding: '11px 20px', marginLeft: 'auto' }} disabled={!st || st.error} onClick={report}>Descargar reporte</button>
      </div>
      {ad && <div style={{ marginTop: 22 }}>
        <div className="row" style={{ gap: 10, alignItems: 'center' }}><Code c={ad.code} /><Chip s={adState(ad)} /></div>
        <div style={{ fontWeight: 800, fontSize: 28, letterSpacing: '-0.04em', marginTop: 6 }}>{ad.brand}{ad.campaign ? ` · ${ad.campaign}` : ''}</div>
        <div className="muted" style={{ fontSize: 13 }}>{FORMATS[ad.format].label} · {ad.placements.map((p) => PLACE_LABEL[p] || p).join(' y ')}{range ? ` · ${range.from.toLocaleDateString('es-AR')} al ${new Date(range.to - 1000).toLocaleDateString('es-AR')}` : ''}</div>
      </div>}
      {st?.error && <p className="body" style={{ marginTop: 16 }}>No se pudieron traer las estadísticas: {st.error}</p>}
      {!st && <p className="body muted" style={{ marginTop: 16 }}>Cargando…</p>}
      {st && !st.error && <>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: 12, marginTop: 20 }}>
          {[[num(st.views), 'Vistas', 'veces que estuvo al menos 1 s en pantalla', 'var(--lim)'], [num(st.people), 'Personas', 'distintas que lo vieron', 'var(--cel)'], [num(freq, 1), 'Frecuencia', 'vistas por persona'], [num(st.clicks), 'Toques', 'lo tocaron y fueron al link'], [num(ctr, 1) + '%', 'CTR', 'toques cada 100 vistas'], [num(st.avg_ms / 1000, 1) + ' s', 'En pantalla', 'tiempo promedio visible']].map(([n, l, s, bg]) => (
            <div key={l} style={{ borderRadius: 20, padding: '16px 18px', background: bg || '#fff', boxShadow: bg ? 'none' : 'inset 0 0 0 1.5px #E6E2DA' }}><div style={{ fontWeight: 800, fontSize: 32, letterSpacing: '-0.04em', lineHeight: 1 }}>{n}</div><div style={{ fontSize: 11, letterSpacing: '.14em', textTransform: 'uppercase', marginTop: 8 }}>{l}</div><div style={{ fontSize: 12.5, fontWeight: 300, color: 'var(--gris)', marginTop: 3 }}>{s}</div></div>
          ))}
        </div>
        <div className="admin-two" style={{ marginTop: 18 }}>
          <div className="card" style={{ padding: 20 }}>
            <div className="between"><b style={{ fontSize: 17, letterSpacing: '-0.03em' }}>Vistas y toques por día</b><span className="light">celeste vistas · negro toques</span></div>
            {!days.length ? <p className="muted" style={{ fontSize: 13, marginTop: 14 }}>Todavía no hay vistas en este período.</p> :
              <div style={{ display: 'flex', gap: 6, alignItems: 'flex-end', height: 170, marginTop: 18, overflowX: 'auto' }}>
                {days.map((x) => <div key={x.d} title={`${x.d}: ${x.views} vistas, ${x.clicks} toques`} style={{ flex: '1 0 18px', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 }}><span style={{ fontSize: 10.5, fontWeight: 800 }}>{x.views}</span><div style={{ width: '100%', height: (x.views / maxV) * 120, minHeight: 2, background: 'var(--cel)', borderRadius: '6px 6px 2px 2px', position: 'relative' }}><div style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: x.views ? `${(x.clicks / x.views) * 100}%` : 0, background: 'var(--ink)', borderRadius: 2 }} /></div><span style={{ fontSize: 10, color: 'var(--gris)' }}>{Number(x.d.slice(8))}</span></div>)}
              </div>}
          </div>
          <div className="card" style={{ padding: 20 }}>
            <b style={{ fontSize: 17, letterSpacing: '-0.03em' }}>Dónde lo vieron</b>
            <div style={{ marginTop: 14, display: 'grid', gap: 12 }}>
              {(st.by_place || []).filter((p) => p.views || p.clicks).map((p) => <div key={p.place}><div className="between" style={{ fontSize: 14 }}><span style={{ fontWeight: 800 }}>{PLACE_LABEL[p.place] || p.place}</span><span><b>{num(p.views)}</b> <span className="muted" style={{ fontSize: 12.5 }}>vistas · {num(p.views ? (p.clicks / p.views) * 100 : 0, 1)}% CTR</span></span></div><div style={{ height: 10, borderRadius: 99, background: 'var(--cell)', marginTop: 6 }}><div style={{ width: `${st.views ? (p.views / st.views) * 100 : 0}%`, height: '100%', background: 'var(--lim)', borderRadius: 99, boxShadow: 'inset 0 0 0 1.5px var(--ink)' }} /></div></div>)}
              {!(st.by_place || []).some((p) => p.views) && <p className="muted" style={{ fontSize: 13 }}>Todavía no hay vistas.</p>}
            </div>
            <b style={{ fontSize: 17, letterSpacing: '-0.03em', display: 'block', marginTop: 22 }}>Quiénes lo vieron</b>
            {enough ? <>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 10 }}>{AGE.filter((k) => st.by_age?.[k]).map((k) => <span key={k} className="chip">{k === 'sin dato' ? 'Edad sin dato' : k} · {pct(st.by_age, k)}%</span>)}</div>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 8 }}>{Object.keys(st.by_zone || {}).sort((a, b) => st.by_zone[b] - st.by_zone[a]).slice(0, 6).map((k) => <span key={k} className="chip">{k === 'sin dato' ? 'Zona sin dato' : k} · {pct(st.by_zone, k)}%</span>)}</div>
              <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 8 }}>{Object.keys(st.by_device || {}).map((k) => <span key={k} className="chip">{DEVICE[k] || k} · {pct(st.by_device, k)}%</span>)}</div>
              <div className="muted" style={{ fontSize: 12, marginTop: 8 }}>Siempre en totales: nunca se muestra quién es cada persona.</div>
            </> : <p className="muted" style={{ fontSize: 13, marginTop: 8 }}>Se muestra cuando lo vean al menos {MIN_PEOPLE} personas, para que nadie se pueda reconocer.</p>}
          </div>
        </div>
      </>}
      {ad?.format === 'desafio' && <DesafioBlock s={ds} />}
    </div>
  )
}

// Los números propios del desafío: embudo, retención y atracción (supabase/44_desafio_medicion.sql)
function DesafioBlock({ s }) {
  if (!s) return <p className="body muted" style={{ marginTop: 18 }}>Cargando los números del desafío…</p>
  const p = (a, b) => (b ? Math.round((a / b) * 100) : 0)
  const base = s.vio_algo || s.anotados || 1
  const dd = s.dias_dist || {}, dos = (dd['2'] || 0) + (dd['3'] || 0) + (dd['4'] || 0)
  const vs = (a, b) => (!b ? '' : `${a >= b ? '+' : ''}${Math.round(((a - b) / b) * 100)}% vs. días anteriores`)
  const Bar = ({ l, n, of, bg, sub }) => <div><div className="between" style={{ fontSize: 14 }}><span style={{ fontWeight: 800 }}>{l}</span><span><b>{num(n)}</b>{sub && <span className="muted" style={{ fontSize: 12.5 }}> · {sub}</span>}</span></div><div style={{ height: 10, borderRadius: 99, background: 'var(--cell)', marginTop: 6 }}><div style={{ width: `${Math.min(100, p(n, of))}%`, height: '100%', background: bg || 'var(--cel)', borderRadius: 99 }} /></div></div>
  const Card = ({ t, children }) => <div className="card" style={{ padding: 20 }}><b style={{ fontSize: 17, letterSpacing: '-0.03em' }}>{t}</b><div style={{ marginTop: 14, display: 'grid', gap: 12 }}>{children}</div></div>
  const Line = ({ l, v, sub }) => <div className="between" style={{ fontSize: 14, gap: 10 }}><span>{l}{sub && <div className="muted" style={{ fontSize: 12 }}>{sub}</div>}</span><b style={{ fontSize: 16 }}>{v}</b></div>
  return (
    <div style={{ marginTop: 22 }}>
      <div className="between"><h2 className="h" style={{ fontSize: 22 }}>El desafío</h2>{s.quien_lo_ve === 'yo' && <span className="light">visible solo para vos: números de prueba</span>}</div>
      <div className="admin-two" style={{ marginTop: 12 }}>
        <Card t="Embudo">
          <Bar l="Vieron la ventana o la tarjeta" n={s.vio_algo} of={base} bg="var(--cel)" sub={`ventana ${num(s.vio_ventana)} · tarjeta ${num(s.vio_tarjeta)}`} />
          <Bar l="Tocaron la tarjeta" n={s.toco_tarjeta} of={base} bg="var(--cel)" />
          <Bar l="Se anotaron" n={s.anotados} of={base} bg="var(--lim)" sub={`${p(s.anotados, base)}% de quienes lo vieron`} />
          <Bar l="Completaron" n={s.completaron} of={base} bg="var(--ink)" sub={`${p(s.completaron, s.anotados)}% de los anotados`} />
        </Card>
        <Card t="Retener">
          {(s.entraron_por_dia || []).map((x) => <Bar key={x.d} l={`Entraron el ${new Date(x.d + 'T12:00:00-03:00').toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric' })}`} n={x.n} of={s.anotados || 1} bg="var(--lim)" sub={`${p(x.n, s.anotados)}%`} />)}
          <Line l="Volvieron 2 días o más" v={`${num(dos)} · ${p(dos, s.anotados)}%`} sub={`los 4 días: ${num(dd['4'] || 0)}`} />
          <Line l="Personas que cargaron algo" v={num(s.activos_periodo)} sub={vs(s.activos_periodo, s.activos_antes)} />
          <Line l="Participantes que volvieron a cargar" v={num(s.recuperados)} sub="no habían cargado nada en los días anteriores" />
        </Card>
        <Card t="Atraer">
          <Line l="Cuentas nuevas en el período" v={num(s.cuentas_nuevas)} sub={vs(s.cuentas_nuevas, s.cuentas_nuevas_antes)} />
          <Line l="Llegaron con el link de un participante" v={num(s.nuevas_por_participantes)} />
          <Line l="Participantes que sumaron a alguien" v={`${num(s.invitaron)} · ${p(s.invitaron, s.anotados)}%`} />
        </Card>
        <Card t="Títulos y tecoins">
          <Line l="Títulos cargados en toda la app" v={num(s.titulos_total)} sub={(vs(s.titulos_total, s.titulos_antes) || 'sin datos anteriores') + ' · sin importados'} />
          <Line l="Cargados por participantes" v={num(s.titulos_participantes)} sub={`${p(s.titulos_participantes, s.titulos_total)}% del total`} />
          <Line l="Tecoins que dio el desafío" v={num(s.tecoins)} />
        </Card>
      </div>
      <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>Los días cuentan desde que empieza el desafío. "Días anteriores" = la misma cantidad de días justo antes. Al terminar, el reporte llega por mail.</p>
    </div>
  )
}

// Reporte para mandarle a la marca (se imprime o se guarda como PDF desde el navegador)
function reportHtml(ad, st, range, { ctr, freq, enough, pct }) {
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
  const kpi = (n, l) => `<div class="k"><div class="n">${n}</div><div class="l">${l}</div></div>`
  const rows = (st.by_day || []).map((x) => `<tr><td>${x.d.split('-').reverse().join('/')}</td><td>${num(x.views)}</td><td>${num(x.clicks)}</td><td>${num(x.views ? (x.clicks / x.views) * 100 : 0, 1)}%</td></tr>`).join('')
  const places = (st.by_place || []).filter((p) => p.views).map((p) => `<tr><td>${esc(PLACE_LABEL[p.place] || p.place)}</td><td>${num(p.views)}</td><td>${num(p.clicks)}</td><td>${num(p.views ? (p.clicks / p.views) * 100 : 0, 1)}%</td></tr>`).join('')
  const chips = (obj, map) => Object.keys(obj || {}).map((k) => `<span class="c">${esc(map?.[k] || (k === 'sin dato' ? 'Sin dato' : k))} · ${pct(obj, k)}%</span>`).join('')
  return `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>teca · Reporte ${esc(ad.code)}</title>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,300;12..96,800&family=Instrument+Serif:ital@1&display=swap" rel="stylesheet">
<style>@page{size:A4;margin:16mm}body{font-family:'Bricolage Grotesque',sans-serif;font-weight:300;color:#141210;margin:0}.top{display:flex;justify-content:space-between;align-items:flex-end;border-bottom:1.5px solid #141210;padding-bottom:12px}.serif{font-family:'Instrument Serif',serif;font-style:italic;font-size:30px}h1{font-weight:800;font-size:26px;letter-spacing:-.03em;margin:14px 0 2px}.m{font-size:12px;color:#666}.ks{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin:18px 0}.k{border:1.5px solid #141210;border-radius:14px;padding:12px 14px}.k:nth-child(1){background:#E6F04A}.k:nth-child(2){background:#A9C6F2}.n{font-weight:800;font-size:26px;letter-spacing:-.03em}.l{font-size:10px;letter-spacing:.14em;text-transform:uppercase;margin-top:4px}h2{font-weight:800;font-size:15px;margin:20px 0 8px}table{width:100%;border-collapse:collapse;font-size:12px}td,th{text-align:left;padding:5px 6px;border-bottom:1px solid #DDD}th{font-size:10px;letter-spacing:.12em;text-transform:uppercase}.c{display:inline-block;border:1.2px solid #141210;border-radius:99px;padding:3px 9px;font-size:11px;font-weight:800;margin:0 4px 6px 0}.foot{margin-top:24px;background:#E6F04A;border-top:1.5px solid #141210;padding:8px 12px;font-size:11px;display:flex;justify-content:space-between}</style></head><body>
<div class="top"><div><span class="serif">teca</span><div class="m">Reporte de campaña</div></div><div class="m">${esc(ad.code)} · generado el ${new Date().toLocaleDateString('es-AR')}</div></div>
<h1>${esc(ad.brand)}${ad.campaign ? ' · ' + esc(ad.campaign) : ''}</h1>
<div class="m">${esc(FORMATS[ad.format].label)} · ${esc(ad.placements.map((p) => PLACE_LABEL[p] || p).join(' y '))} · del ${range.from.toLocaleDateString('es-AR')} al ${new Date(range.to - 1000).toLocaleDateString('es-AR')}</div>
<div class="ks">${kpi(num(st.views), 'Vistas')}${kpi(num(st.people), 'Personas alcanzadas')}${kpi(num(freq, 1), 'Vistas por persona')}${kpi(num(st.clicks), 'Toques')}${kpi(num(ctr, 1) + '%', 'CTR')}${kpi(num(st.avg_ms / 1000, 1) + ' s', 'Tiempo promedio en pantalla')}</div>
<div class="m">Una vista cuenta cuando el aviso estuvo al menos 1 segundo en pantalla, con la mitad visible.</div>
${places ? `<h2>Por ubicación</h2><table><tr><th>Ubicación</th><th>Vistas</th><th>Toques</th><th>CTR</th></tr>${places}</table>` : ''}
${enough ? `<h2>Audiencia</h2><div>${chips(st.by_age)}</div><div>${chips(st.by_zone)}</div><div>${chips(st.by_device, DEVICE)}</div><div class="m">Datos agregados, sin información personal.</div>` : ''}
${rows ? `<h2>Por día</h2><table><tr><th>Día</th><th>Vistas</th><th>Toques</th><th>CTR</th></tr>${rows}</table>` : ''}
<div class="foot"><span><span style="font-family:'Instrument Serif',serif;font-style:italic;font-size:15px">teca</span>™ · tu biblioteca de bolsillo</span><span>appteca.com.ar · contactoappteca@gmail.com</span></div>
</body></html>`
}
