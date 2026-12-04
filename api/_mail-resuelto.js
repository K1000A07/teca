// Mail que le llega a la persona cuando su mensaje de "Escribinos" se marca como resuelto
// (solo si en el panel se tilda "Avisarle por mail"). Lo usa api/contacto.js (?tipo=resuelto).
// Vercel no publica como ruta los archivos de /api que empiezan con _.
// La palabra teca va siempre en Instrument Serif itálica
const T = (size) => `<span style="font-family:'Instrument Serif',Georgia,serif;font-style:italic;font-weight:400;letter-spacing:0;${size ? `font-size:${size};` : ''}">teca</span>`
const conTeca = (txt, size) => esc(txt).replace(/\bteca\b/g, T(size))
const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))

export const TITULO = { idea: 'Tu idea ya está en teca', error: 'Ya lo arreglamos', otra: 'Ya está resuelto' }

export function asunto(motivo) {
  return { idea: 'Tu idea ya está en teca', error: 'Arreglamos lo que nos contaste', otra: 'Resolvimos lo que nos contaste' }[motivo] || 'Resolvimos lo que nos contaste'
}

export function mailResuelto({ nombre, motivo, mensaje }) {
  const hola = nombre ? `¡Hola, ${esc(nombre)}!` : '¡Hola!'
  const corto = String(mensaje || '').length > 220 ? String(mensaje).slice(0, 217).trimEnd() + '…' : String(mensaje || '')
  const f = "'Bricolage Grotesque','Helvetica Neue',Helvetica,Arial,sans-serif"
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">
<title>${esc(TITULO[motivo] || TITULO.otra)}</title>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@300;800&family=Instrument+Serif:ital@1&display=swap" rel="stylesheet">
<style>body{margin:0;padding:0;-webkit-text-size-adjust:100%;}a{color:inherit;}
@media only screen and (max-width:540px){.wrap{width:100%!important;}.px{padding-left:24px!important;padding-right:24px!important;}.h1{font-size:36px!important;}}</style>
</head>
<body style="margin:0;padding:0;background:#FFFFFF;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#FFFFFF;">Gracias por escribirnos: lo que nos contaste ya está resuelto.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFFFF;"><tr><td align="center">
<table role="presentation" class="wrap" width="560" cellpadding="0" cellspacing="0" style="width:560px;max-width:100%;background:#FFFFFF;">

<tr><td style="background:#E6F04A;border-radius:0 0 28px 28px;padding:40px 48px 38px 48px;" class="px">
<div style="font-family:${f};font-size:15px;font-weight:300;color:#141210;">${hola}</div>
<div class="h1" style="font-family:${f};font-size:44px;font-weight:800;line-height:.98;letter-spacing:-1.8px;color:#141210;margin-top:10px;">${conTeca(TITULO[motivo] || TITULO.otra, '1.08em')}</div>
</td></tr>

<tr><td class="px" style="padding:30px 48px 0 48px;font-family:${f};font-size:17px;font-weight:300;line-height:1.45;color:#141210;">Gracias por escribirnos. Con mensajes como el tuyo, ${T('1.12em')} se hace cada vez más linda.</td></tr>

<tr><td class="px" style="padding:22px 48px 0 48px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#E3EDFB;border-radius:18px;"><tr><td style="padding:16px 20px 18px 20px;font-family:${f};">
<div style="font-size:10px;font-weight:300;letter-spacing:2px;text-transform:uppercase;color:#6B6B6B;">Tu mensaje</div>
<div style="font-size:15px;font-weight:300;line-height:1.45;color:#141210;margin-top:6px;white-space:pre-wrap;">${esc(corto)}</div>
</td></tr></table></td></tr>

<tr><td class="px" align="left" style="padding:26px 48px 0 48px;">
<a href="https://appteca.com.ar/app" style="display:inline-block;background:#141210;color:#E6F04A;text-decoration:none;font-family:${f};font-weight:800;font-size:16px;line-height:1;padding:16px 28px;border-radius:99px;">Abrir ${T("1.12em")}</a>
</td></tr>

<tr><td class="px" style="padding:40px 48px 0 48px;"><div style="border-top:2px solid #141210;font-size:0;line-height:0;">&nbsp;</div></td></tr>
<tr><td class="px" style="padding:22px 48px 0 48px;line-height:0;font-size:0;"><img src="https://appteca.com.ar/mail/teca-logo.png" width="84" alt="teca" style="display:block;border:0;width:84px;height:auto;"></td></tr>
<tr><td class="px" style="padding:16px 48px 40px 48px;font-family:${f};font-size:12.5px;font-weight:300;line-height:1.6;color:#6B6B6B;">Te llega porque nos escribiste desde ${T()}. Si querés contarnos algo más, respondé este mail.<br>Hecho en Buenos Aires &nbsp;<a href="https://appteca.com.ar/privacidad" style="color:#141210;">Privacidad</a></td></tr>

</table></td></tr></table></body></html>`
}
