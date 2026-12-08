import { useEffect, useRef, useState } from 'react'
import celu from '../landing/celu.html?raw'
import compu from '../landing/compu.html?raw'
import { FAQ, SITE, TITLE, DESC } from '../landing/faq'

const W = { celu: 490, compu: 1900 }
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;')

function faqHtml(kind) {
  const c = kind === 'celu'
  const title = `<div role="heading" aria-level="2" style="font-family: 'Bricolage Grotesque', Archivo, sans-serif; font-weight: 800; font-size: ${c ? 42 : 76}px; line-height: ${c ? '.92' : '.9'}; letter-spacing: ${c ? '-0.045em' : '-0.05em'}">Preguntas frecuentes.</div>`
  const cards = FAQ.map(([q, a]) => `<div style="background: #E3EDFB; border-radius: ${c ? 26 : 34}px; padding: ${c ? 22 : 34}px"><div role="heading" aria-level="3" style="font-weight: 800; font-size: ${c ? 21 : 30}px; letter-spacing: -0.04em; line-height: 1.05">${esc(q)}</div><div style="font-weight: 300; font-size: ${c ? 14.5 : 17}px; line-height: ${c ? 1.4 : 1.45}; margin-top: ${c ? 8 : 12}px">${esc(a)}</div></div>`).join('')
  const grid = c ? `display: flex; flex-direction: column; gap: 14px; margin-top: 24px` : `display: grid; grid-template-columns: repeat(2, 1fr); gap: 20px; margin-top: 40px`
  return `<div style="padding: ${c ? '60px 34px 0' : '110px 260px 0'}">${title}<div style="${grid}">${cards}</div></div>`
}

function setHead(tag, attrs, id) {
  let el = document.head.querySelector(`[data-seo="${id}"]`)
  if (!el) { el = document.createElement(tag); el.setAttribute('data-seo', id); document.head.appendChild(el) }
  Object.entries(attrs).forEach(([k, v]) => { if (k === 'text') el.textContent = v; else el.setAttribute(k, v) })
}
const words = ['biblio', 'filmo', 'video']
const toasts = [['Sofi guardó Harry Potter en tu biblioteca', '+2 tecoins', 0, 0], ['Juli ya vio Interestelar', '', 1, 1], ['Mica terminó The Bear, temporada 3', 'En tu videoteca · +20 tecoins', 0, 0]]

function vals(t, celu) {
  const i = Math.floor(t / 22) % 3, ph = t % 22, inT = ph > 3 && ph < 20
  const v = { word: words[i], coins: 180 + (Math.floor(t / 22) % 9) * 20, toast: toasts[i][0], toastSub: toasts[i][1], subD: toasts[i][1] ? 'block' : 'none', starsD: toasts[i][2] ? 'block' : 'none', btnD: toasts[i][3] ? 'flex' : 'none', toastOp: inT ? 1 : 0, toastY: inT ? 0 : 14, toastX: celu ? (i === 1 ? -24 : 104) : (i === 1 ? -120 : 210) }
  ;[0, 1, 2].forEach((n) => { v['op' + n] = n === i ? 1 : 0; v['op' + n + 'Y'] = n === i ? 0 : 18; v['tab' + n] = n === i ? '#141210' : '#E3EDFB'; v['tabc' + n] = n === i ? '#E6F04A' : '#141210' })
  return v
}

export default function Landing({ onEnter }) {
  const [vw, setVw] = useState(window.innerWidth)
  const box = useRef(null)
  const [h, setH] = useState(0)
  const kind = vw < 760 ? 'celu' : 'compu'
  const scale = kind === 'celu' ? vw / W.celu : Math.min(vw / W.compu, 1)

  useEffect(() => { const f = () => setVw(window.innerWidth); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f) }, [])
  useEffect(() => {
    const prev = document.title
    document.title = TITLE
    setHead('link', { rel: 'canonical', href: SITE }, 'canonical')
    setHead('script', { type: 'application/ld+json', text: JSON.stringify({ '@context': 'https://schema.org', '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) }) }, 'faq')
    return () => { document.title = prev; document.head.querySelectorAll('[data-seo]').forEach((n) => n.remove()) }
  }, [])

  useEffect(() => {
    const root = box.current
    root.innerHTML = (kind === 'celu' ? celu : compu).replace('<!--FAQ-->', faqHtml(kind)).replace(/^(\s*<div style="position: relative; width: )\d+px/, '$1' + W[kind] + 'px')
    const page = root.firstElementChild, measure = () => setH(page.offsetHeight)
    measure(); const ro = 'ResizeObserver' in window ? new ResizeObserver(measure) : null; ro?.observe(page); document.fonts?.ready.then(measure)
    const sNodes = [...root.querySelectorAll('[data-s]')], tNodes = [...root.querySelectorAll('[data-t]')]
    const fill = (str, v) => str.replace(/\[\[(\w+)\]\]/g, (_, k) => v[k])
    let t = 0
    const tick = () => { const v = vals(t++, kind === 'celu'); sNodes.forEach((n) => { n.style.cssText = fill(n.dataset.s, v) }); tNodes.forEach((n) => { const x = String(v[n.dataset.t]); if (n.textContent !== x) n.textContent = x }) }
    tick(); const id = setInterval(tick, 100)
    root.querySelectorAll('[data-act]').forEach((n) => { n.style.cursor = 'pointer' })
    const qr = root.querySelector('[data-qr]')
    if (qr) import('qrcode').then((Q) => Q.toString(location.origin, { type: 'svg', margin: 1, color: { dark: '#141210', light: '#ffffff' } })).then((svg) => { qr.style.background = '#fff'; qr.style.overflow = 'hidden'; qr.innerHTML = svg.replace('<svg', '<svg style="width:100%;height:100%;display:block;border-radius:12px"') })
    // Aparecen al hacer scroll
    let io
    if (!matchMedia('(prefers-reduced-motion: reduce)').matches && 'IntersectionObserver' in window) {
      const top = [...root.firstElementChild.children].slice(1, -1)
      const targets = []
      top.forEach((sec) => {
        const kids = [...sec.children]
        const parts = kids.length >= 2 && !sec.style.background ? kids : [sec]
        parts.forEach((k) => {
          const cards = [...k.children]
          if (cards.length >= 3 && cards.every((c) => c.tagName === 'DIV') && k.style.display !== 'flex') cards.forEach((c, i) => targets.push([c, i * 110]))
          else targets.push([k, 0])
        })
      })
      io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.style.opacity = 1; e.target.style.translate = '0 0'; io.unobserve(e.target) } }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' })
      targets.forEach(([n, d]) => {
        if (n.hasAttribute('data-s')) return
        n.style.opacity = 0; n.style.translate = '0 34px'; n.style.transition = `opacity .8s ease ${d}ms, translate .8s cubic-bezier(.2,.7,.2,1) ${d}ms`
        io.observe(n)
      })
    }
    return () => { clearInterval(id); io?.disconnect(); ro?.disconnect() }
  }, [kind])

  const click = (e) => {
    const a = e.target.closest('[data-act]')?.dataset.act
    if (!a) return
    if (a === 'up' || a === 'in') onEnter(a)
    else if (a === 'priv') location.href = '/privacidad'
    else if (a === 'terms') location.href = '/terminos'
    else if (a === 'ig') window.open('https://www.instagram.com/app.teca/', '_blank', 'noopener')
    else if (a === 'tt') window.open('https://www.tiktok.com/@app.teca?lang=es', '_blank', 'noopener')
    else irA(a)
  }
  // Ir a una sección: desde el menú o al llegar desde /marcas con /#como-funciona o /#decoraciones
  const irA = (a, smooth = true) => {
    const txt = a === 'how' ? 'Así de simple.' : 'Hacela'
    const el = [...box.current.querySelectorAll('div')].find((d) => d.children.length < 3 && d.textContent.trim().startsWith(txt))
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 30, behavior: smooth ? 'smooth' : 'auto' })
  }
  useEffect(() => {
    const a = { '#como-funciona': 'how', '#decoraciones': 'deco' }[location.hash]
    if (!a) return
    const t = setTimeout(() => irA(a), 300)
    return () => clearTimeout(t)
  }, [kind])

  const hh = h || (kind === 'celu' ? 3300 : 3200)
  return (
    <div style={{ width: '100%', height: hh * scale, overflow: 'hidden', background: '#fff', display: 'flex', justifyContent: 'center' }}>
      <div ref={box} onClick={click} style={{ width: W[kind], height: hh, flex: 'none', transform: `scale(${scale})`, transformOrigin: 'top center' }} />
    </div>
  )
}
