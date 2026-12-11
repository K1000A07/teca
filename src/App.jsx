import { firstTeca } from './browse.jsx'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { sb } from './supabase.js'
import { Nav, Toast } from './ui.jsx'
import { Intro, Login, ProfileSetup } from './screens/Auth.jsx'
import Landing from './screens/Landing.jsx'
import { Home } from './screens/Home.jsx'
import { AddSheet } from './screens/Add.jsx'
import { Detail } from './screens/Detail.jsx'
import { Friends, FriendTeca, Notifications, AmigosLista } from './screens/Friends.jsx'
import { Ranking } from './screens/Ranking.jsx'
import { Search } from './screens/Search.jsx'
import { RankingCoach, RANKING_COACH_SEEN, BuscadorVentana, BUSCADOR_VENTANA_SEEN } from './screens/BuscadorTour.jsx'
import { buscadorActivo } from './flags.js'
import { NEWS_KEY, Tutorial, InstallSheet, isStandalone } from './screens/Tutorial.jsx'
import { AdminApp } from './screens/Admin.jsx'
import { PushPrompt, shouldAskPush } from './screens/PushPrompt.jsx'
import { saveOrigin } from './origin.js'
import { reportDevice } from './device.js'
import { AperturaAd, adsFor, pick as pickAd } from './ads.jsx'
import { track } from './track.js'
import { Shop } from './screens/Arrange.jsx'
import { GiftWelcome, GiftCoach, GIFT_SEEN } from './screens/GiftTour.jsx'
import { EstanteCoach, ESTANTE_SEEN, MarcosCoach, MARCOS_SEEN } from './screens/EstanteTour.jsx'
import { NavidadVentana, NAVIDAD_SEEN } from './screens/NavidadVentana.jsx'
import { navidadActiva } from './navidad.js'
import { isGift } from './decos.jsx'
import { About } from './screens/About.jsx'
import { Bloqueados, Suspendida } from './report.jsx'
import { Contact } from './screens/Contact.jsx'
import { Importar } from './screens/Importar.jsx'
import { ImportVentana, VENTANA_SEEN } from './screens/ImportVentana.jsx'
import { GuardadosNovedadVentana, GUARD_NOVEDAD_SEEN, GUARD_NOVEDAD_ON } from './screens/GuardadosNovedad.jsx'
import { GoodreadsFechasVentana, FECHAS_SEEN } from './screens/GoodreadsFechasVentana.jsx'
import { sinFechaEfectiva } from './importar.js'
import { DesafioScreen, DesafioVentana, DesafioCompleto, desafioVentanaKey, desafioOkKey, desafioFinKey, finVisible, fase, anotarme } from './screens/Desafio.jsx'
import { Profile, Settings, Privacy, Policy, PolicyBody, Terms, TermsBody, Tecoins, Install, Clubs, EditProfile, Gifts, GiftSheet } from './screens/Profile.jsx'

// Guardamos el código de regalo del link (?regalo=...) hasta que la persona tenga su perfil
let fromLink = false
try {
  const rm = location.pathname.match(/^\/r\/([a-z0-9_.]+)/i)
  if (rm) { fromLink = true; localStorage.setItem('teca.ref', rm[1].toLowerCase()); saveOrigin('invitacion', rm[1].toLowerCase()); history.replaceState({}, '', '/app') }
  const m = location.pathname.match(/^\/regalo\/([a-z0-9-]+)/i)
  const g = m ? m[1] : new URLSearchParams(location.search).get('regalo')
  if (g) { fromLink = true; localStorage.setItem('teca.gift', g.toLowerCase()); saveOrigin('regalo', g.toLowerCase()); history.replaceState({}, '', '/app') }
} catch {}
// La landing es lo que se ve siempre en appteca.com.ar (/) desde el navegador. La app vive en /app y el panel en /admin.
// No se muestra en la app instalada, en los links de regalo/invitación ni al volver de un mail de confirmación.
const fromMail = /access_token|type=(signup|recovery|magiclink|invite)|error_description/.test(location.hash) || new URLSearchParams(location.search).has('code')
const landingOK = !isStandalone() && !fromLink && !fromMail && location.pathname === '/' && !new URLSearchParams(location.search).has('entrar')
const enterMode = new URLSearchParams(location.search).get('m')
if (!fromLink && !fromMail && !location.pathname.startsWith('/admin')) saveOrigin(isStandalone() ? 'app' : (landingOK || /^\/marcas\/?$/.test(location.pathname)) ? 'landing' : 'directo')

// Cuenta creada hace menos de un día (para usar el regalo o la invitación guardados al crearla)
const isNew = (p) => p?.created_at && Date.now() - new Date(p.created_at) < 864e5

export default function App() {
  const [entered, setEntered] = useState(null)
  const [intro, setIntro] = useState(true)
  const [session, setSession] = useState(undefined)
  // Pantalla de apertura de marcas (panel › Publicidad): se busca apenas hay sesión y, mientras tanto, sigue la portada
  // (como mucho 2,5 s). Aparece entre la portada y la biblioteca cada vez que se abre la app, sin importar los tutoriales.
  const [aperturaAd, setAperturaAd] = useState(undefined)
  useEffect(() => {
    if (!session) { if (session === null) setAperturaAd(null); return }
    if (location.pathname.startsWith('/admin')) { setAperturaAd(null); return }
    track('apertura', session.user?.id) // cada vez que se abre la app = una vista posible de la pantalla de apertura
    let done = false
    const finish = (ad) => { if (done) return; done = true; clearTimeout(t); setAperturaAd(ad) }
    const t = setTimeout(() => finish(null), 2500)
    adsFor('apertura').then((l) => {
      if (!l.length) return finish(null)
      const ad = pickAd(l), img = new Image()
      img.onload = () => finish(ad); img.onerror = () => finish(null); img.src = ad.image_url
    })
    return () => { done = true; clearTimeout(t) }
  }, [!!session])
  const [profile, setProfile] = useState(undefined)
  const [items, setItems] = useState([])
  const [friendships, setFriendships] = useState([])
  const [people, setPeople] = useState({})
  const [feed, setFeed] = useState([])
  const [blocks, setBlocks] = useState([])
  const [avisosTeca, setAvisosTeca] = useState([])
  const [suspendidas, setSuspendidas] = useState([])
  const [saved, setSaved] = useState([])
  const [pend, setPend] = useState([])
  const [stack, setStack] = useState(() => { const t = new URLSearchParams(location.search).get('tab'); return t === 'news' ? [{ s: 'friends' }, { s: 'news' }] : [{ s: ['friends', 'rank', 'me', 'clubs', 'search'].includes(t) ? t : 'lib' }] })
  const [sheet, setSheet] = useState(null)
  const [toast, setToast] = useState('')
  const [teca, setTeca] = useState('book')
  const pickedTeca = useRef(false)
  const [tour, setTour] = useState(false)
  const [askPush, setAskPush] = useState(false)
  const [decos, setDecos] = useState([])
  const [spent, setSpent] = useState(0)
  const [marcos, setMarcos] = useState([]) // marcos de perfil canjeados (coin_spends con motivo 'marco:...')
  const [hideNav, setHideNav] = useState(false)
  const [arrangeReq, setArrangeReq] = useState(false)
  const [giftTour, setGiftTour] = useState(null)
  const giftClaimed = useRef(false)
  const [desafio, setDesafioRaw] = useState(null)

  const uid = session?.user?.id
  const view = stack[stack.length - 1]
  const say = useCallback((m) => { setToast(m); setTimeout(() => setToast(''), 2200) }, [])

  // ----- sesión -----
  useEffect(() => {
    sb.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = sb.auth.onAuthStateChange((_e, s) => setSession(s))
    const t = setTimeout(() => setIntro(false), 2400)
    if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {})
    return () => { data.subscription.unsubscribe(); clearTimeout(t) }
  }, [])

  // ----- datos -----
  const loadProfile = useCallback(async () => {
    if (!uid) return setProfile(null)
    const { data } = await sb.from('profiles').select('*').eq('id', uid).maybeSingle()
    setProfile(data || null)
  }, [uid])

  const loadAll = useCallback(async () => {
    if (!uid) return
    // Decos de regalo teca: la base las da solo antes del lanzamiento en las tiendas y una vez por persona
    if (!giftClaimed.current) { giftClaimed.current = true; await sb.rpc('reclamar_regalo_teca').then(() => {}, () => {}) }
    const [mine, fr, sv, dc, sp, pd, bl, av, sus] = await Promise.all([
      sb.from('items').select('*').eq('user_id', uid).order('position', { ascending: true, nullsFirst: false }).order('created_at'),
      sb.from('friendships').select('*').or(`requester.eq.${uid},addressee.eq.${uid}`),
      sb.from('saved').select('item_id, created_at, items(*)').eq('user_id', uid).order('created_at', { ascending: false }),
      sb.from('user_decos').select('*').eq('user_id', uid),
      sb.from('coin_spends').select('amount, reason').eq('user_id', uid),
      sb.from('pendientes').select('*').eq('user_id', uid).order('created_at', { ascending: false }),
      sb.from('blocks').select('blocked').eq('blocker', uid),
      sb.from('avisos_usuario').select('*').eq('user_id', uid).order('created_at', { ascending: false }).limit(50),
      sb.rpc('cuentas_suspendidas'),
    ])
    setPend(Array.isArray(pd.data) ? pd.data : [])
    // Bloqueados por mí: sus títulos y su teca no se muestran en el feed ni en amigos
    // Y las cuentas suspendidas: no aparecen en el feed ni en amigos
    const suspIds = Array.isArray(sus.data) ? sus.data : []
    const bset = new Set([...(bl.data || []).map((b) => b.blocked), ...suspIds])
    setBlocks(bl.data || [])
    setSuspendidas(suspIds)
    setAvisosTeca(av.data || [])
    setDecos(Array.isArray(dc.data) ? dc.data : [])
    setSpent(Array.isArray(sp.data) ? sp.data.reduce((a, x) => a + x.amount, 0) : 0)
    setMarcos(Array.isArray(sp.data) ? sp.data.filter((x) => (x.reason || '').startsWith('marco:')).map((x) => x.reason.slice(6)) : [])
    setItems(mine.data || [])
    const fs = fr.data || []
    setFriendships(fs)
    setSaved((sv.data || []).filter((x) => x.items).map((x) => x.items))
    const ids = [...new Set(fs.flatMap((f) => [f.requester, f.addressee]).filter((x) => x !== uid))]
    if (ids.length) {
      const { data: ps } = await sb.from('profiles').select('*').in('id', ids)
      setPeople(Object.fromEntries((ps || []).map((p) => [p.id, p])))
    }
    const friendIds = fs.filter((f) => f.status === 'accepted').map((f) => (f.requester === uid ? f.addressee : f.requester))
    if (friendIds.length) {
      const { data: fd } = await sb.from('items').select('*').in('user_id', friendIds).order('created_at', { ascending: false }).limit(60)
      setFeed((fd || []).filter((x) => !bset.has(x.user_id)))
    } else setFeed([])
  }, [uid])

  // Desafío actual (la base decide si se ve; si estás anotada marca el día y da los tecoins nuevos)
  const setDesafio = useCallback((d) => {
    setDesafioRaw(d || null)
    if (d && typeof d.bonus_coins === 'number') setProfile((p) => (p && p.bonus_coins !== d.bonus_coins ? { ...p, bonus_coins: d.bonus_coins } : p))
  }, [])
  const loadDesafio = useCallback(async () => {
    if (!uid) return null
    const { data, error } = await sb.rpc('desafio_actual')
    if (error) return null
    setDesafio(data); return data || null
  }, [uid, setDesafio])

  useEffect(() => { loadProfile() }, [loadProfile])
  useEffect(() => {
    if (!profile?.id) return
    loadDesafio()
    const f = () => { if (document.visibilityState === 'visible') loadDesafio() }
    document.addEventListener('visibilitychange', f)
    return () => document.removeEventListener('visibilitychange', f)
  }, [profile?.id, loadDesafio])
  useEffect(() => { if (profile?.id) loadAll() }, [profile?.id, loadAll])
  useEffect(() => {
    if (!profile?.id) return
    sb.rpc('touch_visit').then(({ data, error }) => { if (!error && data) setProfile((p) => (p.last_visit === data ? p : { ...p, last_visit: data })) })
  }, [profile?.id])
  useEffect(() => {
    if (!profile || !uid) return
    // Cuentas de antes del tutorial nuevo: solo ven la novedad de acomodar
    // Lo visto se guarda en la cuenta (tour_seen), así no se repite al entrar desde la app instalada
    const seen = profile.tour_seen || []
    const tourDone = seen.includes('tour2') || !!localStorage.getItem(`teca.tour2.${uid}`)
    const newsDone = seen.includes('news3') || !!localStorage.getItem(`${NEWS_KEY}.${uid}`)
    if (!tourDone) setTimeout(() => setTour(new Date(profile.created_at) < new Date('2026-11-19T15:00:00Z') ? 'news' : true), 400)
    else if (!newsDone) setTimeout(() => setTour('news'), 400)
    else if (shouldAskPush()) setTimeout(() => setAskPush(true), 900)
  }, [profile?.id, uid])
  const endTour = useCallback(() => { const wasNews = tour === 'news'; localStorage.setItem(`teca.tour2.${uid}`, '1'); localStorage.setItem(`${NEWS_KEY}.${uid}`, '1'); setTour(false); const done = ['tour2', 'news3'].filter((k) => !(profile.tour_seen || []).includes(k)); const nuevo = [...(profile.tour_seen || []), ...done]; if (done.length) { setProfile((p) => ({ ...p, tour_seen: nuevo })); sb.from('profiles').update({ tour_seen: nuevo }).eq('id', uid).then(() => {}) } if (shouldAskPush()) setTimeout(() => setAskPush(true), 400) }, [uid, tour])
  // Bienvenida: 200 tecoins para toda cuenta nueva, venga de donde venga (ver supabase/46)
  const bienvenida = async () => {
    const { data } = await sb.rpc('reclamar_bienvenida')
    if (data > 0) { setProfile((p) => ({ ...p, bonus_coins: (p.bonus_coins || 0) + data })); say(`¡Bienvenida! Te sumamos ${data} tecoins`) }
  }
  useEffect(() => {
    if (!profile) return
    const code = localStorage.getItem('teca.gift') || (isNew(profile) && !localStorage.getItem(`teca.giftmeta.${profile.id}`) ? session?.user?.user_metadata?.gift : null)
    if (!code) { if (isNew(profile)) bienvenida(); return }
    localStorage.removeItem('teca.gift'); localStorage.setItem(`teca.giftmeta.${profile.id}`, '1')
    ;(async () => {
      const { data: info } = await sb.rpc('invite_info', { p_code: code })
      const { data } = await sb.rpc('redeem_invite', { p_code: code })
      if (data > 0) { setProfile((p) => ({ ...p, bonus_coins: (p.bonus_coins || 0) + data })); setSheet({ t: 'gift', coins: data, from: info?.[0]?.inviter }) }
      else bienvenida()
    })()
  }, [profile?.id])
  useEffect(() => { if (profile?.id) reportDevice() }, [profile?.id])
  const [refs, setRefs] = useState([])
  const [saveRewards, setSaveRewards] = useState([])
  const [avisos, setAvisos] = useState([])
  useEffect(() => {
    if (!profile?.id) return
    const ref = localStorage.getItem('teca.ref') || (isNew(profile) && !localStorage.getItem(`teca.refmeta.${profile.id}`) ? session?.user?.user_metadata?.ref : null)
    if (ref) {
      localStorage.removeItem('teca.ref'); localStorage.setItem(`teca.refmeta.${profile.id}`, '1')
      sb.rpc('claim_referral', { p_username: ref }).then(({ data }) => { if (data) { loadAll(); say('¡Ya son amigos! Cargá tu primer título y ganan tecoins los dos') } })
    }
    sb.from('save_rewards').select('*').eq('owner_id', profile.id).order('created_at', { ascending: false }).limit(30).then(({ data }) => setSaveRewards(Array.isArray(data) ? data : []))
    sb.from('referrals').select('*').eq('inviter', profile.id).order('created_at', { ascending: false }).then(({ data }) => setRefs(Array.isArray(data) ? data : []))
    // Avisos automáticos que quedan en Novedades (por ahora, los del podio: supabase/42_podio.sql)
    sb.from('avisos').select('*').eq('user_id', profile.id).order('created_at', { ascending: false }).limit(20).then(({ data }) => setAvisos(Array.isArray(data) ? data : []))
  }, [profile?.id])
  // Tutorial del regalo: las cuentas que ya existían lo ven al abrir la app; las nuevas, al cargar su primer título
  const giftPending = !!profile && !(profile.tour_seen || []).includes(GIFT_SEEN) && items.length > 0 && decos.some((d) => isGift(d.kind))
  useEffect(() => {
    if (!giftPending || giftTour || tour || sheet || askPush || stack.length > 1) return
    const t = setTimeout(() => setGiftTour({ step: 1, variant: items.length === 1 ? 'nuevo' : 'primero' }), 700)
    return () => clearTimeout(t)
  }, [giftPending, giftTour, tour, sheet, askPush, stack.length])
  const giftSeen = useCallback(() => {
    const seen = profile?.tour_seen || []
    if (seen.includes(GIFT_SEEN)) return
    const nuevo = [...seen, GIFT_SEEN]
    setProfile((p) => ({ ...p, tour_seen: nuevo }))
    sb.from('profiles').update({ tour_seen: nuevo }).eq('id', uid).then(() => {})
  }, [profile?.tour_seen, uid])
  // Tutorial del estante de primera edición: una sola vez, al entrar a Perfil.
  // Nunca en la misma sesión que el tutorial de los estantes (cuentas nuevas lo ven la próxima vez).
  useEffect(() => { if (tour) sessionStorage.setItem('teca.tourSesion', '1') }, [tour])
  const seenNow = profile?.tour_seen || []
  const markSeenEarly = (key) => {
    const seen = profile?.tour_seen || []
    if (seen.includes(key)) return
    const nuevo = [...seen, key]
    setProfile((p) => ({ ...p, tour_seen: nuevo }))
    sb.from('profiles').update({ tour_seen: nuevo }).eq('id', uid).then(() => {})
  }
  const tourPending0 = () => !!profile && !seenNow.includes('tour2') && !localStorage.getItem(`teca.tour2.${uid}`)
  const estantePending = !!profile?.primera_edicion && !seenNow.includes(ESTANTE_SEEN)
    && (seenNow.includes('tour2') || !!localStorage.getItem(`teca.tour2.${uid}`)) && !sessionStorage.getItem('teca.tourSesion')
  const showEstante = estantePending && stack.length === 1 && stack[0].s === 'me' && !tour && !giftTour && !sheet && !askPush
  const estanteSeen = useCallback(() => {
    const seen = profile?.tour_seen || []
    if (seen.includes(ESTANTE_SEEN)) return
    const nuevo = [...seen, ESTANTE_SEEN]
    setProfile((p) => ({ ...p, tour_seen: nuevo }))
    sb.from('profiles').update({ tour_seen: nuevo }).eq('id', uid).then(() => {})
  }, [profile?.tour_seen, uid])
  // Aviso de marcos de Navidad: una vez al entrar a Perfil, mientras dure la Navidad.
  // Espera a que se haya visto el del estante de primera edición.
  const [marcosV, setMarcosV] = useState(false)
  const marcosOk = navidadActiva() && !!profile && !seenNow.includes(MARCOS_SEEN) && !estantePending && !showEstante && stack.length === 1 && stack[0].s === 'me' && !tour && !giftTour && !sheet && !askPush
  useEffect(() => {
    if (!marcosOk || marcosV) return
    // No espera a otra sesión: alcanza con que no haya otro tutorial ni ventana en pantalla (la de Navidad puede haber salido al abrir)
    const t = setTimeout(() => { sessionStorage.setItem('teca.tutoSesion', '1'); setMarcosV(true) }, 700)
    return () => clearTimeout(t)
  }, [marcosOk, marcosV])
  const marcosSeen = useCallback(() => { setMarcosV(false); markSeenEarly(MARCOS_SEEN) }, [profile?.tour_seen, uid])
  // Ventana de Navidad al abrir la app: una vez, mientras dure, en una sesión sin otros tutoriales
  const [navV, setNavV] = useState(false)
  const navOk = navidadActiva() && !!profile && !seenNow.includes(NAVIDAD_SEEN) && !tourPending0() && stack.length === 1 && stack[0].s === 'lib' && !tour && !giftTour && !sheet && !askPush && !showEstante
  useEffect(() => {
    if (!navOk || navV) return
    const t = setTimeout(() => { if (!sessionStorage.getItem('teca.tutoSesion')) { sessionStorage.setItem('teca.tutoSesion', '1'); setNavV(true) } }, 1800)
    return () => clearTimeout(t)
  }, [navOk, navV])
  const navSeen = useCallback(() => { setNavV(false); markSeenEarly(NAVIDAD_SEEN) }, [profile?.tour_seen, uid])
  // Ventana "Importar títulos": una vez, en una sesión sin otros tutoriales, y nunca a quien ya importó.
  // Cualquier tutorial que aparezca (inicio, regalo, estante) tapa la ventana por toda esa sesión.
  const [ventana, setVentana] = useState(false)
  const tourPending = !!profile && !seenNow.includes('tour2') && !localStorage.getItem(`teca.tour2.${uid}`)
  useEffect(() => { if (tour || tourPending || giftTour || giftPending || showEstante) sessionStorage.setItem('teca.tutoSesion', '1') }, [tour, tourPending, giftTour, giftPending, showEstante])
  // Ventana del desafío: una vez, a quien no se anotó, en una sesión sin otros tutoriales (va antes que la de importar)
  const [desafioV, setDesafioV] = useState(false)
  const desafioVOk = !navV && !navOk && !!desafio && !desafio.mio && fase(desafio) !== 'fin' && !seenNow.includes(desafioVentanaKey(desafio)) && !tourPending && stack.length === 1 && !tour && !giftTour && !giftPending && !sheet && !askPush && !showEstante && !ventana
  useEffect(() => {
    if (!desafioVOk || desafioV) return
    const t = setTimeout(() => { if (!sessionStorage.getItem('teca.tutoSesion')) { sessionStorage.setItem('teca.tutoSesion', '1'); setDesafioV(true) } }, 1500)
    return () => clearTimeout(t)
  }, [desafioVOk, desafioV])
  const markSeen = useCallback((key) => {
    const seen = profile?.tour_seen || []
    if (seen.includes(key)) return
    const nuevo = [...seen, key]
    setProfile((p) => ({ ...p, tour_seen: nuevo }))
    sb.from('profiles').update({ tour_seen: nuevo }).eq('id', uid).then(() => {})
  }, [profile?.tour_seen, uid])
  const desafioVSeen = useCallback(() => { setDesafioV(false); if (desafio) markSeen(desafioVentanaKey(desafio)) }, [desafio, markSeen])
  // Festejo al completar el desafío: una vez
  const completoOk = !!desafio?.mio?.completado_at && fase(desafio) !== 'fin' && !seenNow.includes(desafioOkKey(desafio)) && !sheet && !tour && !giftTour && !askPush && !desafioV
  // Resultado final: una vez, a quien participó, el día después de que termina
  const resultadoOk = !navV && !!desafio?.mio && fase(desafio) === 'fin' && finVisible(desafio) && !seenNow.includes(desafioFinKey(desafio)) && !sheet && !tour && !giftTour && !askPush && !desafioV
  const ventanaOk = !navV && !navOk && !desafioV && !desafioVOk && !!profile && !profile.importar_hecha && !seenNow.includes(VENTANA_SEEN) && !tourPending && stack.length === 1 && stack[0].s === 'lib' && !tour && !giftTour && !giftPending && !sheet && !askPush && !showEstante
  useEffect(() => {
    if (!ventanaOk || ventana) return
    const t = setTimeout(() => { if (!sessionStorage.getItem('teca.tutoSesion')) setVentana(true) }, 2000)
    return () => clearTimeout(t)
  }, [ventanaOk, ventana])
  const ventanaSeen = useCallback(() => {
    setVentana(false)
    const seen = profile?.tour_seen || []
    if (seen.includes(VENTANA_SEEN)) return
    const nuevo = [...seen, VENTANA_SEEN]
    setProfile((p) => ({ ...p, tour_seen: nuevo }))
    sb.from('profiles').update({ tour_seen: nuevo }).eq('id', uid).then(() => {})
  }, [profile?.tour_seen, uid])
  // Ventana "Revisá las fechas": una vez, solo con libros importados sin fecha efectiva; espera si hay otra ventana o tutorial (y bloquea a las demás por la sesión)
  const [fechasV, setFechasV] = useState(false)
  const fechasOk = !navV && !navOk && !!profile && !seenNow.includes(FECHAS_SEEN) && items.some(sinFechaEfectiva) && !ventana && !ventanaOk && !desafioV && !desafioVOk && !tourPending && stack.length === 1 && stack[0].s === 'lib' && !tour && !giftTour && !giftPending && !sheet && !askPush && !showEstante
  useEffect(() => {
    if (!fechasOk || fechasV) return
    const t = setTimeout(() => { if (!sessionStorage.getItem('teca.tutoSesion')) { sessionStorage.setItem('teca.tutoSesion', '1'); setFechasV(true) } }, 2500)
    return () => clearTimeout(t)
  }, [fechasOk, fechasV])
  const fechasSeen = useCallback(() => { setFechasV(false); markSeen(FECHAS_SEEN) }, [markSeen])
  const startTour = useCallback(() => { setStack([{ s: 'lib' }]); setTeca('book'); setTimeout(() => setTour(true), 300) }, [])

  // ----- navegación con el botón "atrás" del celu -----
  const go = useCallback((s, params = {}) => { setStack((st) => [...st, { s, ...params }]); history.pushState({}, '') }, [])
  const tab = useCallback((s) => setStack([{ s }]), [])
  const arrange = useCallback(() => { setArrangeReq(true); setStack([{ s: 'lib' }]) }, [])
  const clearArrange = useCallback(() => setArrangeReq(false), [])
  const back = useCallback(() => setStack((st) => (st.length > 1 ? st.slice(0, -1) : st)), [])
  useEffect(() => { const f = () => { setSheet(null); setStack((st) => (st.length > 1 ? st.slice(0, -1) : st)) }; window.addEventListener('popstate', f); return () => window.removeEventListener('popstate', f) }, [])

  const coins = useMemo(() => items.reduce((a, i) => a + (i.coins || 0), 0) + (profile?.bonus_coins || 0) - decos.reduce((a, d) => a + (d.price || 0), 0) - spent, [items, profile?.bonus_coins, decos, spent])
  const friends = useMemo(() => friendships.filter((f) => f.status === 'accepted').map((f) => people[f.requester === uid ? f.addressee : f.requester]).filter((p) => p && !blocks.some((b) => b.blocked === p.id) && !suspendidas.includes(p.id)), [friendships, people, uid, blocks, suspendidas])
  const incoming = useMemo(() => friendships.filter((f) => f.status === 'pending' && f.addressee === uid), [friendships, uid])
  // Novedad "Guardados": una vez, en una sesión sin otros tutoriales ni ventanas, y no a quien ya guardó algo.
  // Ver lleva a tu teca (Perfil). Apagada hasta que Cami diga (GUARD_NOVEDAD_ON en GuardadosNovedad.jsx).
  const [guardV, setGuardV] = useState(false)
  const guardOk = !navV && !navOk && GUARD_NOVEDAD_ON && !!profile && !seenNow.includes(GUARD_NOVEDAD_SEEN) && saved.length + pend.length === 0 && !ventana && !ventanaOk && !fechasV && !fechasOk && !desafioV && !desafioVOk && !tourPending && stack.length === 1 && stack[0].s === 'lib' && !tour && !giftTour && !giftPending && !sheet && !askPush && !showEstante
  useEffect(() => {
    if (!guardOk || guardV) return
    const t = setTimeout(() => { if (!sessionStorage.getItem('teca.tutoSesion')) { sessionStorage.setItem('teca.tutoSesion', '1'); setGuardV(true) } }, 2600)
    return () => clearTimeout(t)
  }, [guardOk, guardV])
  const guardSeen = useCallback(() => markSeen(GUARD_NOVEDAD_SEEN), [markSeen])
  const guardVer = useCallback(() => { setGuardV(false); guardSeen(); tab('me') }, [guardSeen, tab])
  const guardLater = useCallback(() => { setGuardV(false); guardSeen() }, [guardSeen])
  // Buscador + Ranking en Conecta (según BUSCADOR_MODE en src/flags.js)
  const canBuscador = buscadorActivo(profile)
  const [rankCoachV, setRankCoachV] = useState(false)
  const rankCoachOk = canBuscador && !!profile && !seenNow.includes(RANKING_COACH_SEEN) && stack.length === 1 && stack[0].s === 'friends' && !tour && !giftTour && !sheet && !askPush
  useEffect(() => {
    if (!rankCoachOk || rankCoachV) return
    const t = setTimeout(() => setRankCoachV(true), 500)
    return () => clearTimeout(t)
  }, [rankCoachOk, rankCoachV])
  const rankCoachSeen = useCallback(() => { setRankCoachV(false); markSeen(RANKING_COACH_SEEN) }, [markSeen])
  const [buscV, setBuscV] = useState(false)
  const buscVOk = canBuscador && !navV && !navOk && !desafioV && !desafioVOk && !ventana && !ventanaOk && !fechasV && !fechasOk && !guardV && !guardOk && !!profile && !isNew(profile) && !seenNow.includes(BUSCADOR_VENTANA_SEEN) && !tourPending && stack.length === 1 && stack[0].s === 'lib' && !tour && !giftTour && !giftPending && !sheet && !askPush && !showEstante
  useEffect(() => {
    if (!buscVOk || buscV) return
    const t = setTimeout(() => { if (!sessionStorage.getItem('teca.tutoSesion')) { sessionStorage.setItem('teca.tutoSesion', '1'); setBuscV(true) } }, 2200)
    return () => clearTimeout(t)
  }, [buscVOk, buscV])
  const buscVSeen = useCallback(() => { setBuscV(false); markSeen(BUSCADOR_VENTANA_SEEN) }, [markSeen])
  // Punto de Novedades: algo sin ver. Lo visto lo guarda la base (profiles.novedades_vistas); cuentas sin ese dato usan el alta.
  // Si la columna no está en la base todavía, queda el respaldo del navegador (teca.novvistas.<uid>)
  const lastSeen = Math.max(new Date(profile?.novedades_vistas || profile?.created_at || 0).getTime(), Number(uid ? localStorage.getItem(`teca.novvistas.${uid}`) || 0 : 0))
  const sinVer = (x) => new Date(x.created_at).getTime() > lastSeen
  const hasNews = incoming.length > 0 || saveRewards.some(sinVer) || refs.some(sinVer) || avisos.some(sinVer)
  // Lo que suben tus amigos no va a Novedades: solo prende el punto de Amigos en la barra de abajo hasta que entrás a verlo
  const [feedVisto, setFeedVisto] = useState(0)
  useEffect(() => { const f = () => setFeedVisto((n) => n + 1); window.addEventListener('teca-feedseen', f); return () => window.removeEventListener('teca-feedseen', f) }, [])
  const feedDesde = Math.max(Number(localStorage.getItem('teca.feedseen') || 0), new Date(profile?.created_at || 0).getTime(), feedVisto * 0)
  const feedNuevo = feed.some((x) => new Date(x.created_at).getTime() > feedDesde)
  // Punto de Conecta en la barra: se apaga al entrar a Conecta (teca.feedseen) y vuelve solo si llega algo después.
  // La campana sigue prendida hasta que abrís Novedades.
  const despuesDeConecta = (x) => new Date(x.created_at).getTime() > Math.max(lastSeen, feedDesde)
  const conectaNuevo = feedNuevo || incoming.some(despuesDeConecta) || saveRewards.some(despuesDeConecta) || refs.some(despuesDeConecta) || avisos.some(despuesDeConecta)

  useEffect(() => { if (!pickedTeca.current && profile && items.length) { pickedTeca.current = true; setTeca(firstTeca(items, profile.default_teca)) } }, [items, profile])
  const ctx = { marcos, setMarcos, uid, session, profile, setProfile, items, setItems, friends, friendships, people, incoming, feed, blocks, avisosTeca, setAvisosTeca, suspendidas, saved, setSaved, pend, setPend, coins, go, back, canBack: stack.length > 1, tab, arrange, arrangeReq, clearArrange, say, reload: loadAll, reloadProfile: loadProfile, openSheet: setSheet, teca, setTeca, hasNews, startTour, decos, setDecos, setHideNav, setSpent, refs, saveRewards, avisos, desafio, setDesafio, loadDesafio, novedadesDesde: lastSeen }

  if (location.pathname === '/privacidad' || location.pathname === '/terminos') {
    const legal = location.pathname === '/terminos' ? <TermsBody /> : <PolicyBody />
    return <div className="app legal-page">
      <div className="back back-mob"><a href="/app" className="iconbtn dark" aria-label="Volver" style={{ color: '#fff', textDecoration: 'none' }}>‹</a><div className="title">teca</div></div>
      <div className="legal-head-web"><a href="/" className="legal-wordmark">teca</a><a href="/" className="legal-back">Volver a teca</a></div>
      <div className="legal-body">{legal}</div>
    </div>
  }
  const isAdminPage = location.pathname.startsWith('/admin')
  if (isAdminPage && session !== undefined && !(session && profile === undefined)) return session ? <><AdminApp session={session} profile={profile} say={say} /><Toast msg={toast} /></> : <div className="app"><Login say={say} /><Toast msg={toast} /></div>
  if (landingOK) return <Landing onEnter={(m) => location.assign('/app' + (m ? '?m=' + m : ''))} />
  if (intro || session === undefined || (session && profile === undefined) || (session && aperturaAd === undefined)) return <Intro />
  if (!session) return <div className="app"><Login say={say} initialMode={enterMode === 'in' || enterMode === 'up' ? enterMode : entered} /><Toast msg={toast} /></div>
  if (!profile) return <div className="app"><ProfileSetup ctx={ctx} /><Toast msg={toast} /></div>
  if (profile.suspendida) return <div className="app"><Suspendida profile={profile} /></div>

  const screens = {
    lib: <Home ctx={ctx} />, search: <Search ctx={ctx} />, friends: <Friends ctx={ctx} />, clubs: <Clubs ctx={ctx} />, rank: <Ranking ctx={ctx} />, me: <Profile ctx={ctx} />,
    friend: <FriendTeca ctx={ctx} person={view.person} />, amigos: <AmigosLista ctx={ctx} person={view.person} />, news: <Notifications ctx={ctx} />, bloqueados: <Bloqueados ctx={ctx} />,
    settings: <Settings ctx={ctx} />, privacy: <Privacy ctx={ctx} />, policy: <Policy ctx={ctx} />, terms: <Terms ctx={ctx} />, tecoins: <Tecoins ctx={ctx} />,
    install: <Install ctx={ctx} />, gifts: <Gifts ctx={ctx} />, shop: <Shop ctx={ctx} />, contacto: <Contact ctx={ctx} />, importar: <Importar ctx={ctx} first={view.first} desde={view.desde} />, editprofile: <EditProfile ctx={ctx} />, about: <About ctx={ctx} />, desafio: <DesafioScreen ctx={ctx} />,
  }
  const root = stack[0].s
  return (
    <div className="app">
      {screens[view.s] || screens.lib}
      {stack.length === 1 && !hideNav && <Nav tab={root} go={tab} onAdd={() => setSheet({ t: 'add' })} dots={{ friends: conectaNuevo }} buscador={canBuscador} />}
      {sheet?.t === 'add' && <AddSheet ctx={ctx} prefill={sheet.prefill} fromPend={sheet.fromPend} origen={sheet.origen} onClose={() => setSheet(null)} />}
      {sheet?.t === 'detail' && <Detail ctx={ctx} it={sheet.it} list={sheet.list} onClose={() => setSheet(null)} />}
      {sheet?.t === 'install' && <InstallSheet onClose={() => setSheet(null)} />}
      {sheet?.t === 'gift' && <GiftSheet coins={sheet.coins} from={sheet.from} onClose={() => setSheet(null)} />}
      {tour && !sheet && stack.length === 1 && <Tutorial news={tour === 'news'} onDone={endTour} />}
      {giftTour?.step === 1 && <GiftWelcome variant={giftTour.variant} onLater={() => { giftSeen(); setGiftTour(null) }} onUse={() => { giftSeen(); setGiftTour({ step: 2 }); arrange() }} />}
      {giftTour?.step === 2 && <GiftCoach decos={decos} onDone={() => setGiftTour(null)} />}
      {ventana && ventanaOk && <ImportVentana onLater={ventanaSeen} onImport={() => { ventanaSeen(); go('importar', { first: true, desde: 'ventana' }) }} />}
      {guardV && <GuardadosNovedadVentana onVer={guardVer} onLater={guardLater} />}
      {fechasV && <GoodreadsFechasVentana onLater={fechasSeen} onImport={() => { fechasSeen(); go('importar', { desde: 'fechas' }) }} />}
      {desafioV && desafio && <DesafioVentana ctx={ctx} onLater={desafioVSeen} onJoin={() => { desafioVSeen(); anotarme(ctx) }} />}
      {completoOk && <DesafioCompleto ctx={ctx} onClose={() => markSeen(desafioOkKey(desafio))} />}
      {resultadoOk && <DesafioCompleto ctx={ctx} final onClose={() => markSeen(desafioFinKey(desafio))} />}
      {showEstante && <EstanteCoach ctx={ctx} onDone={estanteSeen} />}
      {marcosV && marcosOk && <MarcosCoach ctx={ctx} onLater={marcosSeen} onVer={() => { marcosSeen(); window.dispatchEvent(new Event('teca:marcos')) }} />}
      {rankCoachV && rankCoachOk && <RankingCoach onDone={rankCoachSeen} onVer={() => { rankCoachSeen(); go('rank') }} />}
      {buscV && buscVOk && <BuscadorVentana onLater={buscVSeen} onGo={() => { buscVSeen(); tab('search') }} />}
      {navV && navOk && <NavidadVentana onLater={navSeen} onGo={() => { navSeen(); sessionStorage.setItem('teca.irNavidad', '1'); arrange() }} />}
      {aperturaAd && <AperturaAd ad={aperturaAd} onDone={() => setAperturaAd(null)} />}
      {askPush && !tour && !sheet && !giftTour && <PushPrompt uid={uid} say={say} onClose={() => setAskPush(false)} />}
      <Toast msg={toast} />
    </div>
  )
}
