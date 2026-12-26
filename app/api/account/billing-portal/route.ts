import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { platformStripeConfig, stripeClient, usableBillingPortal } from '@/lib/stripeBilling'

export async function POST(request: Request) {
  const headers = { 'Cache-Control': 'no-store' }
  const fail = (error: string, status: number) => Response.json({ error }, { status, headers })
  const origin = request.headers.get('origin')
  const configuredOrigin = process.env.NEXT_PUBLIC_BASE_URL || ''
  if (!origin || !URL.canParse(origin) || (origin !== new URL(request.url).origin &&
    (!URL.canParse(configuredOrigin) || origin !== new URL(configuredOrigin).origin))) {
    return fail('Ongeldige aanvraag.', 403)
  }

  const auth = await createClient()
  const { data: { user }, error: authError } = await auth.auth.getUser()
  if (authError || !user) return fail('Log opnieuw in.', 401)

  const config = platformStripeConfig()
  if (!config?.portal?.startsWith('bpc_')) {
    return fail('Het Stripe-portaal is nog niet ingericht.', 503)
  }

  try {
    const { data } = await createAdminClient().from('kapper_billing').select('stripe_customer')
      .eq('owner_id', user.id).maybeSingle().throwOnError()
    if (!data?.stripe_customer) return fail('Dit account heeft geen gekoppelde Stripe-klant.', 404)

    const stripe = stripeClient(config.key)
    const settings = await stripe.billingPortal.configurations.retrieve(config.portal)
    if (!usableBillingPortal(settings, config.livemode)) return fail('Het facturatieportaal is nog niet juist ingericht.', 503)
    const result = await stripe.billingPortal.sessions.create({
      customer: data.stripe_customer,
      configuration: config.portal,
      return_url: new URL('/admin/abonnement', config.origin).href,
    })
    if (result.livemode !== config.livemode || !URL.canParse(result.url)) {
      return fail('Het betaalportaal kon niet worden geopend.', 502)
    }
    const portal = new URL(result.url)
    if (portal.origin !== 'https://billing.stripe.com') return fail('Het betaalportaal kon niet worden geopend.', 502)
    return Response.json({ url: portal.href }, { headers })
  } catch {
    return fail('Het betaalportaal kon niet worden geopend.', 502)
  }
}
