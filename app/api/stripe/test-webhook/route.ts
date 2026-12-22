import { stripeTestClient, stripeTestConfig, syncStripeTestEvent } from '@/lib/stripeTest'

export async function POST(request: Request) {
  const config = stripeTestConfig()
  if (!config) return new Response(null, { status: 404 })
  const signature = request.headers.get('stripe-signature')
  if (!signature) return new Response(null, { status: 400 })
  const stripe = stripeTestClient(config.key)
  let event
  try {
    event = stripe.webhooks.constructEvent(await request.text(), signature, config.secret)
  } catch {
    return new Response(null, { status: 400 })
  }
  try {
    await syncStripeTestEvent(stripe, event)
    return new Response(null, { status: 204 })
  } catch {
    return new Response(null, { status: 503 })
  }
}
