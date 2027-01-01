import 'server-only'
import type Stripe from 'stripe'
import { stripeClient, type platformStripeConfig } from './stripeBilling'

type Config = NonNullable<ReturnType<typeof platformStripeConfig>>

function stripeId(value?: string | { id: string } | null) {
  return typeof value === 'string' ? value : value?.id
}

function hostedInvoice(url?: string | null) {
  if (!url || !URL.canParse(url)) return null
  const parsed = new URL(url)
  return parsed.origin === 'https://invoice.stripe.com' && !parsed.username && !parsed.password ? parsed.href : null
}

function refundable(invoice: Stripe.Invoice, subscriptionId?: string | null) {
  return Boolean(subscriptionId && stripeId(invoice.parent?.subscription_details?.subscription) === subscriptionId &&
    invoice.currency === 'eur' && invoice.status === 'paid' && invoice.amount_remaining === 0 &&
    invoice.amount_paid > 0 && invoice.amount_paid === invoice.total &&
    invoice.pre_payment_credit_notes_amount === 0 && invoice.post_payment_credit_notes_amount === 0)
}

export async function platformInvoices(config: Config, customerId: string, subscriptionId?: string | null) {
  const invoices = await stripeClient(config.key).invoices.list({ customer: customerId, limit: 20 })
  return invoices.data.filter(invoice => invoice.livemode === config.livemode && stripeId(invoice.customer) === customerId)
    .map(invoice => ({
      id: invoice.id, number: invoice.number, amount: invoice.total, paid: invoice.amount_paid,
      currency: invoice.currency, status: invoice.status, created: new Date(invoice.created * 1000).toISOString(),
      link: hostedInvoice(invoice.hosted_invoice_url), canRefund: refundable(invoice, subscriptionId),
    }))
}

export async function refundPlatformInvoice(config: Config, customerId: string, subscriptionId: string, invoiceId: string, expected: number) {
  const stripe = stripeClient(config.key)
  const invoice = await stripe.invoices.retrieve(invoiceId)
  if (invoice.livemode !== config.livemode || stripeId(invoice.customer) !== customerId ||
      !refundable(invoice, subscriptionId) || invoice.amount_paid !== expected) return false
  const preview = await stripe.creditNotes.preview({ invoice: invoiceId, amount: expected })
  if (preview.post_payment_amount !== expected || preview.pre_payment_amount !== 0 || preview.total !== expected) return false
  await stripe.creditNotes.create({ invoice: invoiceId, amount: expected, refund_amount: expected },
    { idempotencyKey: 'barbr-platform-full-refund-' + invoiceId })
  return true
}
