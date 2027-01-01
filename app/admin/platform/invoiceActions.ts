'use server'

import { revalidatePath } from 'next/cache'
import { isPlainText } from '@/lib/inputValidation'
import { refundPlatformInvoice } from '@/lib/platformStripeInvoices'
import { platformStripeConfig, resyncPlatformSubscription } from '@/lib/stripeBilling'
import { recordPlatformAction, type PlatformActionResult } from './activity'
import { isPlatformId, platformAdminContext } from './platformData'

export async function resyncPlatformBilling(accountId: string): Promise<PlatformActionResult> {
  const { db, actorId } = await platformAdminContext()
  const config = platformStripeConfig()
  if (!config || !isPlatformId(accountId)) return { error: 'Stripe is niet beschikbaar.' }
  return recordPlatformAction(db, { actor_id: actorId, target_kind: 'account', target_id: accountId, action: 'stripe_subscription_resynced' }, async () => {
    if (!await resyncPlatformSubscription(config, accountId)) return { error: 'De gekoppelde Stripe-gegevens konden niet worden bevestigd.' }
    revalidatePath('/admin', 'layout')
    return { message: 'De abonnementsstatus is bijgewerkt vanuit Stripe.' }
  })
}

export async function refundInvoice(accountId: string, invoiceId: string, amount: number, _: PlatformActionResult, form: FormData): Promise<PlatformActionResult> {
  const { db, actorId } = await platformAdminContext()
  const config = platformStripeConfig()
  const reason = form.get('reason')
  if (!config || !isPlatformId(accountId) || !/^in_[A-Za-z0-9]{1,120}$/.test(invoiceId) ||
      !Number.isSafeInteger(amount) || amount <= 0 ||
      !isPlainText(reason, 200) || !reason.trim() || form.get('confirmation') !== 'TERUGBETALEN') {
    return { error: 'Controleer de factuur en typ TERUGBETALEN om te bevestigen.' }
  }
  const { data: billing, error } = await db.from('kapper_billing').select('stripe_customer,stripe_subscription')
    .eq('owner_id', accountId).maybeSingle()
  if (error || !billing?.stripe_customer || !billing.stripe_subscription) return { error: 'Er is geen geldig gekoppeld Stripe-abonnement.' }
  const { stripe_customer: customer, stripe_subscription: subscription } = billing
  return recordPlatformAction(db, { actor_id: actorId, target_kind: 'account', target_id: accountId, action: 'stripe_credit_refund',
    details: { reason: reason.trim(), invoice: invoiceId, amount } }, async () => {
    if (!await refundPlatformInvoice(config, customer, subscription, invoiceId, amount)) {
      return { error: 'De factuur is gewijzigd of komt niet in aanmerking voor een volledige terugbetaling via BARBR.' }
    }
    revalidatePath('/admin/platform/abonnementen/' + accountId)
    return { message: 'Stripe heeft de creditnota met terugbetaling geaccepteerd.' }
  })
}
