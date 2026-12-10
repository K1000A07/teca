import { useEffect, useState } from 'react'
import html from '../landing/comercios.html?raw'
import formatos from '../landing/formatos.html?raw'

// Página para comercios: https://www.appteca.com.ar/comercios (reemplaza a /marcas, que redirige acá)
// y /comercios/formatos. Se ven con o sin sesión y no cargan nada de la app (main.jsx las monta en lugar de <App />).
// Diseño en el canvas "teca — Página de comercios y marcas". Textos y estilos en src/landing/comercios.html y formatos.html.
// El formulario manda a api/contacto.js?tipo=comercio: guarda la solicitud (panel › Comercios) y avisa por mail.
// En el celu el formulario se abre como pop-up desde los botones con data-form.
const BASE = 'https://www.appteca.com.ar'
const META = {
  comercios: ['teca para comercios · Beneficios y publicidad', 'Sumá tu comercio a teca sin cargo: ofrecé un beneficio que lectores y cinéfilos canjean con tecoins, y sumá publicidad y eventos si querés.', '/comercios'],
  formatos: ['Formatos de publicidad · teca para comercios', 'Dónde puede aparecer tu marca dentro de teca: apertura, banners, promociones, eventos y beneficios canjeables.', '/comercios/formatos'],
}
const celu = () => window.matchMedia('(max-width: 759px)').matches

function meta(sel, attr, val) {
  const el = document.head.querySelector(sel)
  if (el) el.setAttribute(attr, val)
}

export default function Comercios({ pagina = 'comercios' }) {
  useEffect(() => {
    const [title, desc, path] = META[pagina]
    document.title = title
    meta('meta[name="description"]', 'content', desc)
    meta('meta[property="og:title"]', 'content', title)
    meta('meta[property="og:description"]', 'content', desc)
    meta('meta[property="og:url"]', 'content', BASE + path)
    let c = document.head.querySelector('link[rel="canonical"]')
    if (!c) { c = document.createElement('link'); c.rel = 'canonical'; document.head.appendChild(c) }
    c.href = BASE + path
    document.body.style.background = '#fff'
    if (pagina !== 'comercios') return

    const wrap = document.getElementById('cm-formwrap')
    const form = document.getElementById('cm-form')
    const listo = document.getElementById('cm-listo')
    const err = document.getElementById('cm-err')
    const boton = document.getElementById('cm-enviar')
    const abrir = () => { wrap.classList.add('open'); document.body.style.overflow = 'hidden' }
    const cerrar = () => {
      wrap.classList.remove('open'); document.body.style.overflow = ''
      if (!listo.hidden) { listo.hidden = true; form.hidden = false; form.reset() }
    }
    const irA = (id) => { const el = document.getElementById(id); if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 20, behavior: 'smooth' }) }

    const onClick = (e) => {
      if (e.target.closest('[data-cerrar]')) { e.preventDefault(); if (celu()) cerrar(); else if (!listo.hidden) { listo.hidden = true; form.hidden = false; form.reset() } return }
      if (wrap.classList.contains('open') && e.target === wrap) { cerrar(); return }
      if (e.target.closest('[data-form]') && celu()) { e.preventDefault(); abrir(); return }
      const a = e.target.closest('a[href^="#"]')
      if (a) { e.preventDefault(); irA(a.getAttribute('href').slice(1)) }
    }
    const onKey = (e) => { if (e.key === 'Escape' && wrap.classList.contains('open')) cerrar() }

    const onSubmit = async (e) => {
      e.preventDefault()
      const d = Object.fromEntries(new FormData(form))
      const falta = !d.comercio?.trim() ? 'Falta el nombre del comercio.' : !d.nombre?.trim() ? 'Falta tu nombre.'
        : (d.whatsapp || '').replace(/\D/g, '').length < 8 ? 'Revisá el WhatsApp.' : !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email || '') ? 'Revisá el mail.'
        : !d.acepto ? 'Para seguir, aceptá que usemos los datos para contactarte.' : ''
      if (falta) { err.textContent = falta; return }
      err.textContent = ''
      boton.disabled = true; boton.textContent = 'Enviando…'
      try {
        const r = await fetch('/api/contacto?tipo=comercio', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(d) })
        const j = await r.json().catch(() => ({}))
        if (!r.ok) throw new Error(j.error || 'No se pudo enviar. Probá de nuevo.')
        form.hidden = true; listo.hidden = false
        if (!celu()) irA('contacto')
      } catch (x) {
        err.textContent = x.message
      } finally {
        boton.disabled = false; boton.textContent = 'Quiero sumarme →'
      }
    }
    form.addEventListener('input', () => { err.textContent = '' })
    document.addEventListener('click', onClick)
    document.addEventListener('keydown', onKey)
    form.addEventListener('submit', onSubmit)
    if (location.hash === '#contacto') setTimeout(() => (celu() ? abrir() : irA('contacto')), 300)
    return () => { document.removeEventListener('click', onClick); document.removeEventListener('keydown', onKey); form.removeEventListener('submit', onSubmit); document.body.style.overflow = '' }
  }, [pagina])
  // Igual que la landing (W en Landing.jsx): caja de 1900 px en compu y 490 px en celu, escalada al ancho de la pantalla.
  // Se usa zoom (no transform) para que el pop-up del formulario siga fijo en la pantalla.
  const [vw, setVw] = useState(window.innerWidth)
  useEffect(() => { const f = () => setVw(window.innerWidth); window.addEventListener('resize', f); return () => window.removeEventListener('resize', f) }, [])
  const ancho = vw < 760 ? 490 : 1900
  const zoom = vw < 760 ? vw / 490 : Math.min(vw / 1900, 1)
  return <div style={{ width: ancho, zoom, margin: '0 auto', background: '#fff' }} dangerouslySetInnerHTML={{ __html: pagina === 'formatos' ? formatos : html }} />
}
