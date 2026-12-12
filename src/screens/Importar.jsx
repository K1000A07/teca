import { useEffect, useRef, useState } from 'react'
import { sb } from '../supabase.js'
import { Back, Sheet } from '../ui.jsx'
import { IMPORT_COINS, MIN_TITULOS_BONO, THIS_YEAR, enrich, huellaArchivo, prepare, readGoodreads, readLetterboxd } from '../importar.js'
import { logImport } from '../cargas.js'

// "Importar lo que ya viste": Letterboxd (.zip/.csv) y Goodreads (.csv).
// El tutorial se muestra la primera vez que se toca la fila de Ajustes (importar1 en tour_seen).
export const IMPORTAR_SEEN = 'importar1'

const Num = ({ n }) => <div style={{ width: 26, height: 26, borderRadius: '50%', background: 'var(--lim)', boxShadow: 'inset 0 0 0 1.5px var(--ink)', flex: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 800, fontSize: 13 }}>{n}</div>
const Step = ({ n, children }) => <div className="row" style={{ gap: 12, alignItems: 'flex-start', marginTop: 14, fontSize: 15, lineHeight: 1.35 }}><Num n={n} />{children}</div>
const ext = (href, t) => <a href={href} target="_blank" rel="noopener noreferrer" style={{ display: 'inline-block', marginTop: 8, border: '1.5px solid var(--ink)', borderRadius: 99, padding: '7px 14px', fontSize: 13, fontWeight: 800, color: 'var(--ink)', textDecoration: 'none' }}>{t} ↗</a>

export function ImportTutorial({ onClose }) {
  const y = THIS_YEAR()
  return (
    <Sheet onClose={onClose}>
      <h2 className="h" style={{ fontSize: 30, lineHeight: 1.05, margin: 0 }}>Importar títulos</h2>
      <Step n={1}><div><b style={{ fontWeight: 800 }}>{IMPORT_COINS} tecoins por Goodreads y {IMPORT_COINS} por Letterboxd.</b> Cada fuente da sus tecoins una sola vez.</div></Step>
      <Step n={2}><div><b style={{ fontWeight: 800 }}>El ranking cuenta solo {y}.</b> Los títulos de otros años quedan en tu estante.</div></Step>
      <Step n={3}><div><b style={{ fontWeight: 800 }}>Revisá cada título.</b> Algunas reseñas o datos pueden no pasar.</div></Step>
      <div className="light" style={{ marginTop: 22, borderTop: '1px solid var(--line)', paddingTop: 14, letterSpacing: '.18em' }}>Cómo sacar el archivo</div>
      <p style={{ margin: '10px 0 0', fontSize: 14, lineHeight: 1.4 }}><b style={{ fontWeight: 800 }}>Goodreads:</b> Mis libros → Importar y exportar → Exportar biblioteca.</p>
      {ext('https://www.goodreads.com/review/import', 'Abrir Goodreads')}
      <p style={{ margin: '6px 0 0', fontWeight: 300, fontSize: 12, color: 'var(--gris)' }}>Descargar solo desde la web, no desde la app de Goodreads.</p>
      <p style={{ margin: '14px 0 0', fontSize: 14, lineHeight: 1.4 }}><b style={{ fontWeight: 800 }}>Letterboxd:</b> Configuración → Datos → Exportar tus datos. Se baja un .zip: subilo tal cual, sin descomprimir.</p>
      {ext('https://letterboxd.com/settings/data/', 'Abrir Letterboxd')}
      <p style={{ margin: '6px 0 0', fontWeight: 300, fontSize: 12, color: 'var(--gris)' }}>Descargar solo desde la web, no desde la app de Letterboxd.</p>
      <button className="btn" style={{ marginTop: 24 }} onClick={onClose}>Entendido</button>
    </Sheet>
  )
}

// Cartel mientras se buscan las tapas: no se puede cerrar y avisa que dejen la pantalla abierta
function Buscando({ done, total }) {
  const pct = total ? Math.round((done / total) * 100) : 0
  return (
    <div role="alertdialog" aria-modal="true" aria-label="Buscando tapas" style={{ position: 'fixed', inset: 0, zIndex: 95 }}>
      <div style={{ position: 'fixed', inset: 0, background: 'rgba(20,18,16,.62)' }} />
      <div style={{ position: 'fixed', left: 'max(22px, calc(50% - 198px))', right: 'max(22px, calc(50% - 198px))', top: '50%', transform: 'translateY(-50%)', background: '#FAFAF7', borderRadius: 28, padding: '26px 22px 22px' }}>
        <div className="light" style={{ letterSpacing: '.18em' }}>Importando</div>
        <h2 className="h" style={{ fontSize: 30, lineHeight: 1.05, margin: '6px 0 0' }}>Buscando <span className="teca">tapas</span></h2>
        <div style={{ marginTop: 18, height: 12, borderRadius: 99, background: 'var(--cell)', boxShadow: 'inset 0 0 0 1.5px var(--ink)', overflow: 'hidden' }}>
          <div style={{ width: `${pct}%`, height: '100%', background: 'var(--lim)', borderRight: pct ? '1.5px solid var(--ink)' : 0, boxSizing: 'border-box', transition: 'width .3s ease' }} />
        </div>
        <div className="between" style={{ marginTop: 8, fontSize: 13 }}><b style={{ fontWeight: 800 }}>{done} de {total}</b><span style={{ fontWeight: 300, color: 'var(--gris)' }}>{pct}%</span></div>
        <div style={{ marginTop: 18, background: 'var(--lim)', boxShadow: 'inset 0 0 0 1.5px var(--ink)', borderRadius: 16, padding: '12px 14px', fontSize: 15, lineHeight: 1.35 }}><b style={{ fontWeight: 800 }}>Dejá esta pantalla abierta</b> hasta que termine. Si la cerrás, no se carga nada.</div>
        <p style={{ margin: '12px 0 0', fontWeight: 300, fontSize: 12.5, lineHeight: 1.4, color: 'var(--gris)' }}>Puede tardar unos minutos si tu lista es larga.</p>
      </div>
    </div>
  )
}

function Result({ r, onClose }) {
  return (
    <Sheet onClose={onClose}>
      <h2 className="h" style={{ fontSize: 30, lineHeight: 1.05, margin: 0 }}>¡Listo!</h2>
      <p className="body" style={{ margin: '12px 0 0', lineHeight: 1.45 }}>
        {r.n === 0 && !r.fixed ? 'No había títulos nuevos para cargar.' : r.n === 0 ? null : <>Cargamos <b>{r.n}</b> {r.n === 1 ? 'título' : 'títulos'}.</>}
        {r.dup > 0 && <> Ignoramos <b>{r.dup}</b> que ya tenías.</>}
        {r.fixed > 0 && <> Completamos <b>{r.fixed}</b> que ya estaban (fecha, reseña o estrellas).</>}
      </p>
      {r.deAgregado > 0 && <p className="body" style={{ margin: '8px 0 0', lineHeight: 1.45 }}><b>{r.deAgregado}</b> {r.deAgregado === 1 ? 'libro no tenía' : 'libros no tenían'} fecha de lectura: {r.deAgregado === 1 ? 'le pusimos la fecha en que lo agregaste' : 'les pusimos la fecha en que los agregaste'} a Goodreads.</p>}
      {r.sinFecha > 0 && r.kind === 'book' && <p className="body" style={{ margin: '8px 0 0', lineHeight: 1.45 }}><b>{r.sinFecha}</b> {r.sinFecha === 1 ? 'quedó sin fecha' : 'quedaron sin fecha'} (Goodreads no tiene ni la de lectura ni la de agregado) y no {r.sinFecha === 1 ? 'suma' : 'suman'} al ranking.</p>}
      <p className="body" style={{ margin: '8px 0 0', lineHeight: 1.45 }}>{r.coins ? <b>+{r.coins} tecoins.</b> : r.ya ? 'Los tecoins de la importación ya los recibiste.' : r.n < MIN_TITULOS_BONO ? `Suma tecoins una importación con al menos ${MIN_TITULOS_BONO} títulos nuevos.` : 'Este archivo ya sumó tecoins en otra cuenta.'}</p>
      <p style={{ margin: '8px 0 0', fontWeight: 300, fontSize: 13, color: 'var(--gris)' }}>Revisá cada título: algunas reseñas o datos pueden no haber pasado.</p>
      <button className="btn" style={{ marginTop: 22 }} onClick={onClose}>Ver mi estante</button>
    </Sheet>
  )
}

const card = (strong) => ({ marginTop: 14, background: '#fff', border: strong ? '1.5px solid var(--ink)' : '1px solid #cfcbc2', borderRadius: 18, padding: 16 })
const drop = { display: 'block', width: '100%', border: '1.5px dashed var(--ink)', borderRadius: 14, padding: '16px 12px', textAlign: 'center', fontSize: 14, fontWeight: 300, background: 'none', color: 'var(--ink)' }

export function Importar({ ctx, first, desde }) {
  const seen = (ctx.profile.tour_seen || []).includes(IMPORTAR_SEEN)
  const [tuto, setTuto] = useState(!!first && !seen)
  const [busy, setBusy] = useState(false)
  const [res, setRes] = useState(null)
  const [prog, setProg] = useState(null)
  const lb = useRef(), gr = useRef()
  useEffect(() => {
    if (!busy) return
    const f = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', f)
    return () => window.removeEventListener('beforeunload', f)
  }, [busy])

  function closeTuto() {
    setTuto(false)
    if (!seen) {
      const nuevo = [...(ctx.profile.tour_seen || []), IMPORTAR_SEEN]
      ctx.setProfile((p) => ({ ...p, tour_seen: nuevo }))
      sb.from('profiles').update({ tour_seen: nuevo }).eq('id', ctx.uid).then(() => {})
    }
  }

  async function run(read, fuente, file) {
    if (busy) return
    setBusy(true)
    try {
      const list = await read()
      const huella = await huellaArchivo(file)
      const { rows, dup, fixes, sinFecha, deAgregado } = prepare(list, ctx.items, ctx.uid)
      if (rows.length) { setProg([0, rows.length]); await enrich(rows, (d, t) => setProg([d, t])); setProg(null) }
      let saved = []
      for (let i = 0; i < rows.length; i += 100) {
        // Los importados solo se pueden guardar con importar_titulos (supabase/58_importar_seguro.sql)
        const { data, error } = await sb.rpc('importar_titulos', { p_fuente: fuente, p_huella: huella, p_filas: rows.slice(i, i + 100) })
        if (error) throw new Error('No se pudo guardar: ' + error.message)
        saved = saved.concat(data || [])
      }
      if (saved.length) ctx.setItems((xs) => [...xs, ...saved])
      let fixed = 0
      for (let i = 0; i < fixes.length; i += 10) {
        await Promise.all(fixes.slice(i, i + 10).map(async (f) => {
          const { error } = await sb.from('items').update(f.patch).eq('id', f.id)
          if (!error) { fixed++; ctx.setItems((xs) => xs.map((x) => (x.id === f.id ? { ...x, ...f.patch } : x))) }
        }))
      }
      let coins = 0
      if (saved.length >= MIN_TITULOS_BONO) {
        const { data } = await sb.rpc('reclamar_importar', { p_fuente: fuente, p_huella: huella })
        coins = data || 0
        if (coins) ctx.setProfile((p) => ({ ...p, bonus_coins: (p.bonus_coins || 0) + coins, importar_hecha: true, [fuente === 'goodreads' ? 'importar_goodreads' : 'importar_letterboxd']: true }))
      }
      const ya = !!ctx.profile[fuente === 'goodreads' ? 'importar_goodreads' : 'importar_letterboxd']
      setRes({ ya, n: saved.length, dup, fixed, sinFecha, deAgregado, coins, kind: list[0]?.kind })
      logImport({ user_id: ctx.uid, fuente, desde: desde || null, cargados: saved.length, duplicados: dup || 0, completados: fixed, sin_fecha: sinFecha || 0, tecoins: coins })
    } catch (e) {
      ctx.say(e.message || 'No se pudo importar')
      logImport({ user_id: ctx.uid, fuente, desde: desde || null, error: String(e.message || 'error').slice(0, 300) })
    }
    setProg(null)
    setBusy(false)
  }
  // Tapas que faltan en lo ya importado: vuelve a buscar con la misma lógica de la importación.
  const faltan = ctx.items.filter((i) => i.imported && !i.cover_url)
  async function buscarTapas() {
    if (busy || !faltan.length) return
    setBusy(true)
    const rows = faltan.map((i) => ({ id: i.id, kind: i.kind, title: i.title, creator: i.creator, year: i.year, pages: i.pages, cover_url: null, genre: null }))
    let ok = 0
    try {
      setProg([0, rows.length])
      await enrich(rows, (d, t) => setProg([d, t]))
      setProg(null)
      for (const r of rows.filter((x) => x.cover_url)) {
        const patch = { cover_url: r.cover_url }
        if (r.genre) patch.genre = r.genre
        if (r.creator && !faltan.find((i) => i.id === r.id)?.creator) patch.creator = r.creator
        if (r.year) patch.year = r.year
        if (r.pages) patch.pages = r.pages
        const { error } = await sb.from('items').update(patch).eq('id', r.id)
        if (!error) { ok++; ctx.setItems((xs) => xs.map((x) => (x.id === r.id ? { ...x, ...patch } : x))) }
      }
      ctx.say(`Encontramos ${ok} tapas de ${rows.length}`)
    } catch (e) {
      ctx.say(e.message || 'No se pudieron buscar las tapas')
    }
    setProg(null)
    setBusy(false)
  }
  const pick = (read, fuente) => (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run(() => read(f), fuente, f) }

  return (
    <div>
      <Back title="Importar títulos" onBack={ctx.back} />
      <div className="pad">
        <p className="body" style={{ margin: '4px 0 0', lineHeight: 1.35 }}>Subí lo que ya viste y sumá {IMPORT_COINS} tecoins.</p>

        <div style={card(true)}>
          <div className="between"><div className="light" style={{ letterSpacing: '.18em' }}>Letterboxd</div></div>
          <div style={{ marginTop: 4, fontSize: 18, fontWeight: 800 }}>Subir archivo</div>
          <input ref={lb} type="file" accept=".zip,.csv,application/zip,text/csv" hidden onChange={pick(readLetterboxd, 'letterboxd')} />
          <button style={{ ...drop, marginTop: 12 }} disabled={busy} onClick={() => lb.current.click()}>{busy ? (prog ? `Buscando tapas… ${prog[0]} de ${prog[1]}` : 'Importando…') : 'Elegí el .zip o el .csv que bajaste de Letterboxd'}</button>
          <p style={{ margin: '10px 0 0', fontWeight: 300, fontSize: 13, lineHeight: 1.35 }}>Trae todas tus películas, de todos los años.</p>
        </div>

        <div style={card(false)}>
          <div className="light" style={{ letterSpacing: '.18em' }}>Goodreads</div>
          <div style={{ marginTop: 4, fontSize: 18, fontWeight: 800 }}>Subir el archivo</div>
          <p style={{ margin: '8px 0 0', fontWeight: 300, fontSize: 13, lineHeight: 1.35 }}>Bajalo desde Goodreads (Importar y exportar) y subilo acá. Traemos los títulos en español cuando existen.</p>
          <input ref={gr} type="file" accept=".csv,text/csv" hidden onChange={pick(readGoodreads, 'goodreads')} />
          <button style={{ ...drop, marginTop: 8, padding: '14px 12px' }} disabled={busy} onClick={() => gr.current.click()}>Elegí el .csv que bajaste de Goodreads</button>
        </div>

        {faltan.length > 0 && (
          <div style={card(false)}>
            <div className="light" style={{ letterSpacing: '.18em' }}>Tapas</div>
            <div style={{ marginTop: 4, fontSize: 18, fontWeight: 800 }}>{faltan.length} {faltan.length === 1 ? 'título sin tapa' : 'títulos sin tapa'}</div>
            <p style={{ margin: '8px 0 0', fontWeight: 300, fontSize: 13, lineHeight: 1.35 }}>Las buscamos de nuevo en TMDB, Google Books y Open Library, con el título original y el año.</p>
            <button className="btn" style={{ marginTop: 10, padding: 11, fontSize: 16 }} disabled={busy} onClick={buscarTapas}>{busy ? 'Buscando…' : 'Buscar tapas'}</button>
          </div>
        )}

        <p style={{ margin: '16px 0 28px', textAlign: 'center', fontWeight: 300, fontSize: 12, color: 'var(--gris)', lineHeight: 1.6 }}>{IMPORT_COINS} tecoins por Goodreads y {IMPORT_COINS} por Letterboxd, una vez cada uno ·<br /><button className="linkbtn" style={{ fontSize: 12, color: 'var(--ink)' }} onClick={() => setTuto(true)}>Ver tutorial</button></p>
      </div>
      {prog && <Buscando done={prog[0]} total={prog[1]} />}
      {tuto && <ImportTutorial onClose={closeTuto} />}
      {res && <Result r={res} onClose={() => { const k = res.kind; setRes(null); if (k) ctx.setTeca(k); ctx.tab('lib') }} />}
    </div>
  )
}
