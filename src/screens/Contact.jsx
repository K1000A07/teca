import { useRef, useState } from 'react'
import { sb } from '../supabase.js'
import { Back, Icon } from '../ui.jsx'

// Formulario "Escribinos": queda en contact_messages (panel › Mensajes) y llega por mail a contactoappteca@gmail.com
export const MOTIVOS = [['idea', 'Una idea'], ['error', 'Algo no anda'], ['otra', 'Otra cosa']]
const MAX_FOTOS = 3

// Achica la foto sin recortarla (capturas de pantalla, fotos verticales)
async function achicar(file, max = 1400) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file) })
  const k = Math.min(1, max / Math.max(img.width, img.height))
  const c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
  return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85))
}

export function Contact({ ctx }) {
  const [motivo, setMotivo] = useState('idea')
  const [texto, setTexto] = useState('')
  const [fotos, setFotos] = useState([]) // { file, url }
  const [enviando, setEnviando] = useState(false)
  const [listo, setListo] = useState(false)
  const fileRef = useRef()

  function sumar(files) {
    const nuevas = [...files].slice(0, MAX_FOTOS - fotos.length).map((file) => ({ file, url: URL.createObjectURL(file) }))
    setFotos((xs) => [...xs, ...nuevas])
  }

  async function enviar() {
    if (!texto.trim() || enviando) return
    setEnviando(true)
    try {
      const urls = []
      for (const [i, f] of fotos.entries()) {
        const blob = await achicar(f.file)
        const path = `${ctx.uid}/contacto-${Date.now()}-${i}.jpg`
        const { error } = await sb.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg' })
        if (error) throw error
        urls.push(sb.storage.from('avatars').getPublicUrl(path).data.publicUrl)
      }
      const { data, error } = await sb.from('contact_messages').insert({ user_id: ctx.uid, motivo, body: texto.trim(), photos: urls, device: navigator.userAgent.slice(0, 300) }).select('id').single()
      if (error) throw error
      // El mail sale aparte: si falla, el mensaje igual queda en el panel
      const token = (await sb.auth.getSession()).data.session?.access_token
      fetch('/api/contacto', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ id: data.id }) }).catch(() => {})
      setListo(true)
    } catch (e) {
      ctx.say(/relation|contact_messages/i.test(e?.message || '') ? 'No se envió: falta actualizar la base de datos' : 'No se pudo enviar. Probá de nuevo.')
    }
    setEnviando(false)
  }

  if (listo) return (
    <div style={{ background: 'var(--cell)', minHeight: '100dvh', marginBottom: -120, paddingBottom: 40 }}>
      <Back onBack={ctx.back} title="" />
      <div className="pad" style={{ paddingTop: 40, textAlign: 'center' }}>
        <div style={{ width: 84, height: 84, borderRadius: 99, background: 'var(--lim)', boxShadow: 'inset 0 0 0 1.5px var(--ink)', display: 'grid', placeItems: 'center', margin: '0 auto' }}><Icon n="check" s={38} w={2.4} /></div>
        <h1 className="h" style={{ fontSize: 36, marginTop: 22 }}>¡Muchas gracias!</h1>
        <p className="body" style={{ marginTop: 10 }}>Vamos a leer tu mensaje con atención y, si es necesario, nos contactaremos por mail para más información.</p>
        <button className="btn" style={{ marginTop: 28 }} onClick={ctx.back}>Volver</button>
      </div>
    </div>
  )

  return (
    <div style={{ background: 'var(--cell)', minHeight: '100dvh', marginBottom: -120, paddingBottom: 40 }}>
      <Back onBack={ctx.back} title="Escribinos" />
      <div className="pad">
        <h1 className="h" style={{ fontSize: 32 }}>¿Qué nos querés contar?</h1>
        <p className="body" style={{ marginTop: 8, fontSize: 14 }}>Ideas, cosas que no andan o lo que se te ocurra. Lo lee el equipo de teca.</p>
        <div className="row" style={{ gap: 6, marginTop: 18, flexWrap: 'wrap' }}>
          {MOTIVOS.map(([k, l]) => <button key={k} className={`chip ${motivo === k ? 'on' : ''}`} onClick={() => setMotivo(k)}>{l}</button>)}
        </div>
        <textarea className="input" value={texto} onChange={(e) => setTexto(e.target.value)} maxLength={3000}
          placeholder={motivo === 'error' ? 'Contanos qué pasó y en qué pantalla' : motivo === 'idea' ? 'Contanos tu idea' : 'Escribí acá'}
          style={{ marginTop: 14, minHeight: 160, background: '#fff' }} />
        <div className="row" style={{ gap: 10, marginTop: 12, flexWrap: 'wrap' }}>
          {fotos.map((f, i) => (
            <div key={f.url} style={{ position: 'relative', width: 78, height: 78 }}>
              <img src={f.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 14, boxShadow: 'inset 0 0 0 1px #E6E2DA' }} />
              <button aria-label="Sacar foto" onClick={() => setFotos((xs) => xs.filter((_, j) => j !== i))} style={{ position: 'absolute', top: -6, right: -6, width: 24, height: 24, borderRadius: 99, border: 0, background: 'var(--ink)', color: '#fff', display: 'grid', placeItems: 'center', padding: 0 }}><Icon n="x" s={12} w={2.6} /></button>
            </div>
          ))}
          {fotos.length < MAX_FOTOS && (
            <button onClick={() => fileRef.current.click()} style={{ width: 78, height: 78, borderRadius: 14, border: '1.5px dashed var(--ink)', background: 'transparent', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, fontWeight: 800, fontSize: 11 }}>
              <Icon n="photo" s={20} />{fotos.length ? 'otra' : 'foto'}
            </button>
          )}
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={(e) => { sumar(e.target.files || []); e.target.value = '' }} />
        </div>
        <button className="btn" style={{ marginTop: 26 }} disabled={!texto.trim() || enviando} onClick={enviar}>{enviando ? 'Enviando…' : 'Enviar'}</button>
      </div>
    </div>
  )
}
