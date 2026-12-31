'use server'

import { revalidatePath } from 'next/cache'
import { isContactEmail } from '@/lib/emailValidation'
import { mailConfig, sendMail } from '@/lib/mail'
import { readFlexUsage } from '@/lib/supabase/subscription'
import { flexCapacity, flexQuote, readFlexNeeds } from '@/lib/subscription'
import { changeFlexCapacity, endStripeSubscription, linkExistingStripeSubscription, platformStripeConfig,
  scheduleStripeCancellation, startStripeCheckout } from '@/lib/stripeBilling'
import { accountAccess, isPlatformId, platformAdminContext } from './platformData'
import { recordPlatformAction, type PlatformActionResult } from './activity'

export async function managePlatformBilling(accountId: string, _: PlatformActionResult, form: FormData): Promise<PlatformActionResult> {
  const { db, actorId } = await platformAdminContext()
  const config = platformStripeConfig()
  if (!config) return { error: 'Stripe-beheer is nog niet ingericht voor deze omgeving.' }
  const operation = form.get('operation')
  if (!isPlatformId(accountId) || (operation !== 'checkout' && operation !== 'send' && operation !== 'change' &&
    operation !== 'cancel' && operation !== 'resume' && operation !== 'cancel_now' && operation !== 'unlink' && operation !== 'link')) {
    return { error: 'Ongeldige abonnementsactie.' }
  }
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

  if (operation === 'link' || operation === 'cancel_now' || operation === 'unlink') {
    const subscriptionId = form.get('subscriptionId')
    if (typeof subscriptionId !== 'string' || !/^sub_[A-Za-z0-9]{1,120}$/.test(subscriptionId.trim())) {
      return { error: 'Vul een geldig Stripe-abonnement-ID in.' }
    }
    if (operation === 'link') {
      if (form.get('confirmed') !== 'on' || accountAccess(user) !== 'Actief' || !isContactEmail(email)) {
        return { error: 'Bevestig de koppeling voor een actief account met een bevestigd e-mailadres.' }
      }
      return recordPlatformAction(db, { ...target, action: 'stripe_subscription_linked' }, async () => {
        const result = await linkExistingStripeSubscription(config, { id: user.id, email }, subscriptionId.trim())
        refresh()
        return result
      })
    }
    if ((operation === 'cancel_now' && form.get('confirmation') !== 'STOPPEN') ||
      (operation === 'unlink' && form.get('confirmed') !== 'on')) return { error: 'Bevestig de actie.' }
    return recordPlatformAction(db, {
      ...target, action: operation === 'cancel_now' ? 'stripe_canceled_now' : 'stripe_subscription_unlinked',
    }, async id => {
      const result = await endStripeSubscription(config, user.id, subscriptionId.trim(), id, operation === 'unlink')
      refresh()
      return result
    })
  }

  if (operation === 'cancel' || operation === 'resume') {
    return recordPlatformAction(db, { ...target, action: operation === 'cancel' ? 'stripe_cancel_scheduled' : 'stripe_cancel_removed' },
      async id => {
        const result = await scheduleStripeCancellation(config, user.id, id, operation === 'cancel')
        refresh()
        return result
      })
  }

  if (!config.flex) return { error: 'Het BARBR-abonnement is nog niet ingericht in Stripe.' }
  const needs = readFlexNeeds(Number(form.get('barbers')), Number(form.get('locations')))
  if (!needs) return { error: 'Controleer het aantal medewerkers en vestigingen.' }
  const usage = await readFlexUsage(user.id)
  const quote = flexQuote(needs)
  const capacity = flexCapacity(quote)
  if (capacity.barbers < usage.barbers || capacity.locations < usage.locations) return { error: 'Deze aantallen zijn lager dan het huidige gebruik.' }
  if (operation === 'change') {
    const previous = readFlexNeeds(Number(form.get('oldBarbers')), Number(form.get('oldLocations')))
    if (!previous || form.get('confirmed') !== 'on') return { error: 'Bevestig dat de klant akkoord is met de aangepaste aantallen.' }
    return recordPlatformAction(db, { ...target, action: 'stripe_plan_changed' }, async () => {
      const result = await changeFlexCapacity(config, user.id, needs, flexQuote(previous))
      refresh()
      return result
    })
  }

  if (accountAccess(user) !== 'Actief' || !isContactEmail(email)) return { error: 'De klant heeft een actief account met een bevestigd e-mailadres nodig.' }
  if (operation === 'send' && !mailConfig()) return { error: 'De e-mailverzending is nog niet ingericht.' }

  return recordPlatformAction(db, { ...target, action: 'stripe_checkout_created' }, async id => {
    const result = await startStripeCheckout(config, { id: user.id, email }, needs, false)
    refresh()
    if (!result.url) return result
    if (operation === 'checkout') return { url: result.url, message: 'Betaallink gemaakt. De klant rondt de betaling af via Stripe.' }
    const accepted = await sendMail({
      to: email, subject: 'Bevestig je BARBR-abonnement', title: 'Bevestig je abonnement',
      description: 'Open de betaallink om je aantallen en het maandbedrag te controleren en je abonnement te bevestigen.',
      details: [['Medewerkers', String(capacity.barbers)], ['Vestigingen', String(capacity.locations)],
        ['Maandbedrag incl. Nederlandse btw (indicatie)', new Intl.NumberFormat('nl-NL', { style: 'currency', currency: 'EUR' }).format(quote.total / 100)]],
      action: { label: 'Bekijk en betaal in Stripe', stripeCheckoutUrl: result.url },
      footnote: 'Je abonnement wordt actief nadat Stripe je betaling heeft bevestigd.',
    }, 'platform-checkout/' + id)
    return accepted ? { url: result.url, message: 'De betaallink is aangeboden voor verzending.' }
      : { url: result.url, error: 'De betaallink is gemaakt. Kopieer hem om te delen, want de e-mail kon niet worden verzonden.' }
  })
}
