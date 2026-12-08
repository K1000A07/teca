import { useEffect, useMemo, useState } from 'react'
import { sb } from '../supabase.js'
import { timeAgo } from '../lib.js'

// Panel › Notificaciones › Automáticas: reglas armadas con piezas que se combinan.
// La base las revisa cada 15 minutos (supabase/33_avisos_automaticos.sql) y api/push-auto.js manda los avisos.
export const OPENS = [['/app', 'Mi teca'], ['/app?tab=friends', 'Amigos'], ['/app?tab=news', 'Novedades'], ['/app?tab=rank', 'Ranking'], ['/app?tab=me', 'Mi perfil']]
const TRIGGERS = [['alta', 'Después de crear la cuenta'], ['inactivo', 'Cuando deja de entrar'], ['fecha', 'Día y hora fijos'], ['podio_sube', 'Entra al podio'], ['podio_baja', 'Sale del podio'], ['solicitud', 'Recibe una solicitud de amistad']]
const ORIGENES = [['invitacion', 'Invitación personal'], ['regalo', 'Link de regalo'], ['landing', 'appteca.com.ar'], ['directo', 'Directo a la app'], ['app', 'App instalada'], ['none', 'Sin dato']]
const CELUS = [['ios_app', 'iPhone con la app'], ['ios_web', 'iPhone en Safari'], ['android', 'Android'], ['desktop', 'Compu']]
const UNITS = [[1, 'minutos'], [60, 'horas'], [1440, 'días']]
const EMPTY = { name: 'Regla nueva', enabled: false, trigger: 'alta', delay_minutes: 60, send_at: null, audience: {}, title: '', body: '', url: '/app', nota: null }

const bestUnit = (m) => (m && m % 1440 === 0 ? 1440 : m && m % 60 === 0 ? 60 : 1)
function delayText(m) { const u = bestUnit(m), n = m / u; const w = u === 1440 ? (n === 1 ? 'día' : 'días') : u === 60 ? (n === 1 ? 'hora' : 'horas') : (n === 1 ? 'minuto' : 'minutos'); return `${n} ${w}` }
const toLocal = (iso) => { if (!iso) return ''; const d = new Date(iso); return new Date(d - d.getTimezoneOffset() * 6e4).toISOString().slice(0, 16) }
const label = (list, k) => list.find(([v]) => v === k)?.[1] || k

export function describe(r) {
  const a = r.audience || {}
  const when = r.trigger === 'solicitud' ? 'le mandan una solicitud de amistad' : r.trigger === 'podio_sube' ? 'entra al top 3 del ranking' : r.trigger === 'podio_baja' ? 'sale del top 3 del ranking'
    : r.trigger === 'fecha' ? (r.send_at ? new Date(r.send_at).toLocaleString('es-AR', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : 'sin fecha')
    : r.trigger === 'inactivo' ? `${delayText(r.delay_minutes)} sin entrar` : `${delayText(r.delay_minutes)} después de crear la cuenta`
  const who = []
  if (a.origen?.length) who.push(a.origen.map((o) => label(ORIGENES, o)).join(' o '))
  if (a.celu?.length) who.push(a.celu.map((c) => label(CELUS, c)).join(' o '))
  if (a.titulos_max === 1 && a.titulos_min == null) who.push('sin títulos')
  else { if (a.titulos_min != null) who.push(`${a.titulos_min}+ títulos`); if (a.titulos_max != null) who.push(`menos de ${a.titulos_max} títulos`) }
  if (a.amigos) who.push(a.amigos === 'con' ? 'con amigos' : 'sin amigos')
  return [when, who.length ? who.join(' · ') : 'todas las personas'].join(' · ')
}

function Toggle({ on, disabled, onChange }) {
  return <button type="button" role="switch" aria-checked={on} disabled={disabled} onClick={(e) => { e.stopPropagation(); onChange(!on) }} style={{ flex: 'none', width: 42, height: 24, borderRadius: 99, border: 0, padding: 0, position: 'relative', cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.4 : 1, background: on ? 'var(--ink)' : 'rgba(20,18,16,.15)' }}><span style={{ position: 'absolute', top: 3, left: on ? 21 : 3, width: 18, height: 18, borderRadius: '50%', background: on ? 'var(--lim)' : '#fff', boxShadow: '0 1px 3px rgba(0,0,0,.25)', transition: 'left .15s' }} /></button>
}
const Chips = ({ list, value, onPick, multi }) => (
  <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
    {list.map(([k, l]) => { const on = multi ? (value || []).includes(k) : value === k; return <button type="button" key={String(k)} className={`chip ${on ? 'on' : ''}`} onClick={() => onPick(k)}>{l}</button> })}
  </div>
)
const Field = ({ t, children }) => <div className="field"><span className="light">{t}</span>{children}</div>

export function AutoPanel({ say }) {
  const [rules, setRules] = useState(null)
  const [stats, setStats] = useState({})
  const [sel, setSel] = useState(null)
  const [d, setD] = useState(null)
  const [unit, setUnit] = useState(60)
  const [busy, setBusy] = useState(false)
  const [prev, setPrev] = useState(null)

  async function load(keep) {
    const { data, error } = await sb.from('push_rules').select('*').order('created_at')
    if (error) { setRules([]); return }
    setRules(data || [])
    const s = await sb.rpc('push_rule_stats')
    setStats(Object.fromEntries((s.data || []).map((x) => [x.rule_id, x])))
    const pick = (data || []).find((r) => r.id === (keep || sel)) || (data || [])[0]
    if (pick) open(pick)
  }
  useEffect(() => { load() }, [])
  function open(r) { setSel(r.id); setD({ ...r, audience: { ...(r.audience || {}) } }); setUnit(bestUnit(r.delay_minutes)) }
  const set = (k, v) => setD((x) => ({ ...x, [k]: v }))
  const setA = (k, v) => setD((x) => { const a = { ...x.audience }; if (v == null || v === '' || (Array.isArray(v) && !v.length)) delete a[k]; else a[k] = v; return { ...x, audience: a } })
  const toggleIn = (k, v) => { const cur = d.audience[k] || []; setA(k, cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v]) }

  const audKey = JSON.stringify(d?.audience || {})
  useEffect(() => {
    if (!d) return
    setPrev(null)
    const t = setTimeout(() => sb.rpc('push_rule_preview', { a: d.audience }).then(({ data }) => setPrev(data?.[0] || null)), 350)
    return () => clearTimeout(t)
  }, [audKey, sel])

  async function save() {
    if (!d.title.trim()) return say('Falta el título del aviso')
    if (d.trigger === 'fecha' && !d.send_at) return say('Elegí el día y la hora')
    setBusy(true)
    const row = { name: d.name.trim() || 'Regla', trigger: d.trigger, delay_minutes: d.delay_minutes, send_at: d.trigger === 'fecha' ? d.send_at : null, audience: d.audience, title: d.title.trim(), body: d.body.trim(), url: d.url }
    const q = d.id ? sb.from('push_rules').update(row).eq('id', d.id).select().single() : sb.from('push_rules').insert({ ...row, enabled: false }).select().single()
    const { data, error } = await q
    setBusy(false)
    if (error) return say('No se pudo guardar')
    say(d.id ? 'Regla guardada' : 'Regla creada. Prendela cuando quieras que empiece')
    load(data.id)
  }
  async function toggle(r, on) {
    if (on && !r.title) return say('Primero escribile el título')
    setRules((xs) => xs.map((x) => (x.id === r.id ? { ...x, enabled: on } : x)))
    if (d?.id === r.id) set('enabled', on)
    const { error } = await sb.from('push_rules').update({ enabled: on }).eq('id', r.id)
    if (error) { say('No se pudo cambiar'); load(r.id) } else say(on ? 'Prendida: se revisa cada 15 minutos' : 'Pausada')
  }
  async function del() {
    if (!d.id) { setD(null); setSel(null); return load() }
    if (!confirm('¿Borrar esta regla?')) return
    await sb.from('push_rules').delete().eq('id', d.id)
    setSel(null); setD(null); load()
  }
  function nueva() { setSel('new'); setD({ ...EMPTY, audience: {} }); setUnit(60) }

  if (rules === null) return <p className="body muted">Cargando…</p>
  if (!rules.length && !d) return (
    <div style={{ maxWidth: 520 }}>
      <p className="body">Todavía no hay reglas. Si es la primera vez, falta correr <b>supabase/33_avisos_automaticos.sql</b> en Supabase.</p>
      <button className="chip" style={{ marginTop: 12, padding: '10px 16px', fontSize: 14 }} onClick={nueva}>+ Nueva regla</button>
    </div>
  )
  const n = unit ? Math.round(d ? d.delay_minutes / unit : 0) : 0
  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 340px) minmax(0, 1fr)', gap: 36, alignItems: 'start' }}>
      <div>
        {rules.map((r) => { const st = stats[r.id]; return (
          <div key={r.id} onClick={() => open(r)} style={{ cursor: 'pointer', borderRadius: 18, padding: '16px 18px', marginBottom: 12, background: '#fff', boxShadow: sel === r.id ? 'inset 0 0 0 2px var(--ink)' : 'inset 0 0 0 1.5px #E6E2DA' }}>
            <div className="between" style={{ gap: 10 }}><b style={{ fontSize: 16, letterSpacing: '-0.02em' }}>{r.name}</b><Toggle on={r.enabled} disabled={!!r.nota} onChange={(on) => toggle(r, on)} /></div>
            <div style={{ fontSize: 12.5, fontWeight: 300, color: 'var(--gris)', marginTop: 4, lineHeight: 1.35 }}>{describe(r)}</div>
            {r.nota ? <div style={{ marginTop: 10 }}><span className="tape" style={{ background: 'var(--cel)', fontSize: 9.5, transform: 'rotate(-2deg)' }}>{r.nota.toUpperCase()}</span></div>
              : <div style={{ fontSize: 12.5, fontWeight: 800, marginTop: 10 }}>{st ? `Salió ${st.sent} ${st.sent === 1 ? 'vez' : 'veces'} · la última ${timeAgo(st.last_sent)}` : 'Todavía no salió'}</div>}
          </div>) })}
        <button className="chip" style={{ padding: '10px 16px', fontSize: 14 }} onClick={nueva}>+ Nueva regla</button>
      </div>

      {d && <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 460px) minmax(0, 1fr)', gap: 32, alignItems: 'start' }}>
        <div>
          <label className="field" style={{ marginTop: 0 }}><span className="light">Nombre (solo lo ves vos)</span><input className="input" value={d.name} onChange={(e) => set('name', e.target.value)} /></label>

          <Field t="Cuándo"><Chips list={TRIGGERS} value={d.trigger} onPick={(k) => set('trigger', k)} /></Field>
          {d.trigger === 'solicitud' ? <p style={{ fontWeight: 300, fontSize: 14, marginTop: 8 }}>Apenas alguien le manda una solicitud. Podés usar {'{nombre}'} (quien la manda) en el título o el texto.</p>
            : d.trigger.startsWith('podio') ? <p style={{ fontWeight: 300, fontSize: 14, marginTop: 8 }}>Ranking general del año, de toda la app. Podés usar {'{nombre}'} en el título o el texto.</p>
            : d.trigger === 'fecha'
            ? <input className="input" type="datetime-local" style={{ marginTop: 8, maxWidth: 260 }} value={toLocal(d.send_at)} onChange={(e) => set('send_at', e.target.value ? new Date(e.target.value).toISOString() : null)} />
            : <div className="row" style={{ gap: 8, alignItems: 'center', marginTop: 8, flexWrap: 'wrap' }}>
                <input className="input" type="number" min="0" value={n} onChange={(e) => set('delay_minutes', Math.max(0, Number(e.target.value) || 0) * unit)} style={{ width: 72, textAlign: 'center' }} />
                <Chips list={UNITS} value={unit} onPick={(u) => { setUnit(u); set('delay_minutes', n * u) }} />
                <span style={{ fontWeight: 300, fontSize: 14 }}>{d.trigger === 'alta' ? 'después de crear la cuenta' : 'sin entrar'}</span>
              </div>}

          <div style={{ marginTop: 22, padding: '4px 16px 16px', borderRadius: 18, background: 'var(--cell)' }}>
            <Field t="A quién · si no elegís nada, a todas las personas"><span /></Field>
            <Field t="Vino por"><Chips multi list={ORIGENES} value={d.audience.origen} onPick={(k) => toggleIn('origen', k)} /></Field>
            <Field t="Usa teca desde"><Chips multi list={CELUS} value={d.audience.celu} onPick={(k) => toggleIn('celu', k)} /></Field>
            <Field t="Títulos cargados">
              <div className="row" style={{ gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 300, fontSize: 14 }}>al menos</span><input className="input" type="number" min="0" placeholder="—" value={d.audience.titulos_min ?? ''} onChange={(e) => setA('titulos_min', e.target.value === '' ? null : Number(e.target.value))} style={{ width: 72, textAlign: 'center', background: '#fff' }} />
                <span style={{ fontWeight: 300, fontSize: 14 }}>y menos de</span><input className="input" type="number" min="1" placeholder="—" value={d.audience.titulos_max ?? ''} onChange={(e) => setA('titulos_max', e.target.value === '' ? null : Number(e.target.value))} style={{ width: 72, textAlign: 'center', background: '#fff' }} />
                <button type="button" className={`chip ${d.audience.titulos_max === 1 && d.audience.titulos_min == null ? 'on' : ''}`} onClick={() => { setA('titulos_min', null); setA('titulos_max', 1) }}>ninguno</button>
              </div>
            </Field>
            <Field t="Amigos"><Chips list={[['', 'Da igual'], ['con', 'Con amigos'], ['sin', 'Sin amigos']]} value={d.audience.amigos || ''} onPick={(k) => setA('amigos', k)} /></Field>
            <div style={{ fontSize: 13.5, marginTop: 14 }}>{prev ? <>Hoy coinciden <b>{prev.matches}</b> {prev.matches === 1 ? 'persona' : 'personas'} · <b>{prev.with_push}</b> con los avisos activados</> : <span className="muted">Contando…</span>}</div>
          </div>

          <label className="field"><span className="light">Título · hasta 80 caracteres</span><input className="input" maxLength={80} value={d.title} onChange={(e) => set('title', e.target.value)} placeholder="Tu estante te está esperando" /></label>
          <label className="field"><span className="light">Texto · hasta 200 caracteres</span><textarea className="input" maxLength={200} value={d.body} onChange={(e) => set('body', e.target.value)} /></label>
          <Field t="Al tocarla, abre"><Chips list={OPENS} value={d.url} onPick={(u) => set('url', u)} /></Field>
          <div style={{ marginTop: 20 }}><button className="btn" disabled={busy} onClick={save}>{busy ? 'Guardando…' : d.id ? 'Guardar' : 'Crear regla'}</button></div>
          <div style={{ textAlign: 'center', marginTop: 12 }}><button className="linkbtn" style={{ fontWeight: 300, fontSize: 13, color: '#B33' }} onClick={del}>{d.id ? 'Borrar regla' : 'Cancelar'}</button></div>
        </div>
        <div>
          <div className="light">Así se ve en el celu</div>
          <div style={{ marginTop: 10, maxWidth: 380, background: 'rgba(245,245,245,.95)', borderRadius: 22, padding: 14, boxShadow: '0 10px 30px -10px rgba(0,0,0,.3)', display: 'flex', gap: 12 }}>
            <img src="/icons/icon-192.png" alt="" style={{ width: 38, height: 38, borderRadius: 9 }} />
            <div style={{ flex: 1, minWidth: 0 }}><div className="between"><b style={{ fontSize: 14 }}>{(d.title || 'Título del aviso').replaceAll('{nombre}', 'Cami')}</b><span className="muted" style={{ fontSize: 12 }}>ahora</span></div><div style={{ fontSize: 14, fontWeight: 300, marginTop: 2 }}>{(d.body || 'El texto aparece acá.').replaceAll('{nombre}', 'Cami')}</div></div>
          </div>
          <p className="muted" style={{ fontSize: 13, marginTop: 14, lineHeight: 1.45 }}>
            {d.trigger === 'solicitud' ? 'Le llega cada vez que alguien le manda una solicitud de amistad, como máximo una vez por día por la misma persona. Sale en el momento, a quien tiene los avisos activados y no los apagó en Ajustes. La solicitud queda siempre en Novedades.'
              : d.trigger.startsWith('podio') ? `Le llega cada vez que ${d.trigger === 'podio_sube' ? 'entra al' : 'sale del'} top 3, como máximo un aviso del podio por día (si vuelve a cambiar ese día, se actualiza en Novedades sin otro aviso). Queda siempre en Novedades; el push, a quien tiene los avisos activados.`
              : d.trigger === 'alta' ? 'Le llega una sola vez a cada persona. Si a esa hora no tiene los avisos activados, le llega cuando los active, dentro de los primeros 3 días.'
              : d.trigger === 'inactivo' ? 'Le llega una vez por cada vez que deja de entrar. Si vuelve y otra vez deja, le vuelve a llegar.'
              : 'Sale en la primera revisión después de esa hora, a quienes tengan los avisos activados.'}{d.trigger === 'solicitud' ? ' Se manda solo si la regla está prendida.' : ' Las reglas se revisan cada 15 minutos y se mandan solo si están prendidas.'}
          </p>
        </div>
      </div>}
    </div>
  )
}
