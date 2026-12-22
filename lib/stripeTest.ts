import 'server-only'
import Stripe from 'stripe'
import { isLocalTest } from '@/lib/localTest'
import { createAdminClient } from '@/lib/supabase/admin'
import type { PlanPreference } from '@/lib/subscription'

export type BillingCycle = 'month' | 'year'

const prices: Record<PlanPreference, Record<BillingCycle, string>> = {
  basic: { month: 'price_1UkwV0BQPG6PzQ3W4JtKbI32', year: 'price_1UkwVcBQPG6PzQ3WoTuoOmv4' },
  starter: { month: 'price_1UkwV7BQPG6PzQ3WsMOTYmit', year: 'price_1UkwVeBQPG6PzQ3WtPhpjFhG' },
  professional: { month: 'price_1UkwV8BQPG6PzQ3WkOLa4Uq2', year: 'price_1UkwVfBQPG6PzQ3Wo1AU0PDE' },
  business: { month: 'price_1UkwVABQPG6PzQ3W2cqkeRuX', year: 'price_1UkwVhBQPG6PzQ3WZZfBiMOv' },
}

export function stripeTestConfig() {
  const key = process.env.STRIPE_RESTRICTED_KEY?.trim()
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim()
  const url = process.env.NEXT_PUBLIC_BASE_URL || ''
  if (!isLocalTest() || !key?.startsWith('rk_test_') || !secret?.startsWith('whsec_') || !URL.canParse(url)) return null
  const origin = new URL(url)
  return origin.protocol === 'http:' && origin.hostname === '127.0.0.1' ? { key, secret, origin: origin.origin } : null
}

export function stripeTestClient(key: string) {
  return new Stripe(key, { timeout: 10000, maxNetworkRetries: 1 })
}

function stripeId(value: string | { id: string } | null | undefined) {
  return typeof value === 'string' ? value : value?.id
}

function checkoutLink(session: Stripe.Checkout.Session) {
  if (!session.livemode && session.mode === 'subscription' && session.status === 'open' &&
    session.url && URL.canParse(session.url) && new URL(session.url).origin === 'https://checkout.stripe.com') {
    return session.url
  }
  throw new Error('Stripe Checkout heeft geen geldige testlink teruggestuurd.')
}

function subscriptionEnded(status: string) {
  return status === 'canceled' || status === 'incomplete_expired'
}

export async function startStripeTestCheckout(config: NonNullable<ReturnType<typeof stripeTestConfig>>,
  owner: { id: string; email?: string }, plan: PlanPreference, cycle: BillingCycle, continueToSalon: boolean) {
  const stripe = stripeTestClient(config.key)
  const db = createAdminClient()
  const { data: billing } = await db.from('kapper_billing').select('stripe_customer').eq('owner_id', owner.id).maybeSingle().throwOnError()
  let customerId = billing?.stripe_customer
  if (!customerId) {
    const customer = await stripe.customers.create({ email: owner.email }, { idempotencyKey: `barbr-local-customer-${owner.id}` })
    if (customer.livemode) throw new Error('Stripe returned a live customer.')
    await db.from('kapper_billing').upsert({ owner_id: owner.id, stripe_customer: customer.id },
      { onConflict: 'owner_id', ignoreDuplicates: true }).throwOnError()
    const { data } = await db.from('kapper_billing').select('stripe_customer').eq('owner_id', owner.id).single().throwOnError()
    customerId = data.stripe_customer
  }
  const [subscriptions, sessions] = await Promise.all([
    stripe.subscriptions.list({ customer: customerId, status: 'all', limit: 1 }),
    stripe.checkout.sessions.list({ customer: customerId, limit: 1 }),
  ])
  if (subscriptions.data.some(subscription => !subscriptionEnded(subscription.status))) {
    return { error: 'Dit Stripe-account heeft al een lopend abonnement. Bekijk de status bij je facturering.' }
  }
  const previous = sessions.data[0]
  const price = prices[plan][cycle]
  if (previous?.status === 'open' && previous.metadata?.barbr_price === price) return { url: checkoutLink(previous) }
  if (previous?.status === 'open') await stripe.checkout.sessions.expire(previous.id)
  const back = '/admin/abonnement' + (continueToSalon ? '?start=1&' : '?')
  const checkout = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer: customerId,
    line_items: [{ price, quantity: 1 }],
    integration_identifier: 'barbr-local-checkout-kmzturpa',
    metadata: { barbr_price: price },
    success_url: config.origin + back + 'betaling=ontvangen',
    cancel_url: config.origin + back + 'betaling=afgebroken',
  }, { idempotencyKey: `barbr-local-checkout-${customerId}-${previous?.id ?? 'first'}` })
  return { url: checkoutLink(checkout) }
}

export async function syncStripeTestEvent(stripe: Stripe, event: Stripe.Event) {
  if (event.livemode) return

  let subscriptionId: string | undefined
  let customer: string | undefined
  let paidCheckout = false
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const session = event.data.object
      if (session.mode !== 'subscription' || session.payment_status === 'unpaid') return
      customer = stripeId(session.customer)
      subscriptionId = stripeId(session.subscription)
      paidCheckout = true
      break
    }
    case 'customer.subscription.updated':
    case 'customer.subscription.deleted':
    case 'customer.subscription.paused':
    case 'customer.subscription.resumed':
      customer = stripeId(event.data.object.customer)
      subscriptionId = event.data.object.id
      break
    case 'invoice.paid':
    case 'invoice.payment_failed':
      customer = stripeId(event.data.object.customer)
      subscriptionId = stripeId(event.data.object.parent?.subscription_details?.subscription)
      break
    default:
      return
  }
  if (!customer || !subscriptionId) return

  const db = createAdminClient()
  const { data } = await db.from('kapper_billing').select('stripe_subscription,sync_version')
    .eq('stripe_customer', customer).maybeSingle().throwOnError()
  if (!data || (!paidCheckout && data.stripe_subscription !== subscriptionId)) return

  const subscription = await stripe.subscriptions.retrieve(subscriptionId)
  if (subscription.livemode || stripeId(subscription.customer) !== customer) return
  if (paidCheckout && data.stripe_subscription !== subscriptionId) {
    const latest = await stripe.subscriptions.list({ customer, status: 'all', limit: 1 })
    if (latest.data[0]?.id !== subscriptionId) return
  }

  const price = subscription.items.data.length === 1 && !subscription.items.has_more
    ? subscription.items.data[0].price.id : null
  const plan = (Object.keys(prices) as PlanPreference[]).find(id => prices[id].month === price || prices[id].year === price)
  const status = plan ? subscription.status : 'unpaid'
  const result = await db.from('kapper_billing').update({
    stripe_subscription: subscription.id, plan: plan ?? null,
    cycle: plan ? (prices[plan].month === price ? 'month' : 'year') : null, status,
    cancel_at_period_end: subscription.cancel_at_period_end,
    trial_ends_at: subscription.trial_end ? new Date(subscription.trial_end * 1000).toISOString() : null,
    sync_version: data.sync_version + 1,
  }).eq('stripe_customer', customer).eq('sync_version', data.sync_version).select('stripe_customer').maybeSingle().throwOnError()
  if (!result.data) throw new Error('Stripe billing changed concurrently. Retry the event.')
}
