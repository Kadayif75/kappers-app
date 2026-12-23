'use server'

import { randomUUID } from 'node:crypto'
import { revalidatePath } from 'next/cache'
import { canReceiveEmail, isContactEmail } from '@/lib/emailValidation'
import { mailConfig, sendMail } from '@/lib/mail'
import { accountAccess, isPlatformId, platformAdminContext } from './platformData'
import { recordPlatformAction, type PlatformActionResult } from './activity'

export async function invitePlatformAccount(_: PlatformActionResult, form: FormData): Promise<PlatformActionResult> {
  const { db, actorId } = await platformAdminContext()
  const input = form.get('email')
  const email = typeof input === 'string' ? input.trim().toLowerCase() : ''
  if (!mailConfig()) return { error: 'De e-mailverzending is nog niet ingericht.' }
  if (!isContactEmail(email) || !await canReceiveEmail(email)) return { error: 'Gebruik een bereikbaar e-mailadres.' }

  return recordPlatformAction(db, { actor_id: actorId, target_kind: 'account', action: 'account_invited' }, async operation => {
    const { data, error } = await db.auth.admin.generateLink({ type: 'invite', email })
    if (error || !data.user || data.user.email?.toLowerCase() !== email || data.user.email_confirmed_at ||
      data.user.app_metadata.barbr_platform_admin === true || !data.properties?.hashed_token) {
      return { error: 'De uitnodiging kon niet worden gemaakt. Controleer of dit account al bestaat.' }
    }
    const sent = await sendMail({
      to: email, subject: 'Activeer je BARBR-account', title: 'Activeer je BARBR-account',
      description: 'Bevestig je e-mailadres en kies een wachtwoord om je account te activeren.',
      action: { label: 'Account activeren', path: '/login?uitnodiging=1#herstel=' + encodeURIComponent(data.properties.hashed_token) },
      footnote: 'Deel deze persoonlijke activatielink met niemand.',
    }, 'platform-invite/' + operation)
    revalidatePath('/admin/platform')
    return sent ? { targetId: data.user.id, message: 'De uitnodiging is aangeboden voor verzending.' }
      : { targetId: data.user.id, error: 'Het account is aangemaakt, maar de uitnodiging kon niet worden verzonden.' }
  })
}

export async function managePlatformAccount(accountId: string, _: PlatformActionResult, form: FormData): Promise<PlatformActionResult> {
  const { db, actorId } = await platformAdminContext()
  const action = form.get('operation')
  if (!isPlatformId(accountId) || (action !== 'block' && action !== 'unblock' && action !== 'recovery')) {
    return { error: 'Ongeldige accountactie.' }
  }
  const { data, error } = await db.auth.admin.getUserById(accountId)
  const user = data?.user
  if (error || !user) return { error: 'Het account kon niet worden gevonden.' }
  if (user.id === actorId || user.app_metadata.barbr_platform_admin === true) {
    return { error: 'Beheer je eigen account via je persoonlijke beveiligingsinstellingen.' }
  }
  const blocked = accountAccess(user) === 'Geblokkeerd'
  if (action === 'block' && blocked) return { message: 'Dit account is al geblokkeerd.' }
  if (action === 'unblock' && !blocked) return { message: 'Dit account kan al inloggen.' }

  if (action === 'recovery') {
    const email = user.email
    if (blocked || !user.email_confirmed_at || !isContactEmail(email)) {
      return { error: 'Wachtwoordherstel is alleen beschikbaar voor een bevestigd account dat kan inloggen.' }
    }
    if (!mailConfig()) return { error: 'De e-mailverzending is nog niet ingericht.' }
    const cooldown = await db.rpc('kapper_set_otp', { p_email: 'platform-recovery:' + user.id, p_digest: randomUUID() })
    if (cooldown.error) return { error: 'Wachtwoordherstel is tijdelijk niet beschikbaar.' }
    if (!cooldown.data) return { error: 'Wacht een minuut voordat je een nieuwe herstellink aanvraagt.' }

    return recordPlatformAction(db, { actor_id: actorId, target_kind: 'account', target_id: user.id, action: 'account_recovery' },
      async operation => {
        const { data: link, error } = await db.auth.admin.generateLink({ type: 'recovery', email })
        if (error || link.user?.id !== user.id || !link.properties?.hashed_token) return { error: 'De herstellink kon niet worden gemaakt.' }
        const sent = await sendMail({
          to: email, subject: 'Stel je BARBR-wachtwoord opnieuw in', title: 'Nieuw wachtwoord instellen',
          description: 'Met de knop hieronder kies je een nieuw wachtwoord voor BARBR.',
          action: { label: 'Wachtwoord wijzigen', path: '/login?herstel=1#herstel=' + encodeURIComponent(link.properties.hashed_token) },
          footnote: 'Deel deze persoonlijke herstellink met niemand.',
        }, 'platform-recovery/' + operation)
        return sent ? { message: 'De herstellink is aangeboden voor verzending.' } : { error: 'De herstellink kon niet worden verzonden.' }
      })
  }

  return recordPlatformAction(db, {
    actor_id: actorId, target_kind: 'account', target_id: user.id, action: action === 'block' ? 'account_blocked' : 'account_unblocked',
  }, async () => {
    const { error } = await db.auth.admin.updateUserById(user.id, { ban_duration: action === 'block' ? '87600h' : 'none' })
    if (error && (error.status ?? 500) >= 500) throw error
    if (error) return { error: 'De aanmeldstatus kon niet worden gewijzigd.' }
    revalidatePath('/admin/platform/accounts/' + user.id)
    revalidatePath('/admin/platform')
    return { message: action === 'block' ? 'Nieuwe aanmeldingen zijn geblokkeerd.' : 'Dit account kan weer inloggen.' }
  })
}
