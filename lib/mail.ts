import 'server-only'
import { recordOperationHealth, reportOperationFailure } from './operationalLog'
import { randomUUID } from 'node:crypto'
import { Resend } from 'resend'
import { isEmail } from './emailValidation'
import { renderMailLayout } from './mailLayout.mjs'
import type { Language } from './language'
export { isEmail, canReceiveEmail } from './emailValidation'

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

export type Message = {
  language?: Language
  to: string
  subject: string
  title: string
  description: string
  greeting?: string
  details?: [string, string][]
  code?: { label: string; value: string }
  action?: { label: string; secondary?: boolean } & ({ path: string } | { stripeCheckoutUrl: string })
  extraLink?: { label: string; path: string }
  footnote?: string
}

function render(message: Message, origin: string) {
  const { to, title, description, greeting, details = [], code, action, extraLink, footnote } = message
  if (!isEmail(to)) throw new Error('Ongeldig e-mailadres')
  const stripeCheckout = action && 'stripeCheckoutUrl' in action ? action.stripeCheckoutUrl : undefined
  const link = action && new URL('stripeCheckoutUrl' in action ? action.stripeCheckoutUrl : action.path, origin)
  const additional = extraLink && new URL(extraLink.path, origin)
  if (additional && (additional.origin !== origin || additional.username || additional.password)) throw new Error('Ongeldige link')
  if (link && (stripeCheckout
    ? link.origin !== 'https://checkout.stripe.com' || Boolean(link.username || link.password) || !link.pathname.startsWith('/c/pay/')
    : link.origin !== origin)) throw new Error('Ongeldige link')
  const subject = message.subject.replace(/[\r\n]+/g, ' ').trim()
  const text = [
    title, greeting, description, code && `${code.label} — ${code.value}`,
    ...details.map(([label, value]) => label + ' — ' + value),
    action && link && action.label + ' ' + link.href, extraLink && additional && extraLink.label + ' ' + additional.href, footnote,
  ].filter(Boolean).join('\n\n')
  const html = renderMailLayout({ title, description, greeting, details, code, footnote, language: message.language,
    action: action && link ? { label: action.label, href: link.href, secondary: action.secondary } : undefined,
    extraLink: extraLink && additional ? { label: extraLink.label, href: additional.href } : undefined,
  })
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
          From: { Email: 'no-reply@kappers.test', Name: 'BARBR' }, To: [{ Email: mail.to }],
          Subject: mail.subject, HTML: mail.html, Text: mail.text,
        }),
      })))
      const accepted = results.every(result => result.ok)
      await recordOperationHealth('mail', accepted)
      return accepted
    }
    const resend = new Resend(config.key)
    const payload = mails.map(mail => ({ ...mail, from: config.from }))
    const options = { idempotencyKey, signal: AbortSignal.timeout(8000) }
    const result = payload.length === 1
      ? await resend.emails.send(payload[0], options)
      : await resend.batch.send(payload, options)
    if (result.error) {
      reportOperationFailure('mail.provider', { status: result.error.statusCode })
      await recordOperationHealth('mail', false)
      return false
    }
    await recordOperationHealth('mail', true)
    return true
  } catch {
    // Never log addresses, codes, invitation tokens or cancellation links.
    reportOperationFailure('mail.send')
    await recordOperationHealth('mail', false)
    return false
  }
}

export function invitationMessage(invite: { name: string; email: string; token: string }, salonName: string): Message {
  return {
    to: invite.email, subject: `Uitnodiging voor ${salonName}`,
    title: `Uitnodiging voor ${salonName}`, greeting: `Hallo ${invite.name},`,
    description: `${salonName} heeft je uitgenodigd om als medewerker de agenda te gebruiken. Accepteer de uitnodiging om je profiel te activeren.`,
    action: { label: 'Uitnodiging accepteren', path: '/invite#token=' + encodeURIComponent(invite.token) },
    footnote: 'Deze persoonlijke link is alleen voor jou. Je kunt deze mail negeren als je de salon niet kent.',
  }
}
