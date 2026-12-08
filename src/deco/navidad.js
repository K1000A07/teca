// Decos de Navidad: mismo estilo que el resto de art.js (ilustración plana, formas redondeadas, colores cálidos).
// Diseño aprobado en el canvas "teca — Navidad". Se canjean hasta el 1/1/2027 (ver src/navidad.js); lo canjeado queda.
// Cada deco devuelve un <svg> como texto. Las medias cuelgan del borde del estante (hangs), como el potus,
// y no ocupan lugar arriba del estante (libre): ahí se pueden poner libros u otras decos.

const C = {
  coral: '#EF6F5E', pink: '#F4A7C3', blush: '#F9D3DC', mustard: '#F2B63D', yellow: '#F7D74A',
  green: '#3E9B6E', leaf: '#5DB585', sage: '#A8CFAE', teal: '#4FA3A5', cobalt: '#3C5DAA',
  sky: '#A9C6F2', lav: '#BDB5E6', cream: '#FBF1DC', terra: '#D9773F', brown: '#8B5A3C',
  ink: '#2A221E', lime: '#E6F04A', white: '#FFFFFF', gray: '#D8D2C8', black: '#1E1B1A', orange: '#E8893A',
}
// Contorno suave para lo blanco (barba, nieve, papel), así no se pierde sobre el fondo blanco del estante
const O = 'stroke="#2A221E" stroke-opacity=".22" stroke-width="1"'
const svg = (w, h, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" aria-hidden="true" style="overflow:visible;display:block">${body}</svg>`
const flame = (x, y, s = 1) => `<path d="M${x} ${y - 11 * s} C ${x + 5 * s} ${y - 5 * s}, ${x + 4 * s} ${y}, ${x} ${y} C ${x - 4 * s} ${y}, ${x - 5 * s} ${y - 5 * s}, ${x} ${y - 11 * s} Z" fill="${C.mustard}"/><path d="M${x} ${y - 6 * s} C ${x + 2 * s} ${y - 3 * s}, ${x + 2 * s} ${y}, ${x} ${y} C ${x - 2 * s} ${y}, ${x - 2 * s} ${y - 3 * s}, ${x} ${y - 6 * s} Z" fill="${C.yellow}"/><line x1="${x}" y1="${y}" x2="${x}" y2="${y + 3}" stroke="${C.ink}" stroke-width="1.4"/>`
// piso del árbol: triángulo con la base ondulada
const tier = (cx, top, bot, hw, fill, n = 4) => {
  const sw = (2 * hw) / n
  let d = `M${cx} ${top} L ${cx + hw} ${bot}`
  for (let i = 0; i < n; i++) d += ` q ${-sw / 2} 5 ${-sw} 0`
  return `<path d="${d} Z" fill="${fill}"/>`
}
const star = (cx, cy, r, fill) => {
  const pts = []
  for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r * .45 : r; pts.push(`${(cx + rr * Math.cos(a)).toFixed(1)},${(cy + rr * Math.sin(a)).toFixed(1)}`) }
  return `<polygon points="${pts.join(' ')}" fill="${fill}" stroke-linejoin="round"/>`
}
const holly = (x, y, s = 1) => `<path d="M${x} ${y} c ${-4 * s} ${-2 * s}, ${-9 * s} ${-1 * s}, ${-11 * s} ${3 * s} c ${2 * s} 0, ${3 * s} ${1 * s}, ${3 * s} ${3 * s} c ${2 * s} ${-1 * s}, ${4 * s} 0, ${4 * s} ${2 * s} c ${2 * s} ${-2 * s}, ${4 * s} ${-5 * s}, ${4 * s} ${-8 * s} Z" fill="${C.green}"/><path d="M${x} ${y} c ${4 * s} ${-2 * s}, ${9 * s} ${-1 * s}, ${11 * s} ${3 * s} c ${-2 * s} 0, ${-3 * s} ${1 * s}, ${-3 * s} ${3 * s} c ${-2 * s} ${-1 * s}, ${-4 * s} 0, ${-4 * s} ${2 * s} c ${-2 * s} ${-2 * s}, ${-4 * s} ${-5 * s}, ${-4 * s} ${-8 * s} Z" fill="${C.leaf}"/><circle cx="${x - 2 * s}" cy="${y - 2 * s}" r="${2.4 * s}" fill="${C.coral}"/><circle cx="${x + 2.2 * s}" cy="${y - 2.6 * s}" r="${2.4 * s}" fill="${C.coral}"/><circle cx="${x}" cy="${y + .6 * s}" r="${2.4 * s}" fill="${C.coral}"/>`
const bow = (x, y, s, fill) => `<path d="M${x} ${y} c ${-3 * s} ${-5 * s}, ${-9 * s} ${-5 * s}, ${-8 * s} 0 c ${1 * s} ${3 * s}, ${5 * s} ${2 * s}, ${8 * s} 0 Z M${x} ${y} c ${3 * s} ${-5 * s}, ${9 * s} ${-5 * s}, ${8 * s} 0 c ${-1 * s} ${3 * s}, ${-5 * s} ${2 * s}, ${-8 * s} 0 Z" fill="${fill}"/><path d="M${x - 1 * s} ${y} l ${-3 * s} ${6 * s} M${x + 1 * s} ${y} l ${3 * s} ${6 * s}" stroke="${fill}" stroke-width="${2 * s}" stroke-linecap="round"/><circle cx="${x}" cy="${y}" r="${1.8 * s}" fill="${fill}"/>`

export const XMAS = {
  arbolito: { name: 'Arbolito', w: 58, h: 88, draw: () => svg(58, 88, `
    <rect x="25" y="66" width="8" height="8" fill="${C.brown}"/>
    ${tier(29, 40, 70, 27, C.green, 4)}${tier(29, 22, 50, 21, C.leaf, 3)}${tier(29, 8, 32, 14, C.green, 2)}
    <path d="M12 60 Q 29 66 46 56 M17 41 Q 29 47 41 38 M22 24 Q 29 28 36 22" stroke="${C.mustard}" stroke-width="1.6" fill="none" stroke-dasharray="1 3.2" stroke-linecap="round"/>
    <circle cx="18" cy="62" r="3" fill="${C.coral}"/><circle cx="36" cy="60" r="3" fill="${C.sky}"/><circle cx="27" cy="44" r="3" fill="${C.pink}"/><circle cx="40" cy="65" r="2.4" fill="${C.yellow}"/><circle cx="21" cy="46" r="2.4" fill="${C.yellow}"/><circle cx="33" cy="28" r="2.6" fill="${C.coral}"/>
    ${star(29, 6, 7, C.yellow)}
    <path d="M17 72 h24 l-3 16 h-18 z" fill="${C.coral}"/><rect x="15" y="71" width="28" height="5" rx="1.5" fill="${C.cream}"/>`) },

  papanoel: { name: 'Papá Noel lector', w: 50, h: 74, draw: () => svg(50, 74, `
    <path d="M9 74 C 7 56, 13 42, 25 42 C 37 42, 43 56, 41 74 Z" fill="${C.coral}"/>
    <rect x="8" y="60" width="34" height="5" fill="${C.black}"/><rect x="21" y="59" width="8" height="7" rx="1" fill="${C.mustard}"/><rect x="23.5" y="61" width="3" height="3" fill="${C.black}"/>
    <path d="M8 72 h34 v2 h-34 z" fill="${C.white}" ${O}/>
    <circle cx="25" cy="30" r="11" fill="${C.blush}"/>
    <path d="M14 31 C 14 46, 20 52, 25 52 C 30 52, 36 46, 36 31 C 33 35, 30 34, 28 36 C 26 34, 24 34, 22 36 C 20 34, 17 35, 14 31 Z" fill="${C.white}" ${O}/>
    <path d="M21 39 q4 -3 8 0" stroke="${C.white}" stroke-width="3.4" fill="none" stroke-linecap="round"/>
    <circle cx="21" cy="29" r="1.3" fill="${C.ink}"/><circle cx="29" cy="29" r="1.3" fill="${C.ink}"/><circle cx="18" cy="33" r="2" fill="${C.pink}"/><circle cx="32" cy="33" r="2" fill="${C.pink}"/>
    <path d="M13 22 C 14 10, 26 4, 38 12 L 44 20 L 36 19 C 32 16, 20 16, 13 22 Z" fill="${C.coral}"/><circle cx="44" cy="21" r="3.6" fill="${C.white}" ${O}/>
    <rect x="12" y="19" width="26" height="6" rx="3" fill="${C.white}" ${O}/>
    <path d="M14 54 l11 3 l11 -3 v12 l-11 3 l-11 -3 z" fill="${C.cobalt}"/><path d="M25 57 v12" stroke="${C.sky}" stroke-width="1.2"/>
    <ellipse cx="13" cy="58" rx="3.6" ry="3" fill="${C.white}" ${O}/><ellipse cx="37" cy="58" rx="3.6" ry="3" fill="${C.white}" ${O}/>`) },

  regalos: { name: 'Regalos', w: 70, h: 54, draw: () => svg(70, 54, `
    <rect x="2" y="22" width="34" height="32" rx="2" fill="${C.coral}"/><rect x="16" y="22" width="6" height="32" fill="${C.mustard}"/><rect x="2" y="34" width="34" height="6" fill="${C.mustard}"/>
    ${bow(19, 21, 1.1, C.mustard)}
    <rect x="38" y="30" width="28" height="24" rx="2" fill="${C.green}"/><circle cx="44" cy="37" r="1.6" fill="${C.white}"/><circle cx="54" cy="35" r="1.6" fill="${C.white}"/><circle cx="61" cy="41" r="1.6" fill="${C.white}"/><circle cx="47" cy="47" r="1.6" fill="${C.white}"/><circle cx="58" cy="50" r="1.6" fill="${C.white}"/><rect x="38" y="40" width="28" height="4" fill="${C.cream}"/>
    <rect x="44" y="12" width="18" height="18" rx="2" fill="${C.sky}"/><rect x="51" y="12" width="4" height="18" fill="${C.coral}"/>
    ${bow(53, 11, .8, C.coral)}`) },

  vela: { name: 'Vela navideña', w: 40, h: 72, draw: () => svg(40, 72, `
    <rect x="11" y="22" width="18" height="40" rx="2" fill="${C.cream}"/>
    <path d="M11 30 l18 -6 M11 40 l18 -6 M11 50 l18 -6 M11 60 l18 -6" stroke="${C.coral}" stroke-width="3.4" stroke-linecap="round"/>
    <path d="M11 24 q4 4 9 0 t9 0" stroke="${C.white}" stroke-width="2.4" fill="none"/>
    ${flame(20, 20)}
    <path d="M4 64 h32 v4 a4 4 0 0 1 -4 4 h-24 a4 4 0 0 1 -4 -4 z" fill="${C.mustard}"/>
    ${holly(8, 64, .8)}${holly(32, 65, .8)}`) },

  reno: { name: 'Reno', w: 70, h: 64, draw: () => svg(70, 64, `
    <path d="M8 64 C 6 48, 16 38, 34 38 C 50 38, 58 46, 56 64 Z" fill="${C.terra}"/>
    <path d="M14 64 c0 -4 4 -6 8 -6 c4 0 7 2 7 6 z M40 64 c0 -4 4 -6 8 -6 c4 0 6 2 6 6 z" fill="${C.brown}"/>
    <path d="M10 46 c-5 -1 -8 2 -7 6" stroke="${C.terra}" stroke-width="4" fill="none" stroke-linecap="round"/>
    <path d="M52 22 C 49 12, 50 6, 46 2 M50 12 l-6 -3 M51 18 l-6 1 M60 22 C 62 12, 66 8, 68 2 M63 12 l6 -2 M62 18 l6 2" stroke="${C.brown}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <ellipse cx="56" cy="32" rx="11" ry="10" fill="${C.terra}"/><ellipse cx="64" cy="37" rx="6" ry="4.6" fill="${C.cream}"/><circle cx="68" cy="36" r="2.6" fill="${C.ink}"/>
    <path d="M45 24 l-6 -4 4 7 z" fill="${C.terra}"/>
    <path d="M51 31 q2 1.6 4 0" stroke="${C.ink}" stroke-width="1.3" fill="none" stroke-linecap="round"/>
    <path d="M40 40 C 46 46, 56 46, 62 42 L 62 47 C 56 51, 46 51, 40 45 Z" fill="${C.coral}"/><path d="M44 46 l-4 12 l6 -1 l2 -10 z" fill="${C.coral}"/><path d="M42 54 l5 -1" stroke="${C.cream}" stroke-width="1.4"/>`) },

  boladenieve: { name: 'Bola de nieve', w: 48, h: 58, draw: () => svg(48, 58, `
    <circle cx="24" cy="24" r="21" fill="${C.sky}" fill-opacity=".55"/>
    <path d="M7 34 C 14 30, 34 30, 41 34 A 21 21 0 0 1 7 34 Z" fill="${C.white}"/>
    ${tier(24, 14, 30, 7, C.green, 2)}${tier(24, 8, 22, 5, C.leaf, 2)}<rect x="22.5" y="30" width="3" height="3" fill="${C.brown}"/>
    <circle cx="12" cy="16" r="1.4" fill="${C.white}"/><circle cx="35" cy="12" r="1.4" fill="${C.white}"/><circle cx="16" cy="9" r="1" fill="${C.white}"/><circle cx="37" cy="24" r="1.2" fill="${C.white}"/><circle cx="11" cy="26" r="1" fill="${C.white}"/><circle cx="30" cy="18" r="1" fill="${C.white}"/>
    <path d="M12 12 A 16 16 0 0 1 20 6" stroke="${C.white}" stroke-width="2.4" fill="none" stroke-linecap="round"/>
    <path d="M6 58 L 10 42 h28 l4 16 z" fill="${C.terra}"/><rect x="8" y="42" width="32" height="4" rx="1.5" fill="${C.brown}"/><path d="M13 51 h22" stroke="${C.mustard}" stroke-width="2" stroke-dasharray="2 3"/>`) },

  medias: { name: 'Medias colgantes', w: 60, h: 98, hangs: 86, libre: true, draw: () => svg(60, 98, `
    <rect x="2" y="4" width="56" height="8" rx="4" fill="${C.cream}"/><circle cx="6" cy="8" r="2" fill="${C.brown}"/><circle cx="54" cy="8" r="2" fill="${C.brown}"/>
    <path d="M18 12 v8 M42 12 v10" stroke="${C.ink}" stroke-width="1.4"/>
    <path d="M9 20 h18 v40 c0 5 4 8 10 8 h4 a8 8 0 0 1 0 16 h-14 c-10 0 -18 -6 -18 -16 z" fill="${C.coral}"/>
    <rect x="7" y="18" width="22" height="9" rx="3" fill="${C.white}"/>
    <path d="M9 40 h18 M9 46 h18" stroke="${C.cream}" stroke-width="2.4"/><path d="M38 68 a8 8 0 0 1 0 16" fill="${C.green}"/>
    <path d="M33 22 h18 v36 c0 5 3 8 8 8 v-2" fill="none"/>
    <path d="M33 22 h18 v38 c0 4 2 6 5 7 a7 7 0 0 1 -3 13 h-8 c-8 0 -12 -6 -12 -14 z" fill="${C.green}"/>
    <rect x="31" y="20" width="22" height="9" rx="3" fill="${C.white}"/>
    <path d="M37 38 l3 4 3 -4 3 4 3 -4" stroke="${C.white}" stroke-width="1.6" fill="none"/><circle cx="42" cy="50" r="1.6" fill="${C.coral}"/><circle cx="47" cy="56" r="1.6" fill="${C.coral}"/>
    ${star(20, 54, 4, C.yellow)}`) },

  jengibre: { name: 'Galletita de jengibre', w: 40, h: 48, draw: () => svg(40, 48, `
    <path d="M20 2 a8 8 0 0 1 8 8 a8 8 0 0 1 -3 6 h9 a4 4 0 0 1 0 8 h-6 v8 l6 10 a4 4 0 0 1 -7 4 l-7 -9 l-7 9 a4 4 0 0 1 -7 -4 l6 -10 v-8 h-6 a4 4 0 0 1 0 -8 h9 a8 8 0 0 1 -3 -6 a8 8 0 0 1 8 -8 z" fill="${C.terra}"/>
    <circle cx="17" cy="9" r="1.3" fill="${C.ink}"/><circle cx="23" cy="9" r="1.3" fill="${C.ink}"/><path d="M17 13 q3 2.4 6 0" stroke="${C.white}" stroke-width="1.4" fill="none" stroke-linecap="round"/>
    <circle cx="20" cy="22" r="1.8" fill="${C.coral}"/><circle cx="20" cy="28" r="1.8" fill="${C.green}"/>
    <path d="M4 20 l2 -2 2 2 2 -2 M30 20 l2 -2 2 2 2 -2 M9 42 l2 -2 2 2 M27 42 l2 -2 2 2" stroke="${C.white}" stroke-width="1.4" fill="none" stroke-linecap="round"/>`) },

  gato: { name: 'Gato navideño', w: 76, h: 44, draw: () => svg(76, 44, `
    <path d="M6 44 C 2 30, 14 18, 34 18 C 52 18, 66 24, 66 38 L 66 44 Z" fill="${C.black}"/><path d="M8 42 C 0 40, -2 32, 4 28" stroke="${C.black}" stroke-width="5" fill="none" stroke-linecap="round"/>
    <circle cx="60" cy="32" r="11" fill="${C.black}"/><path d="M52 24 l2 -9 6 6 z" fill="${C.black}"/>
    <path d="M55 32 q2.5 2 5 0 M63 32 q2.5 2 5 0" stroke="${C.white}" stroke-width="1.3" fill="none" stroke-linecap="round"/>
    <path d="M58 22 C 60 10, 70 4, 76 12 L 74 20 C 70 20, 64 20, 58 22 Z" fill="${C.coral}"/><circle cx="75" cy="13" r="3.4" fill="${C.white}" ${O}/><path d="M56 20 Q 66 16 74 19 L 74 24 Q 66 21 57 25 Z" fill="${C.white}" ${O}/>
    <ellipse cx="50" cy="42" rx="6" ry="3" fill="${C.black}"/>`) },

  pandulce: { name: 'Pan dulce', w: 58, h: 40, draw: () => svg(58, 40, `
    <path d="M6 22 C 6 8, 18 2, 29 2 C 40 2, 52 8, 52 22 Z" fill="${C.terra}"/>
    <path d="M14 10 l6 5 M27 6 l2 7 M40 9 l-5 6" stroke="${C.mustard}" stroke-width="3" stroke-linecap="round"/>
    <circle cx="16" cy="18" r="2" fill="${C.coral}"/><circle cx="34" cy="17" r="2" fill="${C.green}"/><circle cx="44" cy="19" r="1.8" fill="${C.coral}"/><circle cx="24" cy="15" r="1.6" fill="${C.green}"/>
    <path d="M4 20 h50 l-3 20 h-44 z" fill="${C.cream}" ${O}/>
    <path d="M4 20 q3 3 6.25 0 t6.25 0 t6.25 0 t6.25 0 t6.25 0 t6.25 0 t6.25 0 t6.25 0" stroke="${C.coral}" stroke-width="1.6" fill="none"/>
    <path d="M7 30 h44" stroke="${C.coral}" stroke-width="1.2" stroke-dasharray="3 3"/>`) },

  sidra: { name: 'Sidra y copa', w: 56, h: 78, draw: () => svg(56, 78, `
    <path d="M10 14 h10 v10 c0 6 8 10 8 20 v30 a4 4 0 0 1 -4 4 h-18 a4 4 0 0 1 -4 -4 v-30 c0 -10 8 -14 8 -20 z" fill="${C.green}"/>
    <path d="M9 4 h12 v20 h-12 z" fill="${C.mustard}"/><path d="M9 4 h12" stroke="${C.yellow}" stroke-width="3"/>
    <rect x="4" y="46" width="22" height="18" rx="2" fill="${C.cream}"/><path d="M8 52 h14 M10 57 h10" stroke="${C.coral}" stroke-width="2" stroke-linecap="round"/>
    <path d="M12 30 c-1 6 -3 9 -5 12" stroke="${C.white}" stroke-width="2" stroke-opacity=".6" fill="none" stroke-linecap="round"/>
    <path d="M34 42 h18 l-2 14 a7 7 0 0 1 -14 0 z" fill="${C.sky}" fill-opacity=".6"/><path d="M35 48 h16 l-1.2 8 a7 7 0 0 1 -13.6 0 z" fill="${C.yellow}"/>
    <circle cx="41" cy="52" r="1" fill="${C.white}"/><circle cx="45" cy="55" r=".9" fill="${C.white}"/><circle cx="43" cy="50" r=".7" fill="${C.white}"/>
    <path d="M43 63 v12 M37 76 h12" stroke="${C.sky}" stroke-width="2.4" stroke-linecap="round"/>`) },

  chocolate: { name: 'Chocolatada', w: 48, h: 56, draw: () => svg(48, 56, `
    <path d="M22 26 L 30 2 a4 4 0 0 1 7 3" stroke="${C.white}" stroke-width="4.4" fill="none" stroke-linecap="round"/>
    <path d="M22 26 L 30 2 a4 4 0 0 1 7 3" stroke="${C.coral}" stroke-width="4.4" fill="none" stroke-linecap="butt" stroke-dasharray="3 3.4"/>
    <path d="M6 24 c2 -6 8 -6 10 -3 c2 -5 10 -5 12 0 c3 -3 9 -1 9 3 z" fill="${C.white}" ${O}/>
    <path d="M36 32 h4 a7 7 0 0 1 0 14 h-4" stroke="${C.coral}" stroke-width="4" fill="none"/>
    <path d="M4 24 h34 v22 a10 10 0 0 1 -10 10 h-14 a10 10 0 0 1 -10 -10 z" fill="${C.coral}"/>
    <path d="M14 36 l-3 -3 M14 36 l3 -3 M14 36 v4 M28 36 l-3 -3 M28 36 l3 -3 M28 36 v4" stroke="${C.white}" stroke-width="1.6" stroke-linecap="round"/>
    <circle cx="21" cy="46" r="1.6" fill="${C.white}" ${O}/>`) },
}

export const XMAS_PRICE = { arbolito: 60, papanoel: 80, regalos: 50, vela: 40, reno: 70, boladenieve: 60, medias: 50, jengibre: 30, gato: 70, pandulce: 40, sidra: 50, chocolate: 40 }
