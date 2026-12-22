import { handleStripeWebhook, stripeTestConfig } from '@/lib/stripeBilling'

export function POST(request: Request) {
  return handleStripeWebhook(request, stripeTestConfig())
}
