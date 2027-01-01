/**
 * @typedef {{ title: string, description: string, greeting?: string, details?: [string, string][], language?: 'nl' | 'en' | 'fr' | 'de',
 * code?: { label: string, value: string }, action?: { label: string, href: string, secondary?: boolean },
 * extraLink?: { label: string, href: string }, footnote?: string }} EmailLayout
 */

/** @param {string} value */
function escape(value) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

/** @param {EmailLayout} message */
export function renderMailLayout({ title, description, greeting, details = [], code, action, extraLink, footnote, language = 'nl' }) {
  const fallbackCopy = {
    nl: ['Werkt de knop niet?', 'Open de link in je browser'],
    en: ['Does the button not work?', 'Open the link in your browser'],
    fr: ['Le bouton ne fonctionne pas ?', 'Ouvrez le lien dans votre navigateur'],
    de: ['Funktioniert die Schaltfläche nicht?', 'Öffnen Sie den Link im Browser'],
  }
  const locale = Object.hasOwn(fallbackCopy, language) ? language : 'nl'
  const [linkHelp, linkLabel] = fallbackCopy[locale]
  const paragraph = (/** @type {string} */ value, /** @type {string} */ margin) =>
    `<p style="margin:${margin};font-size:16px;line-height:25px;overflow-wrap:anywhere;">${escape(value)}</p>`
  const intro = [greeting && paragraph(greeting, '0 0 8px'), paragraph(description, '0')]
    .filter(Boolean).join('\n          ')

  const info = details.length ? `
    <table class="email-panel" role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;margin:24px 0 0;background-color:#1a1918;border:1px solid #39332e;border-radius:8px;">
      ${details.map(([label, value], index) => `<tr><td class="email-row" style="padding:12px 16px;${index ? 'border-top:1px solid #39332e;' : ''}">
        <p class="email-muted" style="margin:0 0 2px;color:#b8afa6;font-size:13px;line-height:18px;">${escape(label)}</p>
        <p style="margin:0;font-size:16px;font-weight:600;line-height:23px;white-space:pre-line;overflow-wrap:anywhere;word-break:break-word;">${escape(value)}</p>
      </td></tr>`).join('')}
    </table>` : ''

  const digits = code && /^\d{6}$/.test(code.value) ? [...code.value].map(digit =>
    `<span class="email-digit" style="display:inline-block;width:29px;height:40px;margin-right:3px;box-sizing:border-box;border:1px solid #574c40;border-radius:5px;text-align:center;line-height:38px;">${digit}</span>`
  ).join('') : ''
  const verification = code ? `
    <table class="email-panel" role="presentation" width="100%" cellspacing="0" cellpadding="0" style="width:100%;margin:24px 0 0;background-color:#1a1918;border:1px solid #39332e;border-radius:8px;">
      <tr><td style="padding:17px 18px;">
        <p class="email-muted" style="margin:0 0 6px;color:#b8afa6;font-size:13px;line-height:18px;">${escape(code.label)}</p>
        <p class="email-accent" style="margin:0;color:#e7c8a4;font-family:Consolas,'Courier New',monospace;font-size:${digits ? '23px' : '30px'};font-weight:bold;line-height:40px;white-space:nowrap;">${digits || escape(code.value)}</p>
      </td></tr>
    </table>` : ''

  const button = action ? `
    <table role="presentation" cellspacing="0" cellpadding="0" style="margin:24px 0 0;">
      <tr><td class="${action.secondary ? 'email-secondary' : 'email-button'}" style="${action.secondary ? 'border:1px solid #78634f;' : 'background-color:#e7c8a4;'}border-radius:6px;">
        <a href="${escape(action.href)}" style="display:inline-block;padding:11px 17px;mso-padding-alt:0;font-size:15px;line-height:22px;font-weight:bold;text-decoration:none;color:${action.secondary ? '#e7c8a4' : '#21170f'};border-radius:6px;">
          <!--[if mso]><i style="letter-spacing:17px;mso-font-width:-100%;mso-text-raise:16pt" hidden>&nbsp;</i><![endif]--><span style="mso-text-raise:8pt">${escape(action.label)}</span><!--[if mso]><i style="letter-spacing:17px;mso-font-width:-100%" hidden>&nbsp;</i><![endif]-->
        </a>
      </td></tr>
    </table>` : ''

  const note = footnote ? `<p style="margin:0;font-size:13px;line-height:20px;">${escape(footnote)}</p>` : ''
  const extra = extraLink ? `<p style="margin:16px 0 0;font-size:15px;line-height:22px;"><a class="email-accent" style="color:#e7c8a4;text-decoration:underline;" href="${escape(extraLink.href)}">${escape(extraLink.label)}</a></p>` : ''
  const fallback = action ? `<p style="margin:${footnote ? '10px' : '0'} 0 0;font-size:13px;line-height:20px;">
        ${linkHelp} <a class="email-accent" style="color:#e7c8a4;text-decoration:underline;" href="${escape(action.href)}">${linkLabel}</a>.
      </p>` : ''
  const footer = note || fallback ? `
    <div class="email-footer email-muted" style="margin:30px 0 0;padding:16px 0 0;border-top:1px solid #39332e;color:#b8afa6;">
      ${[note, fallback].filter(Boolean).join('\n      ')}
    </div>` : ''

  return `<!doctype html>
<html lang="${locale}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="color-scheme" content="dark light">
  <meta name="supported-color-schemes" content="dark light">
  <title>${escape(title)}</title>
  <style>
    :root { color-scheme: dark light; supported-color-schemes: dark light; }
    @media (max-width: 480px) {
      .email-wrap { padding: 28px 20px 36px !important; }
      .email-title { font-size: 24px !important; line-height: 30px !important; }
    }
    @media (prefers-color-scheme: light) {
      .email-bg { background-color: #f5f2ee !important; }
      .email-copy { color: #272019 !important; }
      .email-muted { color: #66594e !important; }
      .email-panel { background-color: #fffdfa !important; }
      .email-panel, .email-row, .email-footer { border-color: #dfd6cc !important; }
      .email-digit { border-color: #bea894 !important; }
      .email-accent, .email-secondary a { color: #764822 !important; }
      .email-secondary { border-color: #bea894 !important; }
      .email-button { background-color: #764822 !important; }
      .email-button a { color: #fffdfa !important; }
    }
  </style>
</head>
<body class="email-bg" style="margin:0;padding:0;background-color:#111110;">
  <div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all;" aria-hidden="true">${escape(description)}</div>
  <table class="email-bg" role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background-color:#111110;">
    <tr><td class="email-wrap" align="center" style="padding:42px 28px 48px;">
      <!--[if mso]><table role="presentation" width="540" cellspacing="0" cellpadding="0"><tr><td><![endif]-->
      <table class="email-copy" role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;width:100%;color:#f6f3ee;font-family:Arial,Helvetica,sans-serif;">
        <tr><td align="left" style="padding:0 0 29px;font-family:'Arial Narrow',Arial,sans-serif;font-size:23px;font-weight:900;letter-spacing:-0.8px;line-height:26px;">BARBR<span class="email-accent" style="color:#e7c8a4;">.</span></td></tr>
        <tr><td align="left">
          <h1 class="email-title" style="margin:0 0 13px;font-size:29px;font-weight:700;line-height:35px;letter-spacing:-0.45px;overflow-wrap:anywhere;">${escape(title)}</h1>
          ${intro}${verification}${info}${button}${extra}${footer}
        </td></tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td></tr>
  </table>
</body>
</html>`
}
