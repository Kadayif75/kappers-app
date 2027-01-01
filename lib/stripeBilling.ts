import 'server-only'
import { recordOperationHealth, reportOperationFailure } from './operationalLog'
import Stripe from 'stripe'
import { isLocalTest } from '@/lib/localTest'
import { createAdminClient } from '@/lib/supabase/admin'
import { readFlexUsage } from '@/lib/supabase/subscription'
import { flexCapacity, flexPlan, flexPricing, flexQuote, hasActiveSubscription, readFlexNeeds, type FlexExtras, type PlanNeeds, type PlanPreference } from '@/lib/subscription'

export type BillingCycle = 'month' | 'year'
type StripePrices = Record<PlanPreference, Record<BillingCycle, string>>
const flexPriceItems = ['base', 'barber', 'location'] as const
type FlexPriceItem = (typeof flexPriceItems)[number]
type FlexPrices = Record<FlexPriceItem, string> & { legacyBase?: string }
type StripeBillingConfig = { key: string; secret: string; origin: string; livemode: boolean; prices: Partial<StripePrices>; flex?: FlexPrices; portal?: string }

const testPrices: StripePrices = {
  basic: { month: 'price_1UkwV0BQPG6PzQ3W4JtKbI32', year: 'price_1UkwVcBQPG6PzQ3WoTuoOmv4' },
  starter: { month: 'price_1UkwV7BQPG6PzQ3WsMOTYmit', year: 'price_1UkwVeBQPG6PzQ3WtPhpjFhG' },
  professional: { month: 'price_1UkwV8BQPG6PzQ3WkOLa4Uq2', year: 'price_1UkwVfBQPG6PzQ3Wo1AU0PDE' },
  business: { month: 'price_1UkwVABQPG6PzQ3W2cqkeRuX', year: 'price_1UkwVhBQPG6PzQ3WZZfBiMOv' },
}

const sandboxFlexPrices: FlexPrices = {
  base: 'price_1UqzolBQPG6PzQ3Wei0Ie3Xt',
  barber: 'price_1UqzpGBQPG6PzQ3WrY01DSS3',
  location: 'price_1UqzpcBQPG6PzQ3WGR16vNfR',
}

function parseFlexPrices(value: string | undefined) {
  try {
    const raw = JSON.parse(value ?? '{}')
    const { base, barber, location, legacyBase } = raw as Partial<FlexPrices>
    const ids = [base, barber, location, ...(legacyBase === undefined ? [] : [legacyBase])]
    if (new Set(ids).size !== ids.length || ids.some(id => typeof id !== 'string' || !/^price_[A-Za-z0-9]+$/.test(id))) return undefined
    return { base, barber, location, ...(legacyBase && { legacyBase }) } as FlexPrices
  } catch { return undefined }
}

export function stripeTestConfig(): StripeBillingConfig | null {
  const key = process.env.STRIPE_RESTRICTED_KEY?.trim()
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim()
  const url = process.env.NEXT_PUBLIC_BASE_URL || ''
  if (!isLocalTest() || !key?.startsWith('rk_test_') || !secret?.startsWith('whsec_') || !URL.canParse(url)) return null
  const origin = new URL(url)
  return origin.protocol === 'http:' && origin.hostname === '127.0.0.1'
    ? { key, secret, origin: origin.origin, livemode: false, prices: testPrices,
      flex: process.env.STRIPE_FLEX_PRICES ? parseFlexPrices(process.env.STRIPE_FLEX_PRICES) : sandboxFlexPrices,
      portal: process.env.STRIPE_PORTAL_CONFIGURATION } : null
}

export function stripeLiveConfig(): StripeBillingConfig | null {
  const key = process.env.STRIPE_LIVE_RESTRICTED_KEY?.trim()
  const secret = process.env.STRIPE_LIVE_WEBHOOK_SECRET?.trim()
  if (process.env.NODE_ENV !== 'production' || process.env.VERCEL_ENV !== 'production' ||
    !key?.startsWith('rk_live_') || !secret?.startsWith('whsec_')) return null
  const flex = parseFlexPrices(process.env.STRIPE_LIVE_FLEX_PRICES)
  if (flex && Object.values(flex).some(id => Object.values(sandboxFlexPrices).includes(id))) return null
  let prices: Partial<StripePrices> = {}
  const portal = process.env.STRIPE_LIVE_PORTAL_CONFIGURATION
  try {
    if (process.env.STRIPE_LIVE_PRICES) {
      const raw = JSON.parse(process.env.STRIPE_LIVE_PRICES) as Partial<StripePrices>
      const ids = (Object.keys(testPrices) as PlanPreference[]).flatMap(plan => [raw?.[plan]?.month, raw?.[plan]?.year])
      if (ids.some(id => typeof id !== 'string' || !/^price_[A-Za-z0-9]+$/.test(id)) ||
        new Set(ids).size !== ids.length || ids.some(id => Object.values(testPrices).some(price => price.month === id || price.year === id))) return null
      prices = raw
    }
  } catch { return null }
  return flex || Object.keys(prices).length ? { key, secret, origin: 'https://barbr.pw', livemode: true, prices, flex, portal } : null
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
    await recordOperationHealth('stripe', true)
    return new Response(null, { status: 204 })
  } catch {
    reportOperationFailure('stripe.sync')
    await recordOperationHealth('stripe', false)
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
  owner: { id: string; email?: string }, needs: PlanNeeds, continueToSalon: boolean) {
  const prices = config.flex
  if (!prices) return { error: 'Het BARBR-abonnement is nog niet ingericht in Stripe.' }
  const stripe = stripeClient(config.key)
  const db = createAdminClient()
  if (!await validFlexPrices(stripe, config, prices, flexPriceItems)) {
    return { error: 'Controleer de Stripe-tarieven: € 5 inclusief btw voor het basisabonnement en losse prijzen exclusief btw voor extra’s.' }
  }
  if (config.livemode) {
    const [tax, registrations, portal] = await Promise.all([
      stripe.tax.settings.retrieve(), stripe.tax.registrations.list({ status: 'active', limit: 1 }),
      config.portal ? stripe.billingPortal.configurations.retrieve(config.portal) : null,
    ])
    if (tax.status !== 'active' || !registrations.data.length) return { error: 'Stripe Tax moet eerst worden ingericht voor productie.' }
    if (!portal || !usableBillingPortal(portal, config.livemode)) return { error: 'Het Stripe-facturatieportaal is nog niet ingericht.' }
  }
  const extras = flexQuote(needs)
  const lineItems = [{ price: prices.base, quantity: 1 }]
  if (extras.barbers) lineItems.push({ price: prices.barber, quantity: extras.barbers })
  if (extras.locations) lineItems.push({ price: prices.location, quantity: extras.locations })
  const cart = lineItems.map(item => `${item.price}:${item.quantity}`).join(',')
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
  if (previous?.status === 'open' && previous.livemode === config.livemode && previous.metadata?.barbr_cart === cart) {
    return { url: checkoutLink(previous, config.livemode) }
  }
  if (previous && previous.livemode !== config.livemode) throw new Error('Stripe session environment mismatch.')
  if (previous?.status === 'open') await stripe.checkout.sessions.expire(previous.id)
  const back = '/admin/abonnement' + (continueToSalon ? '?start=1&' : '?')
  const checkout = await stripe.checkout.sessions.create({
    mode: 'subscription',
    customer: customerId,
    line_items: lineItems,
    ...(config.livemode ? { automatic_tax: { enabled: true }, billing_address_collection: 'required' as const,
      customer_update: { address: 'auto' as const, name: 'auto' as const }, tax_id_collection: { enabled: true } } : {}),
    integration_identifier: namespace + '-checkout-kmzturpa',
    metadata: { barbr_cart: cart },
    success_url: config.origin + back + 'betaling=ontvangen',
    cancel_url: config.origin + back + 'betaling=afgebroken',
  }, { idempotencyKey: `${namespace}-checkout-${customerId}-${previous?.id ?? 'first'}` })
  return { url: checkoutLink(checkout, config.livemode) }
}

export function usableBillingPortal(portal: Stripe.BillingPortal.Configuration, livemode: boolean) {
  return portal.livemode === livemode && portal.active && !portal.features.subscription_update.enabled &&
    portal.features.invoice_history.enabled && portal.features.payment_method_update.enabled &&
    portal.features.subscription_cancel.enabled && portal.features.subscription_cancel.mode === 'at_period_end'
}

async function validFlexPrices(stripe: Stripe, config: StripeBillingConfig, prices: FlexPrices, items: readonly FlexPriceItem[]) {
  const terms = await Promise.all(items.map(async item => {
    const price = await stripe.prices.retrieve(prices[item])
    return isStripePrice(price, config, 'month') && price.unit_amount === flexPricing[item] &&
      price.tax_behavior === (item === 'base' ? 'inclusive' : 'exclusive') && price.recurring?.usage_type === 'licensed' &&
      !price.transform_quantity && !price.custom_unit_amount
  }))
  return terms.every(Boolean)
}

function flexibleItems(items: Stripe.ApiList<Stripe.SubscriptionItem>, prices: FlexPrices | undefined) {
  if (!prices || items.has_more) return null
  const base = items.data.filter(item => item.price.id === prices.base || item.price.id === prices.legacyBase)
  const [barber, location] = [prices.barber, prices.location].map(price => items.data.filter(item => item.price.id === price))
  if (base.length !== 1 || base[0].quantity !== 1 || barber.length > 1 || location.length > 1 ||
    items.data.length !== 1 + barber.length + location.length) return null
  const barbers = barber[0]?.quantity ?? 0
  const locations = location[0]?.quantity ?? 0
  if (!readFlexNeeds(barbers + flexPricing.includedBarbers, locations + flexPricing.includedLocations) || barbers < 0 || locations < 0 ||
    (barber.length && barbers === 0) || (location.length && locations === 0)) return null
  return { barbers, locations, barber: barber[0], location: location[0], baseTaxInclusive: base[0].price.tax_behavior === 'inclusive' }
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
  let completedCheckout = false
  switch (event.type) {
    case 'checkout.session.completed':
    case 'checkout.session.async_payment_succeeded': {
      const session = event.data.object
      if (session.mode !== 'subscription' || session.payment_status === 'unpaid') return
      customer = stripeId(session.customer)
      subscriptionId = stripeId(session.subscription)
      completedCheckout = true
      break
    }
    case 'customer.subscription.created':
    case 'customer.subscription.updated':
    case 'customer.subscription.pending_update_applied':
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
  await syncStripeSubscription(config, stripe, customer, subscriptionId, completedCheckout)
}

async function syncStripeSubscription(config: StripeBillingConfig, stripe: Stripe, customer: string,
  subscriptionId: string, completedCheckout: boolean) {
  const db = createAdminClient()
  const { data } = await db.from('kapper_billing').select('stripe_subscription,sync_version,trial_used')
    .eq('stripe_customer', customer).maybeSingle().throwOnError()
  if (!data || (!completedCheckout && data.stripe_subscription !== subscriptionId)) return false

  const subscription = await stripe.subscriptions.retrieve(subscriptionId)
  if (subscription.livemode !== config.livemode || stripeId(subscription.customer) !== customer) return false
  if (completedCheckout && data.stripe_subscription !== subscriptionId) {
    if (subscriptionEnded(subscription.status)) return false
    const latest = await stripe.subscriptions.list({ customer, status: 'all', limit: 1 })
    if (latest.data[0]?.id !== subscriptionId) return false
  }

  const result = await db.from('kapper_billing').update({
    ...stripeSubscriptionDetails(config, subscription, data.trial_used), sync_version: data.sync_version + 1,
  }).eq('stripe_customer', customer).eq('sync_version', data.sync_version).select('stripe_customer').maybeSingle().throwOnError()
  if (!result.data) throw new Error('Stripe billing changed concurrently. Retry the event.')
  return true
}

export async function resyncPlatformSubscription(config: StripeBillingConfig, ownerId: string) {
  const { data } = await createAdminClient().from('kapper_billing').select('stripe_customer,stripe_subscription')
    .eq('owner_id', ownerId).maybeSingle().throwOnError()
  if (!data?.stripe_customer || !data.stripe_subscription) return false
  return syncStripeSubscription(config, stripeClient(config.key), data.stripe_customer, data.stripe_subscription, false)
}

function stripeSubscriptionDetails(config: StripeBillingConfig, subscription: Stripe.Subscription, trialUsed: boolean) {
  const price = subscription.items.data.length === 1 && !subscription.items.has_more ? subscription.items.data[0].price.id : null
  const flex = flexibleItems(subscription.items, config.flex)
  const legacy = (Object.keys(config.prices) as PlanPreference[]).find(id => config.prices[id]?.month === price || config.prices[id]?.year === price)
  const plan = flex ? flexPlan : legacy
  return {
    stripe_subscription: subscription.id, plan: plan ?? null,
    cycle: flex || (legacy && config.prices[legacy]?.month === price) ? 'month' : legacy ? 'year' : null,
    status: plan || subscriptionEnded(subscription.status) ? subscription.status : 'unpaid',
    extra_barbers: flex?.barbers ?? 0, extra_locations: flex?.locations ?? 0,
    base_tax_inclusive: flex?.baseTaxInclusive ?? false,
    cancel_at_period_end: subscription.cancel_at_period_end,
    trial_ends_at: subscription.trial_end ? new Date(subscription.trial_end * 1000).toISOString() : null,
    trial_used: trialUsed || Boolean(plan && subscription.trial_start && subscription.trial_end),
  }
}

export async function linkExistingStripeSubscription(config: StripeBillingConfig,
  owner: { id: string; email: string }, subscriptionId: string) {
  const stripe = stripeClient(config.key)
  const db = createAdminClient()
  const [subscription, { data: billing }] = await Promise.all([
    stripe.subscriptions.retrieve(subscriptionId),
    db.from('kapper_billing').select('stripe_customer,stripe_subscription,status,sync_version,trial_used')
      .eq('owner_id', owner.id).maybeSingle().throwOnError(),
  ])
  const customerId = stripeId(subscription.customer)
  if (!customerId || subscription.livemode !== config.livemode || subscriptionEnded(subscription.status)) {
    return { error: 'Dit Stripe-abonnement is beëindigd of hoort bij een andere omgeving.' }
  }
  if (billing?.stripe_customer && billing.stripe_customer !== customerId) {
    return { error: 'Dit account heeft een andere Stripe-klantreferentie.' }
  }
  if (!billing?.stripe_customer) {
    const customer = await stripe.customers.retrieve(customerId)
    if (customer.deleted || customer.livemode !== config.livemode || customer.email?.trim().toLowerCase() !== owner.email.trim().toLowerCase()) {
      return { error: 'Het bevestigde BARBR-adres komt niet overeen met het Stripe-klantadres.' }
    }
  }
  if (billing?.stripe_subscription && billing.stripe_subscription !== subscription.id) {
    const previous = await stripe.subscriptions.retrieve(billing.stripe_subscription)
    if (previous.livemode !== config.livemode || stripeId(previous.customer) !== customerId || !subscriptionEnded(previous.status)) {
      return { error: 'Rond het bestaande gekoppelde abonnement eerst af.' }
    }
  }
  const details = stripeSubscriptionDetails(config, subscription, billing?.trial_used ?? false)
  if (!details.plan) return { error: 'De Stripe-prijzen horen niet bij een geconfigureerd BARBR-pakket.' }
  const result = billing
    ? await db.from('kapper_billing').update({ ...details, stripe_customer: customerId, sync_version: billing.sync_version + 1 })
      .eq('owner_id', owner.id).eq('sync_version', billing.sync_version).select('owner_id').maybeSingle()
    : await db.from('kapper_billing').insert({ ...details, stripe_customer: customerId, owner_id: owner.id })
      .select('owner_id').maybeSingle()
  if (result.error?.code === '23505') return { error: 'Deze Stripe-klant of dit abonnement is al gekoppeld.' }
  if (result.error) throw result.error
  if (!result.data) return { error: 'De koppeling is intussen gewijzigd. Vernieuw de pagina.' }
  return { message: 'Het bestaande Stripe-abonnement is gekoppeld en de status is overgenomen.' }
}

export async function endStripeSubscription(config: StripeBillingConfig, ownerId: string,
  expectedSubscription: string, operationId: string, unlink: boolean) {
  const db = createAdminClient()
  const { data: billing } = await db.from('kapper_billing').select('stripe_customer,stripe_subscription,sync_version,trial_used')
    .eq('owner_id', ownerId).maybeSingle().throwOnError()
  if (!billing?.stripe_customer || billing.stripe_subscription !== expectedSubscription) {
    return { error: 'De Stripe-koppeling is intussen gewijzigd. Vernieuw de pagina.' }
  }
  const stripe = stripeClient(config.key)
  const subscription = await stripe.subscriptions.retrieve(expectedSubscription)
  if (subscription.livemode !== config.livemode || stripeId(subscription.customer) !== billing.stripe_customer) {
    return { error: 'Deze Stripe-koppeling hoort niet bij dit account.' }
  }
  const ended = subscriptionEnded(subscription.status)
  if (unlink) {
    if (!ended) return { error: 'Beëindig het abonnement in Stripe voordat je het ontkoppelt.' }
    const { data } = await db.from('kapper_billing').update({
      stripe_subscription: null, plan: null, cycle: null, status: null, cancel_at_period_end: false,
      extra_barbers: 0, extra_locations: 0, trial_ends_at: null, base_tax_inclusive: false,
      trial_used: billing.trial_used || Boolean(subscription.trial_start), sync_version: billing.sync_version + 1,
    }).eq('owner_id', ownerId).eq('stripe_subscription', expectedSubscription).eq('sync_version', billing.sync_version)
      .select('owner_id').maybeSingle().throwOnError()
    return data ? { message: 'Het beëindigde abonnement is ontkoppeld. De factuurhistorie blijft beschikbaar bij Stripe.' }
      : { error: 'De koppeling is intussen gewijzigd. Vernieuw de pagina.' }
  }
  if (!ended) {
    await stripe.subscriptions.cancel(subscription.id, { invoice_now: false, prorate: false },
      { idempotencyKey: 'barbr-platform-cancel-' + operationId })
  }
  await syncStripeSubscription(config, stripe, billing.stripe_customer, subscription.id, false)
  return { message: 'Het abonnement is beëindigd in Stripe.' }
}

export async function changeFlexCapacity(config: StripeBillingConfig, ownerId: string, needs: PlanNeeds, expected: FlexExtras) {
  const prices = config.flex
  if (!prices) return { error: 'Het BARBR-abonnement is nog niet ingericht in Stripe.' }
  const db = createAdminClient()
  const { data } = await db.from('kapper_billing').select('stripe_customer,stripe_subscription,plan,status')
    .eq('owner_id', ownerId).maybeSingle().throwOnError()
  if (!data?.stripe_subscription || data.plan !== flexPlan || !hasActiveSubscription(data.status)) {
    return { error: 'Je hebt een actief BARBR-abonnement nodig.' }
  }
  const stripe = stripeClient(config.key)
  const [subscription, usage] = await Promise.all([stripe.subscriptions.retrieve(data.stripe_subscription), readFlexUsage(ownerId)])
  if (subscription.livemode !== config.livemode || stripeId(subscription.customer) !== data.stripe_customer ||
    !hasActiveSubscription(subscription.status) || subscription.schedule || subscription.cancel_at ||
    subscription.cancel_at_period_end || subscription.pending_update || subscription.collection_method !== 'charge_automatically') {
    return { error: 'Dit abonnement heeft een openstaande wijziging of kan nu niet worden aangepast.' }
  }
  const current = flexibleItems(subscription.items, prices)
  if (!current || current.barbers !== expected.barbers || current.locations !== expected.locations) {
    return { error: 'Je abonnement is intussen gewijzigd. Vernieuw de pagina.' }
  }
  const next = flexQuote(needs)
  const capacity = flexCapacity(next)
  if (capacity.barbers < usage.barbers || capacity.locations < usage.locations) {
    return { error: 'Verklein eerst je actieve team of aantal vestigingen tot het gekozen aantal.' }
  }
  if (current.barbers === next.barbers && current.locations === next.locations) return { message: 'Deze aantallen zijn al ingesteld.' }
  if (!await validFlexPrices(stripe, config, prices, ['barber', 'location'])) return { error: 'Controleer de maandtarieven voor extra’s in Stripe.' }

  const items: Stripe.SubscriptionUpdateParams.Item[] = []
  for (const [item, quantity, previous, price] of [
    [current.barber, next.barbers, current.barbers, prices.barber],
    [current.location, next.locations, current.locations, prices.location],
  ] as const) {
    if (quantity === previous) continue
    if (!quantity && item) items.push({ id: item.id, deleted: true })
    else if (item) items.push({ id: item.id, quantity })
    else items.push({ price, quantity })
  }
  const increase = next.barbers > current.barbers || next.locations > current.locations
  const updated = await stripe.subscriptions.update(subscription.id, {
    items, proration_behavior: increase ? 'always_invoice' : 'none',
    payment_behavior: increase ? 'pending_if_incomplete' : 'error_if_incomplete',
    expand: ['latest_invoice'],
  }, { idempotencyKey: `barbr-capacity-${subscription.id}-${stripeId(subscription.latest_invoice) ?? subscription.billing_cycle_anchor}-${current.barbers}-${current.locations}` })
  if (updated.pending_update) {
    const invoice = updated.latest_invoice
    const link = invoice && typeof invoice !== 'string' ? invoice.hosted_invoice_url : null
    return link && URL.canParse(link) && new URL(link).origin === 'https://invoice.stripe.com'
      ? { url: link } : { error: 'Rond de openstaande betaling af via Facturen om de wijziging te activeren.' }
  }
  await syncStripeSubscription(config, stripe, data.stripe_customer, subscription.id, false)
  return { message: 'Je aantallen zijn bijgewerkt.' }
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

export async function scheduleStripeCancellation(config: StripeBillingConfig, ownerId: string, operationId: string, cancel: boolean) {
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

  if (subscription.cancel_at_period_end === cancel) return { message: 'Deze opzegstatus staat al ingesteld.' }
  if (subscription.cancel_at && !subscription.cancel_at_period_end) return { error: 'Dit abonnement heeft al een afwijkende einddatum.' }
  await stripe.subscriptions.update(subscription.id, { cancel_at_period_end: cancel }, { idempotencyKey: 'barbr-platform-' + operationId })
  await syncStripeSubscription(config, stripe, data.stripe_customer, subscription.id, false)
  return { message: 'De wijziging is opgeslagen bij Stripe.' }
}
