import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'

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

  const action = new URL(request.url).searchParams.get('actie')
  if (action !== null && action !== 'pakket') return fail('Onbekende facturatieactie.', 400)
  const key = process.env.STRIPE_RESTRICTED_KEY?.trim()
  const configuration = process.env.STRIPE_PORTAL_CONFIGURATION?.trim()
  if (!key?.startsWith('rk_test_') || !configuration?.startsWith('bpc_')) {
    return fail('Het Stripe-testportaal is nog niet ingericht.', 503)
  }

  try {
    const { data } = await createAdminClient().from('kapper_billing').select('stripe_customer,stripe_subscription,status')
      .eq('owner_id', user.id).maybeSingle().throwOnError()
    if (!data?.stripe_customer) return fail('Dit account heeft geen gekoppelde Stripe-klant.', 404)

    const body = new URLSearchParams({
      customer: data.stripe_customer,
      configuration,
      return_url: new URL('/admin/dashboard', origin).href,
    })
    if (action === 'pakket') {
      if (!data.stripe_subscription || (data.status !== 'active' && data.status !== 'trialing')) {
        return fail('Er is geen actief Stripe-abonnement om te wijzigen.', 409)
      }
      body.set('flow_data[type]', 'subscription_update')
      body.set('flow_data[subscription_update][subscription]', data.stripe_subscription)
    }

    const response = await fetch('https://api.stripe.com/v1/billing_portal/sessions', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${key}`,
        'Stripe-Version': '2026-12-16.endive',
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body,
      cache: 'no-store',
      signal: AbortSignal.timeout(10000),
    })
    const result = await response.json()
    if (!response.ok || result.livemode !== false || !URL.canParse(result.url)) {
      return fail(action === 'pakket'
        ? 'Pakket wijzigen is niet beschikbaar in dit Stripe-testportaal.'
        : 'Het betaalportaal kon niet worden geopend.', 502)
    }
    const portal = new URL(result.url)
    if (portal.origin !== 'https://billing.stripe.com') return fail('Het betaalportaal kon niet worden geopend.', 502)
    return Response.json({ url: portal.href }, { headers })
  } catch {
    return fail('Het betaalportaal kon niet worden geopend.', 502)
  }
}
