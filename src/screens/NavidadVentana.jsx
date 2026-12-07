import { useState } from 'react'
import { NovedadVentana } from './Novedad.jsx'
import { DecoArt } from '../decos.jsx'

// Ventana de Navidad al abrir la app (una vez, mientras dure la Navidad; ver App.jsx).
// Textos de Cami. Arriba va su foto a todo el ancho: public/navidad/banner.jpg.
// Mientras la foto no esté subida, se ven las decos navideñas sobre la celda.
export const NAVIDAD_SEEN = 'navidad2026'

function Banner() {
  const [ok, setOk] = useState(true)
  if (ok) return <img src="/navidad/banner.jpg" alt="" onError={() => setOk(false)} style={{ display: 'block', width: '100%', height: '100%', objectFit: 'cover' }} />
  return (
    <div style={{ height: '100%', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', gap: 10, paddingBottom: 24 }}>
      <DecoArt d={{ kind: 'navidad/arbolito' }} s={1.3} />
      <DecoArt d={{ kind: 'navidad/papanoel' }} s={1.2} />
      <DecoArt d={{ kind: 'navidad/regalos' }} s={1.1} />
    </div>
  )
}

export function NavidadVentana({ onGo, onLater }) {
  return (
    <NovedadVentana
      banner={<Banner />}
      title="It´s timmmeeeeee"
      text="Llegó la hora de armar el arbolito en teca. Acomodá tus estantes con las nuevas decos navideñas."
      cta="Ir a acomodar"
      onCta={onGo}
      onLater={onLater}
      label="Decos de Navidad"
    />
  )
}
