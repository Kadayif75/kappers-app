'use client'
import { apiFetch } from '@/services/http'
import { Translated, useLanguage } from '@/components/LanguageProvider'
import BookingLayout from '@/components/BookingLayout'
import ui from '@/components/booking.module.css'
import { useEffect, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'

function InviteContent() {
  const { translate } = useLanguage()
  const searchParams = useSearchParams()
  const legacyToken = searchParams.get('token')
  const [token, setToken] = useState('')
  const router = useRouter()

  const [invitation, setInvitation] = useState<{ name: string; email: string } | null>(null)
  const [loading, setLoading] = useState(true)
  const [password, setPassword] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    async function verifyToken() {
      const code = new URLSearchParams(window.location.hash.slice(1)).get('token') || legacyToken
      if (!code) {
        setErrorMsg('Geen geldige uitnodigingscode gevonden in de link.')
        setLoading(false)
        return
      }

      try {
        const res = await apiFetch('/api/accept-invite', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ token: code, preview: true }),
        })
        const data = await res.json()

        if (!res.ok || !data.success) {
          setErrorMsg(data.error || 'Deze uitnodiging is niet meer geldig of al geaccepteerd.')
        } else {
          setToken(code)
          setInvitation(data.invitation)
        }
      } catch {
        setErrorMsg('Kon de uitnodiging niet verifiëren. Controleer je internetverbinding.')
      } finally {
        setLoading(false)
      }
    }

    verifyToken()
  }, [legacyToken])

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password.length < 6) {
      setErrorMsg('Wachtwoord moet minimaal 6 tekens lang zijn.')
      return
    }

    setIsSubmitting(true)
    setErrorMsg(null)

    try {
      const res = await apiFetch('/api/accept-invite', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: token,
          password: password
        })
      })

      const data = await res.json()

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Er is iets misgegaan bij het activeren van je account.')
      }

      setSuccess(true)
      setTimeout(() => {
        router.push('/login')
      }, 2500)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Account activeren is mislukt.')
      setIsSubmitting(false)
    }
  }

  if (loading) return <p role="status"><Translated value={"Uitnodiging controleren…"} /></p>
  return <>
    <h1>{translate(success ? 'Account geactiveerd' : 'Teamuitnodiging')}</h1>
    {errorMsg && <p className={ui.notice} role="alert">{translate(errorMsg)}</p>}
    {success ? <p><Translated value={"Welkom bij het team! Je wordt doorgestuurd naar het inlogscherm."} /></p> : invitation && <>
      <p><Translated value={"Welkom,"} /> {invitation.name}<Translated value={". Kies een wachtwoord of gebruik het wachtwoord van je bestaande account."} /></p>
      <form className={ui.form} onSubmit={handleAccept}>
        <label><Translated value={"E-mailadres"} /><input type="email" value={invitation.email} disabled /></label>
        <label><Translated value={"Wachtwoord"} /><input type="password" value={password} required placeholder={translate('Minimaal 6 tekens')} onChange={event => {
          setPassword(event.target.value)
          if (errorMsg) setErrorMsg(null)
        }} /></label>
        <div className={ui.actions}><button className={ui.primary} disabled={isSubmitting}>{translate(isSubmitting ? 'Bezig met activeren…' : 'Uitnodiging accepteren')}</button></div>
      </form>
    </>}
  </>
}

export default function InvitePage() {
  return <BookingLayout><Suspense fallback={<p role="status"><Translated value={"Uitnodiging controleren…"} /></p>}><InviteContent /></Suspense></BookingLayout>
}
