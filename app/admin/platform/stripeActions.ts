'use server'

import { revalidatePath } from 'next/cache'
import { isContactEmail } from '@/lib/emailValidation'
import { mailConfig, sendMail } from '@/lib/mail'
import { readPlanOptions } from '@/lib/supabase/subscription'
import { planFits, readPlanPreference } from '@/lib/subscription'
import { changeStripeSubscription, platformStripeConfig, startStripeCheckout } from '@/lib/stripeBilling'
import { accountAccess, isPlatformId, platformAdminContext } from './platformData'
import { recordPlatformAction, type PlatformActionResult } from './activity'

export async function managePlatformBilling(accountId: string, _: PlatformActionResult, form: FormData): Promise<PlatformActionResult> {
  const { db, actorId } = await platformAdminContext()
  const config = platformStripeConfig()
  if (!config) return { error: 'Stripe-beheer is nog niet ingericht voor deze omgeving.' }
  const operation = form.get('operation')
  if (!isPlatformId(accountId) || (operation !== 'checkout' && operation !== 'send' && operation !== 'change' &&
    operation !== 'cancel' && operation !== 'resume')) return { error: 'Ongeldige abonnementsactie.' }
  const { data: account, error } = await db.auth.admin.getUserById(accountId)
  const user = account?.user
  if (error || !user) return { error: 'Het account kon niet worden gevonden.' }
  const email = user.email
  const target = { actor_id: actorId, target_kind: 'account' as const, target_id: user.id }
  const refresh = () => {
    revalidatePath('/admin/platform')
    revalidatePath('/admin/platform/abonnementen/' + user.id)
    revalidatePath('/admin/abonnement')
  }

  if (operation === 'cancel' || operation === 'resume') {
    return recordPlatformAction(db, { ...target, action: operation === 'cancel' ? 'stripe_cancel_scheduled' : 'stripe_cancel_removed' },
      async id => {
        const result = await changeStripeSubscription(config, user.id, id, { cancel: operation === 'cancel' })
        refresh()
        return result
      })
  }

  const planId = readPlanPreference(form.get('plan'))
  if (!planId) return { error: 'Kies een geldig pakket.' }
  const { plans, usage } = await readPlanOptions(user.id)
  const plan = plans.find(item => item.id === planId)
  if (!plan || !planFits(plan, usage)) return { error: 'Dit pakket biedt te weinig ruimte voor het team of de vestigingen.' }
  if (operation === 'change') {
    return recordPlatformAction(db, { ...target, action: 'stripe_plan_changed' }, async id => {
      const result = await changeStripeSubscription(config, user.id, id, { plan: planId })
      refresh()
      return result
    })
  }

  const cycle = form.get('cycle')
  if (cycle !== 'month' && cycle !== 'year') return { error: 'Kies een betaalperiode.' }
  if (accountAccess(user) !== 'Actief' || !isContactEmail(email)) return { error: 'De klant heeft een actief account met een bevestigd e-mailadres nodig.' }
  if (operation === 'send' && !mailConfig()) return { error: 'De e-mailverzending is nog niet ingericht.' }

  return recordPlatformAction(db, { ...target, action: 'stripe_checkout_created' }, async id => {
    const result = await startStripeCheckout(config, { id: user.id, email }, planId, cycle, false)
    refresh()
    if (!result.url) return result
    if (operation === 'checkout') return { url: result.url, message: 'Betaallink gemaakt. De klant rondt de betaling af via Stripe.' }
    const accepted = await sendMail({
      to: email, subject: 'Bevestig je BARBR-abonnement', title: 'Bevestig je abonnement',
      description: 'Open de betaallink om je pakket en de betaalperiode te controleren en je abonnement te bevestigen.',
      details: [['Pakket', plan.name], ['Betaalperiode', cycle === 'month' ? 'Maandelijks' : 'Jaarlijks']],
      action: { label: 'Bekijk en betaal in Stripe', stripeCheckoutUrl: result.url },
      footnote: 'Je abonnement wordt actief nadat Stripe je betaling heeft bevestigd.',
    }, 'platform-checkout/' + id)
    return accepted ? { url: result.url, message: 'De betaallink is aangeboden voor verzending.' }
      : { url: result.url, error: 'De betaallink is gemaakt. Kopieer hem om te delen, want de e-mail kon niet worden verzonden.' }
  })
}
