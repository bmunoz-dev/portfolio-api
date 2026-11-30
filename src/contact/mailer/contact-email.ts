import type { ContactNotification } from './mailer.port.js';

/*
 * The notification Bayrol receives for each contact message, in the portfolio's look: dark, one purple accent,
 * the sender's name set large, the message quoted and a reply button. Table layout and inline styles only, so it
 * survives email clients; a plain-text part goes along for clients that don't show HTML.
 * Everything the visitor typed is HTML-escaped before it goes into the markup.
 */

const C = {
  bg: '#0a0a0c',
  panel: '#111114',
  ink: '#ededf0',
  ink2: '#9a9aa0',
  label: '#80808a',
  dim: '#6e6e76',
  rule: '#2a2a30',
  acc: '#9b6bff',
  acc2: '#c9b2ff',
};
const MONO = "'JetBrains Mono','Courier New',Courier,monospace";
const TEXT = 'Inter,Arial,Helvetica,sans-serif';
const DISPLAY = "Anton,Impact,'Arial Narrow Bold',Arial,sans-serif";

const REPLY_SUBJECT = 'Re: tu mensaje en mi portafolio';

export function escapeHtml(s: string): string {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/** "30 nov 2026 · 16:24 (COT)": the time Bayrol reads it in, Bogotá. */
export function formatBogota(at: Date): string {
  const tz = 'America/Bogota';
  const date = new Intl.DateTimeFormat('es-CO', {
    timeZone: tz,
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
    .format(at)
    .replace(/ de /g, ' ');
  const time = new Intl.DateTimeFormat('es-CO', {
    timeZone: tz,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(at);
  return `${date} · ${time} (COT)`;
}

export function renderContactEmail(
  msg: ContactNotification,
  at: Date,
): { html: string; text: string } {
  const name = escapeHtml(msg.name);
  const email = escapeHtml(msg.email);
  const firstName = escapeHtml(
    (msg.name.trim().split(/\s+/)[0] ?? msg.name).toUpperCase(),
  );
  const message = escapeHtml(msg.message).replace(/\r?\n/g, '<br>');
  const when = formatBogota(at);
  const reply = `mailto:${encodeURIComponent(msg.email).replace(/%40/g, '@')}?subject=${encodeURIComponent(REPLY_SUBJECT)}`;

  const row = (k: string, v: string) =>
    `<tr><td style="padding:11px 26px;border-top:1px solid ${C.rule};width:110px;font-family:${MONO};font-size:11px;letter-spacing:2px;color:${C.label};">${k}</td>` +
    `<td style="padding:11px 26px 11px 0;border-top:1px solid ${C.rule};font-family:${TEXT};font-size:14px;color:${C.ink};">${v}</td></tr>`;

  const html = `<!doctype html>
<html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark"><title>Nuevo mensaje · ${name}</title></head>
<body style="margin:0;padding:0;background:${C.bg};">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${C.bg};">
<tr><td align="center" style="padding:24px 12px;">
<table role="presentation" width="600" cellpadding="0" cellspacing="0" style="width:100%;max-width:600px;background:${C.bg};border:1px solid ${C.rule};">
  <tr><td style="padding:18px 26px;border-bottom:1px solid ${C.rule};">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
      <td style="font-family:${MONO};font-size:12px;letter-spacing:2px;color:${C.ink2};">BM® STUDIO · CONTACTO</td>
      <td align="right" style="font-family:${MONO};font-size:12px;letter-spacing:2px;color:${C.acc2};">● NUEVO MENSAJE</td>
    </tr></table>
  </td></tr>
  <tr><td style="padding:26px 26px 4px;font-family:${DISPLAY};font-size:46px;line-height:1.05;text-transform:uppercase;color:${C.ink};">${name}<span style="color:${C.acc};">.</span></td></tr>
  <tr><td style="padding:0 26px 20px;font-family:${TEXT};font-size:14px;color:${C.ink2};">te escribió desde el formulario del portafolio</td></tr>
  <tr><td style="padding:0;">
    <table role="presentation" width="100%" cellpadding="0" cellspacing="0">
      ${row('CORREO', `<a href="mailto:${email}" style="color:${C.ink};text-decoration:none;">${email}</a>`)}
      ${row('FECHA', when)}
    </table>
  </td></tr>
  <tr><td style="padding:22px 26px;border-top:1px solid ${C.rule};">
    <div style="padding:16px 18px;border-left:3px solid ${C.acc};background:${C.panel};font-family:${TEXT};font-size:15px;line-height:1.6;color:${C.ink};">${message}</div>
  </td></tr>
  <tr><td style="padding:0 26px 26px;">
    <a href="${reply}" style="display:inline-block;background:${C.acc};color:${C.bg};font-family:${MONO};font-weight:bold;font-size:13px;letter-spacing:2px;text-decoration:none;padding:13px 22px;">RESPONDER A ${firstName} →</a>
  </td></tr>
  <tr><td style="padding:14px 26px;border-top:1px solid ${C.rule};font-family:${MONO};font-size:11px;letter-spacing:2px;color:${C.dim};">ENVIADO POR LA API DEL PORTAFOLIO · POST /contact</td></tr>
</table>
</td></tr></table>
</body></html>`;

  const text = `Nuevo mensaje en el portafolio

${msg.name} <${msg.email}>
${when}

${msg.message}

Responde a este correo para escribirle directamente.`;

  return { html, text };
}
