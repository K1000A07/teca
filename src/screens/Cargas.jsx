import { useEffect, useState } from 'react'
import { sb } from '../supabase.js'
import { Avatar } from '../ui.jsx'

// Panel › Actividad › Cómo se cargan (ver supabase/57_cargas.sql)
// Lo de antes sale de items.imported y tour_seen; el detalle de "a mano" y el registro de importaciones, desde que se corrió el 57.
const DAY = 864e5
const H2 = { margin: 0, fontWeight: 800, fontSize: 17, letterSpacing: '-0.03em' }
const pct = (x, t) => (t ? Math.round((x / t) * 100) : 0)
const fecha = (d) => (d ? new Date(d).toLocaleDateString('es-AR', { day: 'numeric', month: 'numeric' }) : '')
const MANO = [['buscador', 'Del buscador', 'var(--cel)'], ['escrito', 'Escrito a mano', '#fff'], ['guardados', 'Desde guardados', 'var(--lim)'], ['amigo', 'De un amigo', 'var(--ink)'], ['sin_dato', 'Antes de medir', 'rgba(20,18,16,.12)']]
const KN = [['book', 'Libros'], ['movie', 'Pelis'], ['show', 'Series']]
const Dot = ({ bg }) => <span style={{ width: 10, height: 10, borderRadius: 99, flex: 'none', background: bg, boxShadow: 'inset 0 0 0 1.5px var(--ink)' }} />

function useCargas() {
  const [d, setD] = useState(null)
  useEffect(() => { sb.rpc('admin_cargas').then(({ data, error }) => setD(error ? { falta: true } : data || { falta: true })) }, [])
  return d
}

function Reparto({ d }) {
  const t = {}; KN.forEach(([k]) => { t[k] = { m: 0, i: 0 } })
  d.por_tipo.forEach((r) => { if (t[r.kind]) t[r.kind][r.imported ? 'i' : 'm'] += Number(r.n) })
  const mano = KN.reduce((a, [k]) => a + t[k].m, 0), imp = KN.reduce((a, [k]) => a + t[k].i, 0), tot = mano + imp
  const o = d.origen || {}
  const medidos = MANO.filter(([k]) => k !== 'sin_dato').reduce((a, [k]) => a + Number(o[k] || 0), 0)
  return (
    <section className="adm-card cell" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div className="between"><h2 style={H2}>Cómo se cargaron</h2><span className="adm-tape" style={{ transform: 'rotate(-2deg)' }}>{tot} TÍTULOS</span></div>
      <div className="row" style={{ gap: 28, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        <div><div style={{ fontWeight: 300, fontSize: 14 }}>A mano</div><div className="row" style={{ gap: 8, alignItems: 'baseline' }}><span style={{ fontSize: 52, fontWeight: 800, letterSpacing: '-0.05em', lineHeight: .9 }}>{mano}</span><span style={{ fontWeight: 800, fontSize: 15 }}>{pct(mano, tot)}%</span></div></div>
        <div><div style={{ fontWeight: 300, fontSize: 14 }}>Importados</div><div className="row" style={{ gap: 8, alignItems: 'baseline' }}><span style={{ fontSize: 52, fontWeight: 800, letterSpacing: '-0.05em', lineHeight: .9 }}>{imp}</span><span style={{ fontWeight: 800, fontSize: 15 }}>{pct(imp, tot)}%</span></div></div>
      </div>
      <div style={{ display: 'flex', height: 14, borderRadius: 99, overflow: 'hidden', background: '#fff', boxShadow: 'inset 0 0 0 1.5px var(--ink)' }}>
        <div style={{ width: `${pct(mano, tot)}%`, background: 'var(--cel)' }} /><div style={{ width: `${100 - pct(mano, tot)}%`, background: 'var(--lim)', borderLeft: mano && imp ? '1.5px solid var(--ink)' : 0 }} />
      </div>
      <div><table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13.5 }}>
        <thead><tr style={{ fontSize: 10, letterSpacing: '.14em', textTransform: 'uppercase' }}><th style={{ textAlign: 'left', fontWeight: 300, paddingBottom: 6 }} /><th style={{ textAlign: 'right', fontWeight: 300 }}>A mano</th><th style={{ textAlign: 'right', fontWeight: 300 }}>Importados</th><th style={{ textAlign: 'right', fontWeight: 300 }}>% imp.</th></tr></thead>
        <tbody>{KN.map(([k, l]) => <tr key={k} style={{ borderTop: '1px solid rgba(20,18,16,.12)' }}><td style={{ padding: '7px 0', fontWeight: 800 }}>{l}</td><td style={{ textAlign: 'right' }}>{t[k].m}</td><td style={{ textAlign: 'right' }}>{t[k].i || '—'}</td><td style={{ textAlign: 'right', fontWeight: 300 }}>{t[k].i ? `${pct(t[k].i, t[k].m + t[k].i)}%` : '—'}</td></tr>)}</tbody>
      </table></div>
      <div>
        <div style={{ fontSize: 11, fontWeight: 800, letterSpacing: '.06em' }}>LOS DE A MANO, CÓMO</div>
        <div style={{ display: 'grid', gap: 7, marginTop: 8, fontSize: 13 }}>
          {MANO.filter(([k]) => o[k]).map(([k, l, bg]) => <div key={k} className="row" style={{ gap: 8 }}><Dot bg={bg} /><span style={{ flex: 1, fontWeight: 300 }}>{l}</span><b>{o[k]}</b><span style={{ fontWeight: 300, minWidth: 38, textAlign: 'right' }}>{k === 'sin_dato' ? '' : `${pct(o[k], medidos)}%`}</span></div>)}
        </div>
        <div style={{ fontWeight: 300, fontSize: 12, marginTop: 8 }}>{medidos ? `Se mide desde el ${fecha(d.origen_desde)}. ` : 'Se empieza a medir con la próxima carga. '}Los porcentajes son sobre lo medido; lo de antes queda como "Antes de medir".</div>
      </div>
    </section>
  )
}

function Embudo({ d }) {
  const e = d.embudo, max = Math.max(1, e.personas)
  const pasos = [['Personas en teca', e.personas, '#fff'], ['Vieron la ventana de importar', e.ventana, 'var(--cell)'], ['Entraron a Importar', e.entraron, 'var(--cel)'], ['Importaron algo', e.importaron, 'var(--ink)']]
  return (
    <section className="adm-card" style={{ background: 'var(--lim)', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="between"><h2 style={H2}>Importar</h2><span className="adm-ink-chip" style={{ fontSize: 11.5 }}>{pct(e.importaron, e.personas)}% IMPORTÓ</span></div>
      <div style={{ display: 'grid', gap: 11 }}>
        {pasos.map(([l, n, bg], i) => (
          <div key={l}>
            <div className="between" style={{ fontSize: 14 }}><span style={{ fontWeight: i === 3 ? 800 : 300 }}>{l}</span><span><b>{n}</b>{i > 0 && <span style={{ fontWeight: 300, fontSize: 12.5 }}> · {pct(n, e.personas)}%</span>}</span></div>
            <div style={{ height: 10, borderRadius: 99, background: 'rgba(255,255,255,.55)', marginTop: 5, overflow: 'hidden' }}><div style={{ width: `${(n / max) * 100}%`, height: '100%', background: bg, borderRadius: 99, boxShadow: 'inset 0 0 0 1.5px var(--ink)' }} /></div>
          </div>))}
      </div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10, marginTop: 'auto' }}>
        <div className="adm-mini"><div className="adm-mini-l">GOODREADS</div><div className="adm-mini-n">{e.goodreads}</div><div style={{ fontWeight: 300, fontSize: 12 }}>personas · {d.libros} libros</div></div>
        <div className="adm-mini" style={{ background: 'var(--cel)' }}><div className="adm-mini-l">LETTERBOXD</div><div className="adm-mini-n">{e.letterboxd}</div><div style={{ fontWeight: 300, fontSize: 12 }}>personas · {d.pelis} pelis</div></div>
      </div>
      <div style={{ fontWeight: 300, fontSize: 12 }}>La ventana solo le aparece a quien todavía no importó. "Entraron" cuenta a quien abrió Importar al menos una vez.</div>
    </section>
  )
}

function PorDia({ items }) {
  const days = [...Array(14)].map((_, i) => { const x = new Date(Date.now() - (13 - i) * DAY); x.setHours(0, 0, 0, 0); return x })
  const per = days.map((x) => { const a = x.getTime(), b = a + DAY; const r = { m: 0, i: 0 }; items.forEach((it) => { const t = new Date(it.created_at).getTime(); if (t >= a && t < b) r[it.imported ? 'i' : 'm']++ }); return r })
  const max = Math.max(1, ...per.map((r) => r.m + r.i))
  const tm = per.reduce((a, r) => a + r.m, 0), ti = per.reduce((a, r) => a + r.i, 0)
  return (
    <section className="adm-card">
      <div className="between"><h2 style={H2}>A mano e importados, por día</h2><span className="adm-tape" style={{ background: 'var(--cel)' }}>14 DÍAS</span></div>
      <div style={{ display: 'flex', alignItems: 'flex-end', gap: 5, height: 132, marginTop: 14 }}>
        {per.map((r, i) => (
          <div key={i} title={`${days[i].toLocaleDateString('es-AR')}: ${r.m} a mano · ${r.i} importados`} style={{ flex: 1, minWidth: 0, height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', alignItems: 'center', gap: 3 }}>
            <span style={{ fontWeight: 800, fontSize: 10, lineHeight: 1 }}>{r.m + r.i}</span>
            <div style={{ width: '100%', height: `${Math.max(3, ((r.m + r.i) / max) * 84)}%`, display: 'flex', flexDirection: 'column', borderRadius: '5px 5px 2px 2px', overflow: 'hidden', boxShadow: r.i ? 'inset 0 0 0 1.5px var(--ink)' : 'none' }}>
              {r.i > 0 && <div style={{ flex: r.i, background: 'var(--lim)' }} />}
              <div style={{ flex: r.m || (r.i ? 0 : 1), background: 'var(--cel)' }} />
            </div>
          </div>))}
      </div>
      <div className="between" style={{ fontSize: 11, fontWeight: 300, marginTop: 6 }}><span>{days[0].getDate()}/{days[0].getMonth() + 1}</span><span>Hoy</span></div>
      <div className="row" style={{ gap: 14, fontSize: 12.5, marginTop: 10, flexWrap: 'wrap' }}>
        <span className="row" style={{ gap: 6 }}><Dot bg="var(--cel)" /><b>{tm}</b> <span style={{ fontWeight: 300 }}>a mano</span></span>
        <span className="row" style={{ gap: 6 }}><Dot bg="var(--lim)" /><b>{ti}</b> <span style={{ fontWeight: 300 }}>importados</span></span>
      </div>
    </section>
  )
}

function Registro({ d, byId }) {
  const r = d.registro || {}
  const nada = !r.desde
  return (
    <section className="adm-card">
      <div className="between"><h2 style={H2}>Registro de importaciones</h2><span className="adm-tape">{nada ? 'DESDE HOY' : `DESDE EL ${fecha(r.desde)}`}</span></div>
      {nada ? <p style={{ fontWeight: 300, fontSize: 14, margin: '14px 0 0', lineHeight: 1.4 }}>Todavía no hubo importaciones desde que se empezó a registrar. Acá vas a ver cuántas veces importa cada persona, desde dónde entró, los duplicados ignorados y los errores.</p> : (<>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10, marginTop: 14 }}>
          <div className="adm-mini"><div className="adm-mini-l">IMPORTACIONES</div><div className="adm-mini-n">{r.veces}</div></div>
          <div className="adm-mini"><div className="adm-mini-l">DUPLICADOS IGNORADOS</div><div className="adm-mini-n">{r.duplicados}</div></div>
          <div className="adm-mini" style={{ background: 'var(--cell)' }}><div className="adm-mini-l">DESDE LA VENTANA</div><div className="adm-mini-n">{r.ventana}</div></div>
          <div className="adm-mini" style={{ background: 'var(--cell)' }}><div className="adm-mini-l">DESDE AJUSTES</div><div className="adm-mini-n">{r.ajustes}</div></div>
        </div>
        <div className="between" style={{ marginTop: 14, fontSize: 14 }}><b>Errores</b><b>{r.errores}</b></div>
        {(r.ultimos_errores || []).map((e, i) => <div key={i} style={{ fontSize: 12.5, padding: '7px 0', borderTop: '1px solid var(--line)' }}><b>{byId[e.user_id]?.name || 'Alguien'}</b> <span style={{ fontWeight: 300 }}>· {e.fuente} · {fecha(e.created_at)}</span><div style={{ fontWeight: 300 }}>{e.error}</div></div>)}
      </>)}
    </section>
  )
}

function Quienes({ d, byId }) {
  const rows = d.quienes || []
  return (
    <section className="adm-card" style={{ marginTop: 18 }}>
      <div className="between"><h2 style={H2}>Quiénes importaron</h2><span className="adm-tape">{rows.length}</span></div>
      {!rows.length ? <p style={{ fontWeight: 300, fontSize: 14, margin: '12px 0 0' }}>Todavía nadie importó.</p> : (
        <div className="adm-nosticky" style={{ overflowX: 'auto', marginTop: 10 }}>
          <table className="admin-table">
            <thead><tr><th>Persona</th><th>Fuente</th><th>Libros imp.</th><th>Pelis imp.</th><th>A mano</th><th>Primera vez</th><th>Veces*</th></tr></thead>
            <tbody>{rows.map((q) => { const u = byId[q.user_id]; return (
              <tr key={q.user_id}>
                <td><div className="row" style={{ gap: 8 }}><Avatar p={{ ...u, color: u?.color || '#EEE' }} s={26} /><span><b>{u?.name || u?.email || '—'}</b> {u?.username && <span style={{ fontWeight: 300, fontSize: 12.5 }}>@{u.username}</span>}</span></div></td>
                <td><div className="row" style={{ gap: 4 }}>{q.libros > 0 && <span className="adm-tag adm-origen" style={{ background: 'var(--lim)' }}>Goodreads</span>}{q.pelis > 0 && <span className="adm-tag adm-origen" style={{ background: 'var(--cel)' }}>Letterboxd</span>}</div></td>
                <td>{q.libros || '—'}</td><td>{q.pelis || '—'}</td><td>{q.a_mano}</td>
                <td style={{ fontWeight: 300 }}>{fecha(q.primera)}</td><td>{q.veces || '—'}</td>
              </tr>) })}</tbody>
          </table>
          <p style={{ fontWeight: 300, fontSize: 12, margin: '8px 0 0' }}>* Veces: solo desde que se empezó a registrar.</p>
        </div>)}
    </section>
  )
}

export function CargasPanel({ items, byId }) {
  const data = useCargas()
  if (!data) return <p className="body muted">Cargando…</p>
  if (data.falta) return <section className="adm-card cell" style={{ fontSize: 14 }}><b>Falta correr supabase/57_cargas.sql</b> en Supabase para ver cómo se cargan los títulos.</section>
  const qs = data.quienes || []
  const d = { ...data, libros: qs.reduce((a, q) => a + Number(q.libros), 0), pelis: qs.reduce((a, q) => a + Number(q.pelis), 0) }
  return (<>
    <div className="adm-row2"><Reparto d={d} /><Embudo d={d} /></div>
    <div className="adm-row2" style={{ marginTop: 18 }}><PorDia items={items} /><Registro d={d} byId={byId} /></div>
    <Quienes d={d} byId={byId} />
  </>)
}
