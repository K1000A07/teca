// Estante de primera edición: un estantito debajo de la foto de quienes llegaron a teca desde el principio.
// Diseño aprobado en el canvas "teca — Publicidad y eventos", página Insignia beta.
// El dibujo usa un viewBox de 100 x 100 del mismo tamaño que la foto y se sale un poco por los costados y abajo.

// Fechas especiales ([mes, día], hora de Argentina). Para sumar otra: agregar una línea y su dibujo en ART.
// APAGADO hasta tener los diseños finales de cada fecha: mientras FECHAS_ON sea false, siempre se ve la versión base.
export const FECHAS_ON = false
export const FECHAS = [
  { v: 'navidad', desde: [12, 8], hasta: [1, 6] },
  { v: 'halloween', desde: [10, 24], hasta: [11, 1] },
]

const ART = {
  base: `<rect x="-14" y="95" width="128" height="7" rx="1.5" fill="#C9A27A" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></rect><rect x="-14" y="102" width="128" height="3.5" fill="#A7825E" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></rect><rect x="-13" y="62" width="8" height="33" rx="1" fill="#A9C6F2" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></rect><rect x="-5" y="68" width="7" height="27" rx="1" fill="#141210" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></rect><rect x="2" y="58" width="9" height="37" rx="1" fill="#E6F04A" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke" transform="rotate(-14 11 95)"></rect><path d="M94 95L96 80H110L112 95Z" fill="#F3D9CF" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></path><path d="M103 80C100 70 94 66 90 64C96 63 102 68 103 76C104 66 108 60 114 58C111 64 107 70 104 80Z" fill="#E6F04A" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></path>`,
  navidad: `<rect x="-14" y="95" width="128" height="7" rx="1.5" fill="#C9A27A" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></rect><rect x="-14" y="102" width="128" height="3.5" fill="#A7825E" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></rect><rect x="-13" y="62" width="8" height="33" rx="1" fill="#A9C6F2" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></rect><rect x="-5" y="68" width="7" height="27" rx="1" fill="#141210" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></rect><rect x="2" y="58" width="9" height="37" rx="1" fill="#E6F04A" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke" transform="rotate(-14 11 95)"></rect><rect x="101" y="88" width="5" height="7" fill="#A7825E" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></rect><path d="M103.5 58L114 74H108L116 88H91L99 74H93Z" fill="#4E8A5B" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></path><circle cx="103.5" cy="57" r="2.6" fill="#E6F04A" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></circle><circle cx="100" cy="80" r="1.6" fill="#E5483B"></circle><circle cx="108" cy="83" r="1.6" fill="#FFFFFF"></circle><circle cx="104" cy="70" r="1.6" fill="#E5483B"></circle><path d="M-12 103 Q-4.0 108 4 103 Q12.0 108 20 103 Q28.0 108 36 103 Q44.0 108 52 103 Q60.0 108 68 103 Q76.0 108 84 103 Q92.0 108 100 103" fill="none" stroke="#2F6B4F" stroke-width="1.5" vector-effect="non-scaling-stroke"></path><g transform="translate(-4.0 104.5) scale(.75)"><rect x="-1.8" y="0" width="3.6" height="2.4" fill="#141210"></rect><path d="M-2.6 2.2C-3.4 5.5 -2 8.5 0 9.3C2 8.5 3.4 5.5 2.6 2.2Z" fill="#E6F04A" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></path></g><g transform="translate(12.0 104.5) scale(.75)"><rect x="-1.8" y="0" width="3.6" height="2.4" fill="#141210"></rect><path d="M-2.6 2.2C-3.4 5.5 -2 8.5 0 9.3C2 8.5 3.4 5.5 2.6 2.2Z" fill="#A9C6F2" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></path></g><g transform="translate(28.0 104.5) scale(.75)"><rect x="-1.8" y="0" width="3.6" height="2.4" fill="#141210"></rect><path d="M-2.6 2.2C-3.4 5.5 -2 8.5 0 9.3C2 8.5 3.4 5.5 2.6 2.2Z" fill="#F4B9C9" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></path></g><g transform="translate(44.0 104.5) scale(.75)"><rect x="-1.8" y="0" width="3.6" height="2.4" fill="#141210"></rect><path d="M-2.6 2.2C-3.4 5.5 -2 8.5 0 9.3C2 8.5 3.4 5.5 2.6 2.2Z" fill="#FFFFFF" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></path></g><g transform="translate(60.0 104.5) scale(.75)"><rect x="-1.8" y="0" width="3.6" height="2.4" fill="#141210"></rect><path d="M-2.6 2.2C-3.4 5.5 -2 8.5 0 9.3C2 8.5 3.4 5.5 2.6 2.2Z" fill="#E5483B" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></path></g><g transform="translate(76.0 104.5) scale(.75)"><rect x="-1.8" y="0" width="3.6" height="2.4" fill="#141210"></rect><path d="M-2.6 2.2C-3.4 5.5 -2 8.5 0 9.3C2 8.5 3.4 5.5 2.6 2.2Z" fill="#E6F04A" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></path></g><g transform="translate(92.0 104.5) scale(.75)"><rect x="-1.8" y="0" width="3.6" height="2.4" fill="#141210"></rect><path d="M-2.6 2.2C-3.4 5.5 -2 8.5 0 9.3C2 8.5 3.4 5.5 2.6 2.2Z" fill="#A9C6F2" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></path></g>`,
  halloween: `<rect x="-14" y="95" width="128" height="7" rx="1.5" fill="#C9A27A" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></rect><rect x="-14" y="102" width="128" height="3.5" fill="#A7825E" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></rect><path d="M-14 95L-14 72M-14 95L6 95M-14 95L1 80M-14 84Q-9 86 -5 95M-14 77Q-4 80 0 91" fill="none" stroke="#141210" stroke-width=".8" vector-effect="non-scaling-stroke"></path><rect x="-13" y="62" width="8" height="33" rx="1" fill="#A9C6F2" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></rect><rect x="-5" y="68" width="7" height="27" rx="1" fill="#141210" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></rect><rect x="2" y="58" width="9" height="37" rx="1" fill="#6B4BA8" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke" transform="rotate(-14 11 95)"></rect><ellipse cx="104" cy="86" rx="11" ry="9" fill="#F08A3C" stroke="#141210" stroke-width="1.2" vector-effect="non-scaling-stroke"></ellipse><path d="M104 77.5C101 82 101 90 104 95M104 77.5C107 82 107 90 104 95" fill="none" stroke="#141210" stroke-width="1" vector-effect="non-scaling-stroke"></path><path d="M104 78C104 74 106 72 108 72" fill="none" stroke="#4E8A5B" stroke-width="2" vector-effect="non-scaling-stroke" stroke-linecap="round"></path>`,
}

// Fecha de hoy en Argentina como [mes, día]
function hoyAR(d = new Date()) {
  const p = new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', month: 'numeric', day: 'numeric' }).formatToParts(d)
  return [Number(p.find((x) => x.type === 'month').value), Number(p.find((x) => x.type === 'day').value)]
}
const n = ([m, d]) => m * 100 + d
export function versionEstante(d) {
  // Para probar: ?estante=navidad o ?estante=halloween en la dirección
  const forzada = typeof location !== 'undefined' && new URLSearchParams(location.search).get('estante')
  if (forzada && ART[forzada]) return forzada
  if (!FECHAS_ON) return 'base'
  const hoy = n(hoyAR(d))
  for (const f of FECHAS) {
    const a = n(f.desde), b = n(f.hasta)
    if (a <= b ? hoy >= a && hoy <= b : hoy >= a || hoy <= b) return f.v
  }
  return 'base'
}

export const tieneEstante = (p) => !!p?.primera_edicion && p.insignia_visible !== false
export const ESTANTE_MIN = 28

export function Estante({ s }) {
  return <svg aria-hidden="true" viewBox="0 0 100 100" width={s} height={s} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none' }} dangerouslySetInnerHTML={{ __html: ART[versionEstante()] }} />
}
