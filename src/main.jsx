import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import Comercios from './screens/Comercios.jsx'
import './styles.css'
import { iconoNavidad } from './navidad.js'
iconoNavidad()
// /comercios y /comercios/formatos son páginas aparte para comercios y marcas: no montan la app
// (sin sesión, sin portada, sin medir aperturas). /marcas redirige a /comercios (vercel.json).
const ruta = location.pathname.replace(/\/+$/, '')
const pagina = ruta === '/comercios/formatos' ? 'formatos' : (ruta === '/comercios' || ruta === '/marcas') ? 'comercios' : null
createRoot(document.getElementById('root')).render(pagina ? <Comercios pagina={pagina} /> : <App />)
