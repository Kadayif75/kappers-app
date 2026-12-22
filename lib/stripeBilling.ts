import 'server-only'
import Stripe from 'stripe'
import { isLocalTest } from '@/lib/localTest'
import { createAdminClient } from '@/lib/supabase/admin'
import type { PlanPreference } from '@/lib/subscription'

export type BillingCycle = 'month' | 'year'
type StripePrices = Record<PlanPreference, Record<BillingCycle, string>>
type StripeBillingConfig = { key: string; secret: string; origin: string; livemode: boolean; prices: StripePrices }

const testPrices: StripePrices = {
  basic: { month: 'price_1UkwV0BQPG6PzQ3W4JtKbI32', year: 'price_1UkwVcBQPG6PzQ3WoTuoOmv4' },
  starter: { month: 'price_1UkwV7BQPG6PzQ3WsMOTYmit', year: 'price_1UkwVeBQPG6PzQ3WtPhpjFhG' },
  professional: { month: 'price_1UkwV8BQPG6PzQ3WkOLa4Uq2', year: 'price_1UkwVfBQPG6PzQ3Wo1AU0PDE' },
  business: { month: 'price_1UkwVABQPG6PzQ3W2cqkeRuX', year: 'price_1UkwVhBQPG6PzQ3WZZfBiMOv' },
}

export function stripeTestConfig(): StripeBillingConfig | null {
  const key = process.env.STRIPE_RESTRICTED_KEY?.trim()
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim()
  const url = process.env.NEXT_PUBLIC_BASE_URL || ''
  if (!isLocalTest() || !key?.startsWith('rk_test_') || !secret?.startsWith('whsec_') || !URL.canParse(url)) return null
  const origin = new URL(url)
  return origin.protocol === 'http:' && origin.hostname === '127.0.0.1'
    ? { key, secret, origin: origin.origin, livemode: false, prices: testPrices } : null
}

export function stripeLiveConfig(): StripeBillingConfig | null {
  const key = process.env.STRIPE_LIVE_RESTRICTED_KEY?.trim()
  const secret = process.env.STRIPE_LIVE_WEBHOOK_SECRET?.trim()
  if (process.env.NODE_ENV !== 'production' || process.env.VERCEL_ENV !== 'production' ||
    !key?.startsWith('rk_live_') || !secret?.startsWith('whsec_') || !process.env.STRIPE_LIVE_PRICES) return null
  try {
    const raw = JSON.parse(process.env.STRIPE_LIVE_PRICES) as Partial<StripePrices>
    const ids = (Object.keys(testPrices) as PlanPreference[]).flatMap(plan => [raw?.[plan]?.month, raw?.[plan]?.year])
    if (ids.some(id => typeof id !== 'string' || !/^price_[A-Za-z0-9]+$/.test(id)) ||
      new Set(ids).size !== ids.length || ids.some(id => Object.values(testPrices).some(price => price.month === id || price.year === id))) return null
    return { key, secret, origin: 'https://barbr.pw', livemode: true, prices: raw as StripePrices }
  } catch {
    return null
  }
}

export function platformStripeConfig() {
  return stripeTestConfig() ?? stripeLiveConfig()
}

export function stripeClient(key: string) {
  return new Stripe(key, { timeout: 10000, maxNetworkRetries: 1 })
}

export async function handleStripeWebhook(request: Request, config: StripeBillingConfig | null) {
  if (!config) return new Response(null, { status: 404 })
  const signature = request.headers.get('stripe-signature')
  if (!signature) return new Response(null, { status: 400 })
  const stripe = stripeClient(config.key)
  let event
  try {
    event = stripe.webhooks.constructEvent(await request.text(), signature, config.secret)
  } catch {
    return new Response(null, { status: 400 })
  }
  try {
    await syncStripeEvent(config, stripe, event)
    return new Response(null, { status: 204 })
  } catch {
    return new Response(null, { status: 503 })
  }
}

function stripeId(value: string | { id: string } | null | undefined) {
  return typeof value === 'string' ? value : value?.id
}

function checkoutLink(session: Stripe.Checkout.Session, livemode: boolean) {
  if (session.livemode === livemode && session.mode === 'subscription' && session.status === 'open' &&
    session.url && URL.canParse(session.url) && new URL(session.url).origin === 'https://checkout.stripe.com') {
    return session.url
  }
  throw new Error('Stripe Checkout heeft geen geldige link teruggestuurd.')
}

function subscriptionEnded(status: string) {
  return status === 'canceled' || status === 'incomplete_expired'
}

export async function startStripeCheckout(config: StripeBillingConfig,
  owner: { id: string; email?: string }, plan: PlanPreference, cycle: BillingCycle, continueToSalon: boolean) {
  const stripe = stripeClient(config.key)
  const db = createAdminClient()
  const price = config.prices[plan][cycle]
  if (config.livemode) {
    const target = await stripe.prices.retrieve(price)
    if (!isStripePrice(target, config, cycle)) return { error: 'Dit Stripe-tarief is niet beschikbaar.' }
  }
  const namespace = config.livemode ? 'barbr-live' : 'barbr-local'
  const { data: billing } = await db.from('kapper_billing').select('stripe_customer').eq('owner_id', owner.id).maybeSingle().throwOnError()
  let customerId = billing?.stripe_customer
  if (!customerId) {
    const customer = await stripe.customers.create({ email: owner.email }, { idempotencyKey: `${namespace}-customer-${owner.id}` })
    if (customer.livemode !== config.livemode) throw new Error('Stripe returned a customer from the wrong environment.')
    await db.from('kapper_billing').upsert({ owner_id: owner.id, stripe_customer: customer.id },
      { onConflict: 'owner_id', ignoreDuplicates: true }).throwOnError()
    const { data } = await db.from('kapper_billing').select('stripe_customer').eq('owner_id', owner.id).single().throwOnError()
    customerId = data.stripe_customer
  }
  const [subscriptions, sessions] = await Promise.all([
    stripe.subscriptions.list({ customer: customerId, status: 'all', limit: 100 }),
    stripe.checkout.sessions.list({ customer: customerId, limit: 1 }),
  ])
  if (subscriptions.has_more || subscriptions.data.some(subscription => !subscriptionEnded(subscription.status))) {
    return { error: 'Dit Stripe-account heeft al een lopend abonnement. Bekijk de status bij je facturering.' }
  }
  const previous = sessions.data[0]
  if (previous?.status === 'open' && previous.livemode === config.livemode && previous.metadata?.barbr_price === price) {
    return { url: checkoutLink(previous, config.livemode) }
  }
  if (previous && previous.livemode !== config.livemode) throw new Error('Stripe session environment mismatch.')
  if (previous?.status === 'open') await stripe.checkout.sessions.expire(previous.id)
  const back = '/admin/abonnement' + (continueToSalon ? '?start=1&' : '?')
  const checkout = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer: customerId,
    line_items: [{ price, quantity: 1 }],
    integration_identifier: namespace + '-checkout-kmzturpa',
    metadata: { barbr_price: price },
    success_url: config.origin + back + 'betaling=ontvangen',
    cancel_url: config.origin + back + 'betaling=afgebroken',
  }, { idempotencyKey: `${namespace}-checkout-${customerId}-${previous?.id ?? 'first'}` })
  return { url: checkoutLink(checkout, config.livemode) }
}

function isStripePrice(price: Stripe.Price, config: StripeBillingConfig, cycle: BillingCycle) {
  return price.livemode === config.livemode && price.active && price.currency === 'eur' &&
    price.recurring?.interval === cycle && price.recurring.interval_count === 1 &&
    price.billing_scheme === 'per_unit' && typeof price.unit_amount === 'number' && price.unit_amount > 0
}

export async function syncStripeEvent(config: StripeBillingConfig, stripe: Stripe, event: Stripe.Event) {
  if (event.livemode !== config.livemode) return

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
    case 'charge.dispute.created':
    case 'charge.refunded':
    case 'radar.early_fraud_warning.created':
      await recordStripeRisk(stripe, event)
      return
    default:
      return
  }
  if (!customer || !subscriptionId) return
  await syncStripeSubscription(config, stripe, customer, subscriptionId, paidCheckout)
}

async function syncStripeSubscription(config: StripeBillingConfig, stripe: Stripe, customer: string, subscriptionId: string, paidCheckout: boolean) {
  const db = createAdminClient()
  const { data } = await db.from('kapper_billing').select('stripe_subscription,sync_version')
    .eq('stripe_customer', customer).maybeSingle().throwOnError()
  if (!data || (!paidCheckout && data.stripe_subscription !== subscriptionId)) return

  const subscription = await stripe.subscriptions.retrieve(subscriptionId)
  if (subscription.livemode !== config.livemode || stripeId(subscription.customer) !== customer) return
  if (paidCheckout && data.stripe_subscription !== subscriptionId) {
    const latest = await stripe.subscriptions.list({ customer, status: 'all', limit: 1 })
    if (latest.data[0]?.id !== subscriptionId) return
  }

  const price = subscription.items.data.length === 1 && !subscription.items.has_more
    ? subscription.items.data[0].price.id : null
  const plan = (Object.keys(config.prices) as PlanPreference[]).find(id => config.prices[id].month === price || config.prices[id].year === price)
  const status = plan ? subscription.status : 'unpaid'
  const result = await db.from('kapper_billing').update({
    stripe_subscription: subscription.id, plan: plan ?? null,
    cycle: plan ? (config.prices[plan].month === price ? 'month' : 'year') : null, status,
    cancel_at_period_end: subscription.cancel_at_period_end,
    trial_ends_at: subscription.trial_end ? new Date(subscription.trial_end * 1000).toISOString() : null,
    sync_version: data.sync_version + 1,
  }).eq('stripe_customer', customer).eq('sync_version', data.sync_version).select('stripe_customer').maybeSingle().throwOnError()
  if (!result.data) throw new Error('Stripe billing changed concurrently. Retry the event.')
}

async function recordStripeRisk(stripe: Stripe, event: Stripe.ChargeDisputeCreatedEvent | Stripe.ChargeRefundedEvent | Stripe.RadarEarlyFraudWarningCreatedEvent) {
  const charge = event.type === 'charge.refunded' ? event.data.object
    : await stripe.charges.retrieve(typeof event.data.object.charge === 'string' ? event.data.object.charge : event.data.object.charge.id)
  const customer = stripeId(charge.customer)
  if (!customer || charge.livemode !== event.livemode) return
  const db = createAdminClient()
  const { data } = await db.from('kapper_billing').select('owner_id').eq('stripe_customer', customer).maybeSingle().throwOnError()
  if (!data) return
  await db.from('barbr_platform_activity').upsert({
    target_kind: 'account', target_id: data.owner_id, provider_event_id: event.id, outcome: 'succeeded',
    action: event.type === 'charge.dispute.created' ? 'stripe_dispute'
      : event.type === 'charge.refunded' ? 'stripe_refund' : 'stripe_fraud_warning',
  }, { onConflict: 'provider_event_id', ignoreDuplicates: true }).throwOnError()
}

export async function changeStripeSubscription(config: StripeBillingConfig, ownerId: string, operationId: string,
  change: { plan: PlanPreference } | { cancel: boolean }) {
  const db = createAdminClient()
  const { data } = await db.from('kapper_billing').select('stripe_customer,stripe_subscription')
    .eq('owner_id', ownerId).maybeSingle().throwOnError()
  if (!data?.stripe_customer || !data.stripe_subscription) return { error: 'Dit account heeft geen gekoppeld Stripe-abonnement.' }
  const stripe = stripeClient(config.key)
  const subscription = await stripe.subscriptions.retrieve(data.stripe_subscription)
  if (subscription.livemode !== config.livemode || stripeId(subscription.customer) !== data.stripe_customer) {
    return { error: 'De gekoppelde Stripe-gegevens komen niet overeen met dit account.' }
  }
  if (subscription.schedule || subscriptionEnded(subscription.status)) {
    return { error: 'Dit Stripe-abonnement heeft een bestaande planning of is al beëindigd.' }
  }

  let update: Stripe.SubscriptionUpdateParams
  if ('cancel' in change) {
    if (subscription.cancel_at_period_end === change.cancel) return { message: 'Deze opzegstatus staat al ingesteld.' }
    if (subscription.cancel_at && !subscription.cancel_at_period_end) return { error: 'Dit abonnement heeft al een afwijkende einddatum.' }
    update = { cancel_at_period_end: change.cancel }
  } else {
    if ((subscription.status !== 'active' && subscription.status !== 'trialing') || subscription.cancel_at ||
      subscription.cancel_at_period_end || subscription.pending_update) {
      return { error: 'Pakket wijzigen is beschikbaar bij een lopend abonnement zonder openstaande wijziging of opzegging.' }
    }
    if (subscription.items.has_more || subscription.items.data.length !== 1) return { error: 'Dit abonnement heeft meerdere onderdelen.' }
    const item = subscription.items.data[0]
    const interval = item.price.recurring?.interval
    const cycle = interval === 'month' ? 'month' : interval === 'year' ? 'year' : null
    if (!cycle || !isStripePrice(item.price, config, cycle) ||
      !Object.values(config.prices).some(prices => prices[cycle] === item.price.id)) {
      return { error: 'Het huidige Stripe-tarief hoort niet bij een ondersteund BARBR-pakket.' }
    }
    const price = config.prices[change.plan][cycle]
    if (price === item.price.id) return { message: 'Het abonnement gebruikt dit pakket al.' }
    if (!isStripePrice(await stripe.prices.retrieve(price), config, cycle)) return { error: 'Dit Stripe-tarief is niet beschikbaar.' }
    update = {
      items: [{ id: item.id, price, quantity: item.quantity ?? 1 }],
      billing_cycle_anchor: { type: 'unchanged' },
      proration_behavior: 'none',
    }
  }
  await stripe.subscriptions.update(subscription.id, update, { idempotencyKey: 'barbr-platform-' + operationId })
  await syncStripeSubscription(config, stripe, data.stripe_customer, subscription.id, false)
  return { message: 'De wijziging is opgeslagen bij Stripe.' }
}
