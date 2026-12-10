// Mail que le llega al comercio cuando completa el formulario de appteca.com.ar/comercios.
// Lo usa api/contacto.js (?tipo=comercio). Vercel no publica como ruta los archivos de /api que empiezan con _.
// La marca va siempre como logo (imagen), nunca escrita: en los mails la tipografía Instrument Serif no siempre carga.
// Vista previa: mail/mail-comercio.html
const esc = (s) => String(s || '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
const LOGO = 'https://appteca.com.ar/mail/teca-logo-t.png' // fondo transparente, sirve sobre lima y sobre blanco

export const ASUNTO_COMERCIO = 'Recibimos tu solicitud'

export function mailComercio({ nombre, comercio }) {
  const primer = String(nombre || '').trim().split(/\s+/)[0]
  const hola = primer ? `¡Hola, ${esc(primer)}!` : '¡Hola!'
  const f = "'Bricolage Grotesque','Helvetica Neue',Helvetica,Arial,sans-serif"
  const paso = (n, t, d) => `<tr><td style="padding:0 0 14px 0;"><table role="presentation" cellpadding="0" cellspacing="0"><tr>
<td valign="top" style="width:30px;"><div style="width:26px;height:26px;border-radius:13px;background:#E6F04A;border:1.5px solid #141210;font-family:${f};font-weight:800;font-size:13px;line-height:26px;text-align:center;color:#141210;">${n}</div></td>
<td style="padding-left:12px;font-family:${f};color:#141210;"><div style="font-size:16px;font-weight:800;line-height:1.25;">${t}</div><div style="font-size:14px;font-weight:300;line-height:1.4;margin-top:2px;">${d}</div></td>
</tr></table></td></tr>`
  return `<!DOCTYPE html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="color-scheme" content="light only"><meta name="supported-color-schemes" content="light only">
<title>${ASUNTO_COMERCIO}</title>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@300;800&display=swap" rel="stylesheet">
<style>body{margin:0;padding:0;-webkit-text-size-adjust:100%;}a{color:inherit;}
@media only screen and (max-width:540px){.wrap{width:100%!important;}.px{padding-left:24px!important;padding-right:24px!important;}.h1{font-size:40px!important;}}</style>
</head>
<body style="margin:0;padding:0;background:#FFFFFF;">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:#FFFFFF;">Recibimos los datos de ${esc(comercio)}. Nos vamos a poner en contacto en los próximos días.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FFFFFF;"><tr><td align="center">
<table role="presentation" class="wrap" width="560" cellpadding="0" cellspacing="0" style="width:560px;max-width:100%;background:#FFFFFF;">

<tr><td style="background:#E6F04A;border-radius:0 0 28px 28px;padding:30px 48px 40px 48px;" class="px">
<img src="${LOGO}" width="66" alt="teca" style="display:block;border:0;width:66px;height:auto;">
<div style="font-family:${f};font-size:15px;font-weight:300;color:#141210;margin-top:30px;">${hola}</div>
<div class="h1" style="font-family:${f};font-size:50px;font-weight:800;line-height:.95;letter-spacing:-2px;color:#141210;margin-top:8px;">Recibimos tu solicitud.</div>
<div style="display:inline-block;margin-top:18px;background:#141210;color:#E6F04A;font-family:${f};font-weight:800;font-size:12px;letter-spacing:1.5px;text-transform:uppercase;padding:7px 12px;border-radius:99px;">Comercio fundador</div>
</td></tr>

<tr><td class="px" style="padding:30px 48px 0 48px;font-family:${f};font-size:17px;font-weight:300;line-height:1.45;color:#141210;">Gracias por querer sumar <b style="font-weight:800;">${esc(comercio)}</b> desde el principio.</td></tr>

<tr><td class="px" style="padding:22px 48px 0 48px;">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#E3EDFB;border-radius:18px;"><tr><td style="padding:20px 22px 8px 22px;">
<div style="font-family:${f};font-size:10px;font-weight:300;letter-spacing:2px;text-transform:uppercase;color:#4F4C47;margin-bottom:14px;">Cómo sigue</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0">
${paso(1, 'Nos ponemos en contacto', 'En los próximos días, para conocerte y armar todo juntos.')}
${paso(2, 'Armamos tu beneficio juntos', 'Qué ofrecés, qué días y cuántos canjes por mes.')}
${paso(3, 'Arranca tu primer mes de publicidad', 'Sin cargo, en el espacio que elijas.')}
</table>
</td></tr></table></td></tr>

<tr><td class="px" align="left" style="padding:26px 48px 0 48px;">
<div style="font-family:${f};font-size:15px;font-weight:300;line-height:1.45;color:#141210;margin-bottom:14px;">Mientras tanto, creá tu cuenta con este mismo mail y conocé la app como la van a usar tus clientes.</div>
<a href="https://www.appteca.com.ar/?entrar" style="display:inline-block;background:#141210;color:#E6F04A;text-decoration:none;font-family:${f};font-weight:800;font-size:16px;line-height:1;padding:16px 28px;border-radius:99px;">Crear mi cuenta</a>
</td></tr>

<tr><td class="px" style="padding:40px 48px 0 48px;"><div style="border-top:2px solid #141210;font-size:0;line-height:0;">&nbsp;</div></td></tr>
<tr><td class="px" style="padding:22px 48px 0 48px;line-height:0;font-size:0;"><img src="${LOGO}" width="66" alt="teca" style="display:block;border:0;width:66px;height:auto;"></td></tr>
<tr><td class="px" style="padding:16px 48px 40px 48px;font-family:${f};font-size:12.5px;font-weight:300;line-height:1.6;color:#6B6B6B;">Te llega porque completaste el formulario de comercios. Si tenés alguna duda, respondé este mail.<br>Hecho en Buenos Aires &nbsp;<a href="https://appteca.com.ar/privacidad" style="color:#141210;">Privacidad</a></td></tr>

</table></td></tr></table></body></html>`
}
