import { navidadActiva } from './navidad.js'

// Luces de colores en ondas por el borde de arriba del estante, bajando por los costados.
// Gratis, para todos (también en la teca de amigos) y solo mientras dure la Navidad (src/navidad.js).
// Diseño aprobado en el canvas "teca — Navidad" (Estantes). Van por afuera de la caja y debajo de los libros.
const BULBS = ['#F4A7C3', '#F2B63D', '#EF6F5E', '#A9C6F2']
const GREEN = '#3E9B6E'
const bulb = (x, y, rot, fill) => `<g transform="rotate(${rot.toFixed(0)} ${x.toFixed(1)} ${y.toFixed(1)})"><rect x="${(x - 2.6).toFixed(1)}" y="${y.toFixed(1)}" width="5.2" height="4" rx="1" fill="${GREEN}"/><path d="M${(x - 4).toFixed(1)} ${(y + 4).toFixed(1)} h8 c 1 6, -1 11, -4 12 c -3 -1, -5 -6, -4 -12 z" fill="${fill}"/></g>`

function lucesSvg(W, side = 74) {
  const swags = Math.max(3, Math.round(W / 88)), sw = W / swags
  let d = `M -2 ${side} Q -10 ${side / 2} -2 0`, bs = '', k = 0
  for (let i = 0; i < swags; i++) d += ` Q ${(i + .5) * sw} 22 ${(i + 1) * sw} 0`
  d += ` Q ${W + 10} ${side / 2} ${W + 2} ${side}`
  for (let i = 0; i < swags; i++) for (const t of [.25, .5, .75]) {
    const x = (i + t) * sw, y = 2 * t * (1 - t) * 22
    bs += bulb(x, y, (t - .5) * -60, BULBS[k++ % 4])
  }
  bs += bulb(-6, side * .45, 15, BULBS[k++ % 4]) + bulb(W + 6, side * .45, -15, BULBS[k++ % 4]) + bulb(-3, side * .9, 5, BULBS[k++ % 4]) + bulb(W + 3, side * .9, -5, BULBS[k++ % 4])
  return `<path d="${d}" stroke="${GREEN}" stroke-width="2" fill="none" stroke-linecap="round"/>${bs}`
}

export function Luces({ w }) {
  if (!navidadActiva() || !w) return null
  return <svg aria-hidden="true" width={w} height={90} viewBox={`0 0 ${w} 90`} style={{ position: 'absolute', left: 0, top: 0, overflow: 'visible', pointerEvents: 'none', zIndex: 0 }} dangerouslySetInnerHTML={{ __html: lucesSvg(w) }} />
}
