// Mail / página del reporte de un desafío (lo usan api/desafio-reporte.js y el panel › Publicidad › Estadísticas)
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]))
const num = (n, d = 0) => Number(n || 0).toLocaleString('es-AR', { maximumFractionDigits: d, minimumFractionDigits: d })
const pct = (a, b) => (b ? Math.round((a / b) * 100) : 0)
const dif = (a, b) => (!b ? (a ? 'sin datos del período anterior para comparar' : 'igual que antes') : `${a >= b ? '+' : ''}${Math.round(((a - b) / b) * 100)}% contra los días anteriores`)
const fecha = (iso) => new Date(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'long', timeZone: 'America/Argentina/Buenos_Aires' })
const dia = (d) => new Date(d + 'T12:00:00-03:00').toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', timeZone: 'America/Argentina/Buenos_Aires' })

export function reporteHtml(s) {
  const dd = s.dias_dist || {}
  const dos = (dd['2'] || 0) + (dd['3'] || 0) + (dd['4'] || 0)
  const todos = dd['4'] || 0
  const kpi = (n, l, bg) => `<td style="padding:6px"><div style="border:1.5px solid #141210;border-radius:14px;padding:12px 14px;background:${bg || '#fff'}"><div style="font-weight:800;font-size:26px;letter-spacing:-.03em">${n}</div><div style="font-size:10px;letter-spacing:.14em;text-transform:uppercase;margin-top:4px">${l}</div></div></td>`
  const fila = (l, v, sub) => `<tr><td style="padding:7px 0;border-bottom:1px solid #E6E2DA;font-size:14px">${l}${sub ? `<div style="font-size:12px;color:#666">${sub}</div>` : ''}</td><td style="padding:7px 0;border-bottom:1px solid #E6E2DA;font-size:15px;font-weight:800;text-align:right;white-space:nowrap">${v}</td></tr>`
  const h2 = (t) => `<h2 style="font-size:17px;font-weight:800;letter-spacing:-.02em;margin:26px 0 6px">${t}</h2>`
  const embudoBase = s.vio_algo || s.anotados
  // Lectura según los objetivos: retener a quienes ya están y atraer gente nueva
  const lect = []
  lect.push(`<b>Retener.</b> De ${num(s.anotados)} ${s.anotados === 1 ? 'persona anotada' : 'personas anotadas'}, ${num(dos)} entraron 2 días o más (${pct(dos, s.anotados)}%) y ${num(todos)} entraron los 4 días (${pct(todos, s.anotados)}%). Cargaron algo ${num(s.activos_periodo)} personas durante el desafío (${dif(s.activos_periodo, s.activos_antes)}).${s.recuperados ? ` ${num(s.recuperados)} ${s.recuperados === 1 ? 'participante volvió' : 'participantes volvieron'} a cargar después de no haber cargado nada en los días anteriores.` : ''}`)
  lect.push(`<b>Atraer.</b> Se crearon ${num(s.cuentas_nuevas)} cuentas nuevas en el período (${dif(s.cuentas_nuevas, s.cuentas_nuevas_antes)}). ${num(s.nuevas_por_participantes)} llegaron con el link de alguien que participaba, y ${num(s.invitaron)} ${s.invitaron === 1 ? 'participante sumó' : 'participantes sumaron'} a alguien (${pct(s.invitaron, s.anotados)}%).`)
  const ideas = []
  if (s.anotados && pct(s.completaron, s.anotados) < 25) ideas.push('Pocas personas llegaron al 100%: la próxima puede tener tareas más cortas o un premio intermedio.')
  if (s.anotados && pct(s.invitaron, s.anotados) < 20) ideas.push('Sumar a alguien fue la tarea menos hecha: conviene recordarla con un aviso a mitad del desafío.')
  if (s.anotados && pct(dos, s.anotados) < 50) ideas.push('Menos de la mitad volvió un segundo día: un aviso cada mañana del desafío puede ayudar a que vuelvan.')
  if (embudoBase && pct(s.anotados, embudoBase) < 30) ideas.push('Mucha gente lo vio y no se anotó: probar otro texto o banner en la ventana.')
  if (s.quien_lo_ve === 'yo') ideas.push('Ojo: el desafío estaba visible solo para la cuenta fundadora, así que estos números son de prueba.')

  return `<div style="font-family:Arial,Helvetica,sans-serif;color:#141210;max-width:620px;margin:0 auto">
  <div style="border-bottom:1.5px solid #141210;padding-bottom:10px"><span style="font-family:Georgia,serif;font-style:italic;font-size:28px">teca</span> <span style="font-size:12px;color:#666">· reporte de desafío</span></div>
  <h1 style="font-size:26px;font-weight:800;letter-spacing:-.03em;margin:16px 0 2px">${esc(s.titulo)}</h1>
  <div style="font-size:13px;color:#666">Del ${fecha(s.empieza)} al ${fecha(new Date(new Date(s.termina) - 1000))} · medido como aviso pautado</div>
  <table style="width:100%;border-collapse:collapse;margin-top:14px"><tr>${kpi(num(s.anotados), 'Anotados', '#E6F04A')}${kpi(num(s.completaron), 'Completaron', '#A9C6F2')}${kpi(pct(dos, s.anotados) + '%', 'Volvieron 2+ días')}</tr>
  <tr>${kpi(num(s.cuentas_nuevas), 'Cuentas nuevas')}${kpi(num(s.titulos_total), 'Títulos cargados')}${kpi(num(s.tecoins), 'Tecoins dados')}</tr></table>
  ${h2('Qué dicen los números')}
  ${lect.map((p) => `<p style="font-size:14px;line-height:1.5;margin:8px 0">${p}</p>`).join('')}
  ${ideas.length ? `<div style="background:#E3EDFB;border-radius:14px;padding:12px 16px;margin-top:12px">${ideas.map((t) => `<p style="font-size:13.5px;line-height:1.45;margin:6px 0">· ${t}</p>`).join('')}</div>` : ''}
  ${h2('Embudo')}
  <table style="width:100%;border-collapse:collapse">
    ${fila('Vieron la ventana o la tarjeta', num(s.vio_algo), `${num(s.vistas)} vistas en total · ventana ${num(s.vio_ventana)} · tarjeta ${num(s.vio_tarjeta)}`)}
    ${fila('Tocaron la tarjeta', num(s.toco_tarjeta), s.vio_tarjeta ? `${pct(s.toco_tarjeta, s.vio_tarjeta)}% de quienes la vieron` : '')}
    ${fila('Se anotaron', num(s.anotados), embudoBase ? `${pct(s.anotados, embudoBase)}% de quienes lo vieron` : '')}
    ${fila('Completaron', num(s.completaron), `${pct(s.completaron, s.anotados)}% de los anotados`)}
  </table>
  ${h2('Retención')}
  <table style="width:100%;border-collapse:collapse">
    ${(s.entraron_por_dia || []).map((x) => fila(`Entraron el ${dia(x.d)}`, num(x.n), `${pct(x.n, s.anotados)}% de los anotados`)).join('')}
    ${fila('Personas que cargaron algo', num(s.activos_periodo), dif(s.activos_periodo, s.activos_antes))}
    ${fila('Participantes que volvieron a cargar', num(s.recuperados), 'no habían cargado nada en los días anteriores')}
  </table>
  ${h2('Atracción')}
  <table style="width:100%;border-collapse:collapse">
    ${fila('Cuentas nuevas en el período', num(s.cuentas_nuevas), dif(s.cuentas_nuevas, s.cuentas_nuevas_antes))}
    ${fila('Llegaron con el link de un participante', num(s.nuevas_por_participantes))}
    ${fila('Participantes que sumaron a alguien', num(s.invitaron), `${pct(s.invitaron, s.anotados)}% de los anotados`)}
  </table>
  ${h2('Títulos')}
  <table style="width:100%;border-collapse:collapse">
    ${fila('Cargados en toda la app', num(s.titulos_total), dif(s.titulos_total, s.titulos_antes) + ' · sin contar importados')}
    ${fila('Cargados por participantes', num(s.titulos_participantes), `${pct(s.titulos_participantes, s.titulos_total)}% del total`)}
  </table>
  <p style="font-size:12px;color:#666;margin-top:22px">"Los días anteriores" son la misma cantidad de días justo antes de que empezara el desafío. Todo en totales, sin datos personales. También está en Panel › Publicidad › Estadísticas.</p>
  <div style="margin-top:18px;background:#E6F04A;border-top:1.5px solid #141210;padding:8px 12px;font-size:11px"><span style="font-family:Georgia,serif;font-style:italic;font-size:15px">teca</span>™ · appteca.com.ar</div>
</div>`
}

