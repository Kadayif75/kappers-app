import 'server-only'
import { resolveMx } from 'node:dns/promises'
import { randomUUID } from 'node:crypto'
import { Resend } from 'resend'

export function isEmail(value: unknown): value is string {
  return typeof value === 'string' && value.length <= 254 &&
    /^[a-z0-9._%+'-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(value)
}

function localStack() {
  return process.env.NEXT_PUBLIC_SUPABASE_URL === 'http://127.0.0.1:54321'
}

export function mailConfig() {
  const local = localStack()
  const origin = process.env.NEXT_PUBLIC_BASE_URL?.trim() || (local ? 'http://127.0.0.1:3000' : '')
  if (!URL.canParse(origin)) return null
  const url = new URL(origin)
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/') return null
  const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)
  if (local) {
    // Never pass test data to Resend, even if a key is set in .env.local.
    if (!loopback || url.protocol !== 'http:') return null
    return { mode: 'mailpit', origin: url.origin } as const
  }
  if (loopback ? process.env.NODE_ENV !== 'development' || url.protocol !== 'http:' : url.protocol !== 'https:') return null
  const key = process.env.RESEND_API_KEY?.trim()
  const from = process.env.RESEND_FROM_EMAIL?.trim()
  if (!key || !from || /[\r\n]/.test(from) || !isEmail(from.match(/^[^<>]*<([^<>]+)>$/)?.[1] ?? from)) return null
  return { mode: 'resend', origin: url.origin, from, key } as const
}

export async function canReceiveEmail(email: string) {
  if (!isEmail(email)) return false
  if (localStack()) return true
  try {
    return (await resolveMx(email.split('@')[1])).some(record => Boolean(record.exchange))
  } catch {
    return false
  }
}

export type Message = {
  to: string
  subject: string
  title: string
  description: string
  details?: [string, string][]
  action?: { label: string; path: string }
  footnote?: string
}

function escape(value: string) {
  return value.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;')
}

function render(message: Message, origin: string) {
  const { to, title, description, details = [], action, footnote } = message
  if (!isEmail(to)) throw new Error('Ongeldig e-mailadres')
  const link = action && new URL(action.path, origin)
  if (link && link.origin !== origin) throw new Error('Ongeldige link')
  const subject = message.subject.replace(/[\r\n]+/g, ' ').trim()
  const text = [
    title, description, ...details.map(([label, value]) => label + ' — ' + value),
    action && link && action.label + ' ' + link.href, footnote,
  ].filter(Boolean).join('\n\n')
  const html = `<!doctype html><html lang="nl"><body style="margin:0;background:#f5f5f5;color:#111;font:16px/1.5 Arial,sans-serif">
    <div style="max-width:520px;margin:24px auto;padding:32px;background:#fff;border-radius:12px">
      <h1 style="font-size:23px;margin:0 0 16px">${escape(title)}</h1>
      <p>${escape(description)}</p>
      ${details.length ? `<table role="presentation" width="100%" style="border-collapse:collapse;font:15px/1.5 Arial,sans-serif">
        ${details.map(([label, value]) => `<tr>
          <td style="padding:10px 12px 10px 0;border-top:1px solid #eee;color:#555;vertical-align:top">${escape(label)}</td>
          <td style="padding:10px 0;border-top:1px solid #eee;word-break:break-word"><strong>${escape(value)}</strong></td>
        </tr>`).join('')}
      </table>` : ''}
      ${action && link ? `<p style="margin:24px 0"><a style="display:inline-block;background:#d0df35;color:#111;text-decoration:none;padding:12px 20px;border-radius:6px;font-weight:bold" href="${escape(link.href)}">${escape(action.label)}</a></p>
      <p style="font-size:12px;word-break:break-all">Werkt de knop niet? Open deze link in je browser.<br>${escape(link.href)}</p>` : ''}
      ${footnote ? `<p style="font-size:13px;color:#555">${escape(footnote)}</p>` : ''}
    </div></body></html>`
  return { to, subject, text, html }
}

// Separate envelopes keep addresses and personal links private even for group invitations.
export async function sendMail(message: Message | Message[], idempotencyKey: string = randomUUID()): Promise<boolean> {
  const config = mailConfig()
  if (!config) return false
  try {
    const mails = (Array.isArray(message) ? message : [message]).map(item => render(item, config.origin))
    if (!mails.length) return true
    if (config.mode === 'mailpit') {
      const results = await Promise.all(mails.map(mail => fetch('http://127.0.0.1:54324/api/v1/send', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        signal: AbortSignal.timeout(5000), redirect: 'error',
        body: JSON.stringify({
          From: { Email: 'no-reply@kappers.test', Name: 'Kappers' }, To: [{ Email: mail.to }],
          Subject: mail.subject, HTML: mail.html, Text: mail.text,
        }),
      })))
      return results.every(result => result.ok)
    }
    const resend = new Resend(config.key)
    const payload = mails.map(mail => ({ ...mail, from: config.from }))
    const options = { idempotencyKey, signal: AbortSignal.timeout(8000) }
    const result = payload.length === 1
      ? await resend.emails.send(payload[0], options)
      : await resend.batch.send(payload, options)
    if (result.error) {
      console.error('Resend kon het bericht niet accepteren.', result.error.name, result.error.statusCode)
      return false
    }
    return true
  } catch {
    // Never log addresses, codes, invitation tokens or cancellation links.
    console.error('E-mail verzenden is mislukt.')
    return false
  }
}

export function invitationMessage(invite: { name: string; email: string; token: string }, salonName: string): Message {
  return {
    to: invite.email, subject: `Uitnodiging voor ${salonName}`,
    title: `Hallo ${invite.name},`,
    description: `${salonName} heeft je uitgenodigd om als medewerker de agenda te gebruiken. Accepteer de uitnodiging om je profiel te activeren.`,
    action: { label: 'Uitnodiging accepteren', path: '/invite#token=' + encodeURIComponent(invite.token) },
    footnote: 'Deze persoonlijke link is alleen voor jou. Je kunt deze mail negeren als je de salon niet kent.',
  }
}
