import { BIO_ON } from '../flags.js'
import { useEffect, useRef, useState } from 'react'
import { sb } from '../supabase.js'
import { originForSignup } from '../origin.js'
import { Avatar, Back, Icon } from '../ui.jsx'
import { Steps, VisibilityStep } from './About.jsx'

export function Intro() {
  return (
    <div className="splash">
      <img src="/splash.jpg?v=2" alt="" />
      <div style={{ position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(10,14,20,.3), rgba(10,14,20,.05) 45%, rgba(10,14,20,.35))' }} />
      <div className="word">teca</div>
    </div>
  )
}

function Phrase({ cycle }) {
  const words = ['biblio', 'filmo', 'video']
  const [i, setI] = useState(0)
  useEffect(() => { if (!cycle) return; const t = setInterval(() => setI((x) => x + 1), 1500); return () => clearInterval(t) }, [cycle])
  return (
    <div style={{ position: 'relative', textAlign: 'center', fontWeight: 800, fontSize: 46, lineHeight: .92, letterSpacing: '-0.045em' }}>
      Tu <span style={{ display: 'inline-block', minWidth: 110, textAlign: 'right' }}>{words[i % 3]}</span><span className="teca">teca</span><br />de bolsillo.
      <div className="tape" style={{ position: 'absolute', left: 'calc(50% - 150px)', top: 44 }}>LIBROS<br />PELIS &amp; SERIES</div>
    </div>
  )
}

function InviteBanner() {
  const [info, setInfo] = useState(null)
  useEffect(() => {
    const code = localStorage.getItem('teca.gift')
    const ref = localStorage.getItem('teca.ref')
    if (code) sb.rpc('invite_info', { p_code: code }).then(({ data }) => { if (data?.[0]?.valid) setInfo(data[0]) })
    else if (ref) sb.rpc('ref_info', { p_username: ref }).then(({ data }) => { if (data?.[0]) setInfo({ inviter: data[0].name, coins: 20, ref: true }) })
  }, [])
  if (!info) return null
  return (
    <div className="row" style={{ margin: '0 20px 18px', padding: '12px 14px', background: 'var(--lim)', borderRadius: 18, boxShadow: 'inset 0 0 0 1.5px var(--ink)', gap: 12 }}>
      <span style={{ fontSize: 26 }}>🎁</span>
      <div style={{ fontSize: 14, lineHeight: 1.35 }}>{info.ref ? <><b>{info.inviter} te invita a teca.</b><br /><span style={{ fontWeight: 300 }}>Creá tu cuenta y arrancás con 20 tecoins.</span></> : <><b>{info.inviter === 'Alguien' ? 'Te regalan' : `${info.inviter} te regala`} {info.coins} tecoins.</b><br /><span style={{ fontWeight: 300 }}>Creá tu cuenta para recibirlos.</span></>}</div>
    </div>
  )
}

// Errores de tipeo frecuentes en el dominio del mail (se sugiere la corrección antes de crear la cuenta)
const TYPOS = { 'gmial.com': 'gmail.com', 'gmai.com': 'gmail.com', 'gmail.co': 'gmail.com', 'gmail.con': 'gmail.com', 'gamil.com': 'gmail.com', 'gnail.com': 'gmail.com', 'gmal.com': 'gmail.com', 'hotmial.com': 'hotmail.com', 'hotmai.com': 'hotmail.com', 'hotmail.co': 'hotmail.com', 'outlok.com': 'outlook.com', 'yahoo.co': 'yahoo.com' }
function sugerirDominio(mail) {
  const [user, dom] = mail.split('@')
  return dom && TYPOS[dom] ? `${user}@${TYPOS[dom]}` : null
}

// En Gmail, "ana.perez@", "anaperez@" y "anaperez+algo@" llegan a la misma casilla:
// se guardan siempre como la misma dirección, así no se pueden crear dos cuentas.
export function normalizarMail(valor) {
  const m = valor.trim().toLowerCase()
  const [user, dom] = m.split('@')
  if (!dom) return m
  if (dom === 'gmail.com' || dom === 'googlemail.com') return `${user.split('+')[0].replace(/\./g, '')}@gmail.com`
  return m
}

export function Login({ say, initialMode = null }) {
  const [mode, setMode] = useState(initialMode) // null | 'in' | 'up' | 'code'
  const [email, setEmail] = useState('')
  const [pass, setPass] = useState('')
  const [code, setCode] = useState('')
  const [verPass, setVerPass] = useState(false)
  const [err, setErr] = useState('')
  const [info, setInfo] = useState('')
  const [busy, setBusy] = useState(false)
  const [typoOk, setTypoOk] = useState(false) // la persona confirmó que el mail está bien aunque parezca typo
  const [sinConfirmar, setSinConfirmar] = useState(false)

  const mail = normalizarMail(email)
  const sugerido = mode === 'up' && !typoOk ? sugerirDominio(mail) : null

  async function google() {
    setErr('')
    const { error } = await sb.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: window.location.origin } })
    if (error) setErr('No pudimos conectar con Google. Probá con el mail.')
  }

  async function reenviar() {
    setErr(''); setInfo('')
    const { error } = await sb.auth.resend({ type: 'signup', email: mail })
    setInfo(error ? 'No pudimos reenviar el código. Esperá un minuto y probá de nuevo.' : 'Te mandamos un código nuevo.')
  }

  async function submit(e) {
    e.preventDefault(); setErr(''); setInfo(''); setBusy(true)
    if (mode === 'code') {
      const { error } = await sb.auth.verifyOtp({ email: mail, token: code.trim(), type: 'signup' })
      if (error) setErr('El código no es correcto o ya venció. Probá de nuevo o pedí uno nuevo.')
      setBusy(false); return
    }
    if (mode === 'in') {
      const { error } = await sb.auth.signInWithPassword({ email: mail, password: pass })
      if (error) {
        if (error.message.includes('Invalid')) setErr('El mail o la contraseña no coinciden.')
        else if (error.message.includes('confirm')) { setErr('Esa cuenta todavía no está confirmada.'); setSinConfirmar(true) }
        else setErr(error.message)
      }
    } else {
      if (pass.length < 6) { setErr('La contraseña tiene que tener al menos 6 caracteres.'); setBusy(false); return }
      const { data, error } = await sb.auth.signUp({ email: mail, password: pass, options: { data: originForSignup() } })
      if (error) setErr(/registered|ya tiene|Database error/.test(error.message) ? 'Ese mail ya tiene cuenta. Probá entrar.' : error.message)
      else if (!data.session) { setCode(''); setMode('code') }
    }
    setBusy(false)
  }
  async function forgot() {
    if (!mail) return setErr('Escribí tu mail arriba y volvé a tocar.')
    await sb.auth.resetPasswordForEmail(mail, { redirectTo: window.location.origin })
    say('Te mandamos un mail para cambiar la contraseña')
  }

  if (mode === 'code') return (
    <form className="pad" style={{ paddingTop: 110 }} onSubmit={submit}>
      <h1 className="h" style={{ fontSize: 34 }}>Ingresá el código</h1>
      <p className="body" style={{ marginTop: 12 }}>Te mandamos un código de 6 números a <b>{mail}</b>. Escribilo acá para confirmar que el mail es tuyo.</p>
      <label className="field" style={{ marginTop: 24 }}><span className="light">Código</span><input className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} required value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} style={{ letterSpacing: '0.3em', fontSize: 22 }} /></label>
      {err && <div className="err">{err}</div>}
      {info && <p className="light" style={{ marginTop: 12 }}>{info}</p>}
      <div style={{ marginTop: 20 }}><button className="btn" disabled={busy || code.length !== 6}>{busy ? 'Un segundo…' : 'Confirmar'}</button></div>
      <div className="between" style={{ marginTop: 16 }}>
        <button type="button" className="linkbtn" onClick={reenviar}>Reenviar código</button>
        <button type="button" className="linkbtn" style={{ fontWeight: 300 }} onClick={() => { setErr(''); setInfo(''); setMode('up') }}>Me equivoqué de mail</button>
      </div>
    </form>
  )

  return (
    <div style={{ minHeight: '100dvh', display: 'flex', flexDirection: 'column' }}>
      <div style={{ paddingTop: mode ? 70 : 130, transition: 'padding .5s' }}><Phrase cycle={!mode} /></div>
      <div style={{ height: 40 }} />
      <InviteBanner />
      {!mode ? (
        <div className="pad" style={{ marginTop: 16 }}>
          <p className="body" style={{ textAlign: 'center', fontSize: 16 }}>Guardá todo lo que leés y mirás,<br />y compartilo con tus amigos.</p>
          <div className="stack" style={{ marginTop: 32 }}>
            <button className="btn white" onClick={google}>Seguir con Google</button>
            <button className="btn" onClick={() => setMode('in')}>Entrar con mail</button>
            <button className="btn white" onClick={() => setMode('up')}>Creá tu cuenta</button>
          </div>
          {err && <div className="err">{err}</div>}
        </div>
      ) : (
        <form className="pad" style={{ marginTop: 40 }} onSubmit={submit}>
          <h2 className="h" style={{ fontSize: 26 }}>{mode === 'in' ? 'Entrá a tu teca' : 'Creá tu cuenta'}</h2>
          <button type="button" className="btn white" style={{ marginTop: 16 }} onClick={google}>Seguir con Google</button>
          <div className="light" style={{ textAlign: 'center', margin: '14px 0 2px' }}>o con tu mail</div>
          <label className="field"><span className="light">Mail</span><input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => { setEmail(e.target.value); setTypoOk(false); setSinConfirmar(false) }} /></label>
          {sugerido && <div className="row" style={{ gap: 10, marginTop: -4, fontSize: 14 }}>
            <span>¿Querés decir <b>{sugerido}</b>?</span>
            <button type="button" className="linkbtn" onClick={() => setEmail(sugerido)}>Sí, corregir</button>
            <button type="button" className="linkbtn" style={{ fontWeight: 300 }} onClick={() => setTypoOk(true)}>Está bien así</button>
          </div>}
          <label className="field"><span className="light">Contraseña</span>
            <span style={{ position: 'relative', display: 'block' }}>
              <input className="input" type={verPass ? 'text' : 'password'} autoComplete={mode === 'in' ? 'current-password' : 'new-password'} required value={pass} onChange={(e) => setPass(e.target.value)} style={{ paddingRight: 48 }} />
              <button type="button" onClick={() => setVerPass((v) => !v)} aria-label={verPass ? 'Ocultar contraseña' : 'Mostrar contraseña'} aria-pressed={verPass} style={{ position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)', width: 38, height: 38, border: 0, background: 'none', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--ink)', padding: 0 }}><Icon n={verPass ? 'eyeOff' : 'eye'} s={20} /></button>
            </span>
          </label>
          {err && <div className="err">{err}</div>}
          {sinConfirmar && <div className="between" style={{ marginTop: 10 }}>
            <button type="button" className="linkbtn" onClick={async () => { setErr(''); const { error } = await sb.auth.resend({ type: 'signup', email: mail }); if (error) return setErr('No pudimos mandar el código. Esperá un minuto y probá de nuevo.'); setCode(''); setMode('code') }}>Pedir código nuevo</button>
            <button type="button" className="linkbtn" style={{ fontWeight: 300 }} onClick={() => { setErr(''); setSinConfirmar(false); setMode('up') }}>Me equivoqué de mail</button>
          </div>}
          <div style={{ marginTop: 20 }}><button className="btn" disabled={busy || !!sugerido}>{busy ? 'Un segundo…' : mode === 'in' ? 'Entrar' : 'Seguir'}</button></div>
          <div className="between" style={{ marginTop: 16 }}>
            <button type="button" className="linkbtn" onClick={() => { setErr(''); setSinConfirmar(false); setMode(mode === 'in' ? 'up' : 'in') }}>{mode === 'in' ? 'Creá tu cuenta' : 'Ya tengo cuenta'}</button>
            {mode === 'in' && <button type="button" className="linkbtn" style={{ fontWeight: 300 }} onClick={forgot}>Me olvidé la contraseña</button>}
          </div>
        </form>
      )}
      <p style={{ marginTop: 'auto', padding: '30px 24px', textAlign: 'center', fontWeight: 300, fontSize: 11.5, color: 'var(--gris)' }}>Al seguir aceptás los <a href="/terminos" style={{ fontWeight: 800 }}>términos</a> y la <a href="/privacidad" style={{ fontWeight: 800 }}>política de privacidad</a> y recibir avisos de teca.</p>
    </div>
  )
}

const EMOJIS = ['📚', '🎬', '🍿', '☕️', '🌙', '🌻', '🦊', '🐱', '🐶', '🐸', '🦋', '🍓', '🌊', '🔥', '✨', '🎧']
const COLORS = ['#F3D9CF', '#A9C6F2', '#E6F04A', '#F2E3B8', '#D9D3F2', '#CDE8D5', '#F4CFC4']

export async function shrinkImage(file, size = 400) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = URL.createObjectURL(file) })
  const c = document.createElement('canvas'); c.width = c.height = size
  const s = Math.min(img.width, img.height)
  c.getContext('2d').drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, 0, 0, size, size)
  return new Promise((res) => c.toBlob(res, 'image/jpeg', 0.85))
}

export function ProfileForm({ ctx, initial, onDone, submitLabel, deferSet }) {
  const [name, setName] = useState(initial?.name || '')
  const [username, setUsername] = useState(initial?.username || '')
  const [emoji, setEmoji] = useState(initial?.emoji || null)
  const [color, setColor] = useState(initial?.color || COLORS[0])
  const [avatar, setAvatar] = useState(initial?.avatar_url || null)
  const [bio, setBio] = useState(initial?.bio || '')
  const [terms, setTerms] = useState(false)
  const [news, setNews] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef()

  async function upload(e) {
    const f = e.target.files?.[0]; if (!f) return
    setBusy(true)
    try {
      const blob = await shrinkImage(f)
      const path = `${ctx.uid}/avatar-${Date.now()}.jpg`
      const { error } = await sb.storage.from('avatars').upload(path, blob, { contentType: 'image/jpeg', upsert: true })
      if (error) throw error
      setAvatar(sb.storage.from('avatars').getPublicUrl(path).data.publicUrl)
    } catch { setErr('No se pudo subir la foto. Probá con otra.') }
    setBusy(false)
  }
  async function save(e) {
    e.preventDefault(); setErr('')
    const u = username.trim().toLowerCase().replace(/^@/, '')
    if (!/^[a-z0-9_.]{3,20}$/.test(u)) return setErr('El usuario va de 3 a 20 caracteres: letras, números, punto o guion bajo.')
    if (!name.trim()) return setErr('Poné tu nombre.')
    if (!initial && !terms) return setErr('Para seguir tenés que aceptar los términos y la política de privacidad.')
    setBusy(true)
    const now = new Date().toISOString()
    const consent = initial ? {} : { terms_at: now, news_consent: news, news_at: news ? now : null }
    const row = { username: u, name: name.trim(), emoji: avatar ? null : emoji, color, avatar_url: avatar, ...(BIO_ON ? { bio: bio.trim() || null } : {}), ...consent }
    const { data, error } = initial
      ? await sb.from('profiles').update(row).eq('id', ctx.uid).select().single()
      : await sb.from('profiles').insert({ id: ctx.uid, ...row }).select().single()
    setBusy(false)
    if (error) return setErr(error.code === '23505' ? 'Ese usuario ya existe. Probá otro.' : 'No se pudo guardar. ' + error.message)
    if (!deferSet) ctx.setProfile(data)
    if (!initial) {
      // Mail de bienvenida y alta en la lista de novedades (sin frenar si falla)
      sb.auth.getSession().then(({ data: s }) => s.session && fetch('/api/alta', { method: 'POST', headers: { Authorization: `Bearer ${s.session.access_token}` } })).catch(() => {})
    }
    onDone?.(data)
  }
  const preview = { name, username, emoji: avatar ? null : emoji, color, avatar_url: avatar }
  return (
    <form className="pad" onSubmit={save}>
      <div className="row" style={{ gap: 16, marginTop: 18 }}>
        <div style={{ position: 'relative' }}>
          <Avatar p={preview} s={92} />
          <button type="button" onClick={() => fileRef.current.click()} aria-label="Subir foto" style={{ position: 'absolute', right: -2, bottom: 2, width: 34, height: 34, borderRadius: '50%', border: 0, background: 'var(--lim)', boxShadow: '0 0 0 3px #fff, inset 0 0 0 1.5px var(--ink)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon n="camera" s={16} /></button>
        </div>
        <div style={{ flex: 1 }}><button type="button" className="btn white" onClick={() => fileRef.current.click()} disabled={busy}>{avatar ? 'Cambiar foto' : 'Subir foto'}</button>
          {avatar && <button type="button" className="linkbtn" style={{ marginTop: 8, fontWeight: 300 }} onClick={() => setAvatar(null)}>Sacar foto</button>}</div>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={upload} />
      </div>
      <label className="field"><span className="light">Nombre</span><input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre" /></label>
      <label className="field"><span className="light">Usuario · así te encuentran tus amigos</span><input className="input ph-soft" value={username} onChange={(e) => setUsername(e.target.value)} placeholder="usuario" autoCapitalize="none" /></label>
      {BIO_ON && <label className="field"><span className="light">Descripción · opcional</span><textarea className="input ph-soft" rows={3} maxLength={150} value={bio} onChange={(e) => setBio(e.target.value)} style={{ resize: 'none' }} /><span className="light" style={{ textAlign: 'right', marginTop: 4 }}>{bio.length}/150</span></label>}
      {!avatar && <div className="field"><span className="light">O elegí un emoji</span>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 1fr)', gap: 6 }}>{EMOJIS.map((e) => <button type="button" key={e} onClick={() => setEmoji(emoji === e ? null : e)} style={{ aspectRatio: 1, borderRadius: 11, border: 0, background: emoji === e ? 'var(--lim)' : 'var(--cell)', boxShadow: emoji === e ? 'inset 0 0 0 1.5px var(--ink)' : 'none', fontSize: 19 }}>{e}</button>)}</div></div>}
      {!avatar && <div className="field"><span className="light">Color</span>
        <div className="row">{COLORS.map((c) => <button type="button" key={c} aria-label={`Color ${c}`} onClick={() => setColor(c)} style={{ width: 30, height: 30, borderRadius: '50%', border: 0, background: c, boxShadow: color === c ? '0 0 0 2px #fff, 0 0 0 4px #141210' : 'inset 0 0 0 1px rgba(0,0,0,.08)' }} />)}</div></div>}
      {!initial && <div style={{ display: 'grid', gap: 14, marginTop: 8 }}>
        <label className="row" style={{ gap: 10, alignItems: 'flex-start', fontWeight: 300, fontSize: 13.5, lineHeight: 1.4 }}>
          <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} style={{ marginTop: 3 }} />
          <span>Acepto los <a href="/terminos" target="_blank" rel="noopener" style={{ fontWeight: 800 }}>términos y condiciones</a> y la <a href="/privacidad" target="_blank" rel="noopener" style={{ fontWeight: 800 }}>política de privacidad</a>.</span>
        </label>
        <label className="row" style={{ gap: 10, alignItems: 'flex-start', fontWeight: 300, fontSize: 13.5, lineHeight: 1.4 }}>
          <input type="checkbox" checked={news} onChange={(e) => setNews(e.target.checked)} style={{ marginTop: 3 }} />
          <span>Quiero recibir novedades de teca por mail. Me doy de baja cuando quiera.</span>
        </label>
      </div>}
      {err && <div className="err">{err}</div>}
      <div style={{ margin: '22px 0 30px' }}><button className="btn" disabled={busy}>{busy ? 'Un segundo…' : submitLabel}</button></div>
    </form>
  )
}

export function ProfileSetup({ ctx }) {
  const [created, setCreated] = useState(null)
  if (created) return <VisibilityStep ctx={ctx} data={created} />
  return (<>
    <Steps n={2} />
    <div className="pad" style={{ paddingTop: 22 }}>
      <div className="light">Paso 2 de 4</div>
      <h1 className="h" style={{ fontSize: 34, marginTop: 8 }}>Armá tu perfil</h1>
      <p className="body" style={{ marginTop: 6 }}>Así te van a ver tus amigos.</p>
    </div>
    <ProfileForm ctx={ctx} submitLabel="Seguir" deferSet onDone={setCreated} />
    <div className="pad" style={{ paddingBottom: 30 }}><button className="linkbtn" style={{ fontWeight: 300 }} onClick={() => sb.auth.signOut()}>Salir</button></div>
  </>)
}
