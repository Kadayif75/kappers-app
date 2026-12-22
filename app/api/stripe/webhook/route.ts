import { handleStripeWebhook, stripeLiveConfig } from '@/lib/stripeBilling'

export function POST(request: Request) {
  return handleStripeWebhook(request, stripeLiveConfig())
}
