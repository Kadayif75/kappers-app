import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { usesEmailLink, validSalonSlug } from '@/lib/supabase/registration'
import { canReceiveEmail, invitationMessage, mailConfig, sendMail } from '@/lib/mail'
import { otpStore } from '@/lib/otpStore'

export async function POST(request: Request) {
  try {
    const supabaseAdmin = createAdminClient()
    const body = await request.json().catch(() => null)
    const { email, password, firstName, lastName, salonName, phoneNumber, country, kvkNumber,
      employees = [], otpCode } = body ?? {}
    const slug = typeof body?.slug === 'string' ? body.slug.trim().toLowerCase() : ''
    const validText = (value: unknown) => typeof value === 'string' && value.length <= 150 && !/[<>]/.test(value)
    if (![firstName, lastName, email, salonName, phoneNumber, country, kvkNumber ?? ''].every(validText) ||
        !salonName.trim() || !validSalonSlug(slug) || !Array.isArray(employees) || employees.length > 40 ||
        employees.some(emp => !validText(emp?.name) || !emp.name.trim() || !validText(emp.email) || !emp.email.trim()) ||
        new Set(employees.map(emp => emp.email.trim().toLowerCase())).size !== employees.length) {
      return NextResponse.json({ error: 'Controleer de salongegevens, boekingslink en uitnodigingen.' }, { status: 400 })
    }

    const normalizedEmail = email.trim().toLowerCase()
    const viaLink = usesEmailLink()
    const validAddresses = await Promise.all(employees.map(emp => canReceiveEmail(emp.email.trim().toLowerCase())))
    if (validAddresses.includes(false)) {
      return NextResponse.json({ error: 'Controleer de e-mailadressen van de medewerkers.' }, { status: 400 })
    }
    let userId = ''
    if (viaLink) {
      const db = await createClient()
      const { data: { user } } = await db.auth.getUser()
      if (!user?.email_confirmed_at || user.email?.toLowerCase() !== normalizedEmail) {
        return NextResponse.json({ error: 'Bevestig eerst je e-mailadres en log opnieuw in.' }, { status: 401 })
      }
      userId = user.id
    } else {
      if (typeof otpCode !== 'string' || !/^\d{6}$/.test(otpCode) || typeof password !== 'string' || password.length < 6 ||
          !await otpStore.verify(normalizedEmail, otpCode)) {
        return NextResponse.json({ error: 'Controleer je wachtwoord en verificatiecode. Vraag zo nodig een nieuwe code aan.' }, { status: 400 })
      }
    }

    if (!viaLink) {
      const { data, error } = await supabaseAdmin.auth.admin.createUser({
        email: normalizedEmail, password, email_confirm: true,
        user_metadata: { first_name: firstName, last_name: lastName },
      })
      if (error || !data.user) {
        return NextResponse.json({ error: 'Account aanmaken mislukt. Controleer je e-mailadres en wachtwoord.' }, { status: 400 })
      }
      userId = data.user.id
    }

    // The salon, owner membership, settings and invitations are created together.
    const { data: salonId, error: salonError } = await supabaseAdmin.rpc('register_salon', {
      p_owner: userId, p_name: salonName.trim(), p_slug: slug, p_phone: phoneNumber,
      p_country: country, p_kvk: kvkNumber || null, p_address: '', p_invites: employees,
    })
    if (salonError || !salonId) {
      if (!viaLink && salonError?.code && /^[0-9A-Z]{5}$/.test(salonError.code)) {
        await supabaseAdmin.auth.admin.deleteUser(userId)
      }
      const error = salonError?.code === '23505' ? 'Deze boekingslink of uitnodiging is al in gebruik.'
        : 'Salon aanmaken mislukt. Controleer of je al een salon hebt.'
      return NextResponse.json({ error }, { status: 409 })
    }
    if (viaLink) return NextResponse.json({ success: true, salonId })

    const config = mailConfig()
    const welcome = sendMail({
      to: normalizedEmail, subject: `Welkom bij Kappers App, ${firstName}!`,
      title: `Welkom, ${firstName}!`,
      description: 'Je salon is aangemaakt. Je kunt nu inloggen en je team, behandelingen en openingstijden instellen.',
      details: [
        ['Salon', salonName], ['Eigenaar', [firstName, lastName].filter(Boolean).join(' ')],
        ['Boekingspagina', `${config?.origin}/${slug}`], ['Uitnodigingen', String(employees.length)],
      ],
      action: { label: 'Naar je dashboard', path: '/admin/agenda' },
    }, 'welcome/' + salonId)

    async function sendInvitations() {
      if (!employees.length) return true
      const { data: invitations } = await supabaseAdmin.from('salon_invitations')
        .select('email,name,token').eq('salon_id', salonId).eq('status', 'pending')
      if (!invitations || invitations.length !== employees.length) return false
      return sendMail(invitations.map(invite => invitationMessage(invite, salonName)), 'registration/' + salonId)
    }

    // Registration is already committed. Mail issues must never prompt a second registration.
    const [welcomed, invited] = await Promise.all([welcome, sendInvitations().catch(() => false)])
    return NextResponse.json({ success: true, salonId, welcomed, invited })
  } catch {
    return NextResponse.json({ error: 'De registratie kon niet worden voltooid.' }, { status: 500 })
  }
}
