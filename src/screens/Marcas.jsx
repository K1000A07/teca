import { useEffect } from 'react'
import html from '../landing/marcas.html?raw'

// Página para marcas: https://www.appteca.com.ar/marcas
// Se ve con o sin sesión y no carga nada de la app (main.jsx la monta en lugar de <App />).
// Diseño aprobado por Cami el 08/12/2026 (canvas "teca — Página de marcas"). Textos y estilos en src/landing/marcas.html.
const URL_MARCAS = 'https://www.appteca.com.ar/marcas'
const TITLE = 'teca para marcas · Eventos, beneficios y publicidad'
const DESC = 'Sumá tu marca a las charlas de libros, pelis y series de teca: difusión de eventos, beneficios por tecoins y banners en momentos clave.'

function meta(sel, attr, val) {
  const el = document.head.querySelector(sel)
  if (el) el.setAttribute(attr, val)
}

export default function Marcas() {
  useEffect(() => {
    document.title = TITLE
    meta('meta[name="description"]', 'content', DESC)
    meta('meta[property="og:title"]', 'content', TITLE)
    meta('meta[property="og:description"]', 'content', DESC)
    meta('meta[property="og:url"]', 'content', URL_MARCAS)
    let c = document.head.querySelector('link[rel="canonical"]')
    if (!c) { c = document.createElement('link'); c.rel = 'canonical'; document.head.appendChild(c) }
    c.href = URL_MARCAS
    document.body.style.background = '#fff'
    // Anclas internas (Escribinos, Ver formatos) con scroll suave
    const onClick = (e) => {
      const a = e.target.closest('a[href^="#"]')
      if (!a) return
      const el = document.getElementById(a.getAttribute('href').slice(1))
      if (el) { e.preventDefault(); window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 20, behavior: 'smooth' }) }
    }
    document.addEventListener('click', onClick)
    return () => document.removeEventListener('click', onClick)
  }, [])
  return <div dangerouslySetInnerHTML={{ __html: html }} />
}
