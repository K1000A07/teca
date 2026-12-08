import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App.jsx'
import Marcas from './screens/Marcas.jsx'
import './styles.css'
import { iconoNavidad } from './navidad.js'
iconoNavidad()
// /marcas es una página aparte para marcas: no monta la app (sin sesión, sin portada, sin medir aperturas)
const esMarcas = /^\/marcas\/?$/.test(location.pathname)
createRoot(document.getElementById('root')).render(esMarcas ? <Marcas /> : <App />)
