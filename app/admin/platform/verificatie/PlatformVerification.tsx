'use client'
import { Translated } from '@/components/LanguageProvider'

import Image from 'next/image'
import { useState, type FormEvent } from 'react'
import { createClient } from '@/lib/supabase/client'
import styles from '../../setup.module.css'

export default function PlatformVerification() {
  const [factor, setFactor] = useState<{ id: string; qr?: string }>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function prepare() {
    setBusy(true)
    setError('')
    try {
      const { mfa } = createClient().auth
      const { data, error } = await mfa.listFactors()
      if (error) throw error
      const verified = data.totp[0]
      if (verified) {
        setFactor({ id: verified.id })
        return
      }
      for (const candidate of data.all) {
        if (candidate.factor_type === 'totp' && candidate.status === 'unverified') {
          const removed = await mfa.unenroll({ factorId: candidate.id })
          if (removed.error) throw removed.error
        }
      }
      const enrolled = await mfa.enroll({ factorType: 'totp', issuer: 'BARBR' })
      if (enrolled.error) throw enrolled.error
      setFactor({ id: enrolled.data.id, qr: enrolled.data.totp.qr_code })
    } catch {
      setError('Tweestapsverificatie kon niet worden voorbereid. Probeer het opnieuw.')
    } finally {
      setBusy(false)
    }
  }

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!factor) return
    const code = String(new FormData(event.currentTarget).get('code') ?? '')
    if (!/^[0-9]{6}$/.test(code)) return
    setBusy(true)
    setError('')
    try {
      const { error } = await createClient().auth.mfa.challengeAndVerify({ factorId: factor.id, code })
      if (error) throw error
      window.location.replace('/admin/platform')
    } catch {
      setError('Gebruik de huidige code uit je authenticator-app en probeer opnieuw.')
    } finally {
      setBusy(false)
    }
  }

  return <section className={styles.content}>
    {factor ? <form className={styles.questions} onSubmit={verify}>
      {factor.qr && <>
        <p><Translated value={"Scan de QR-code met je authenticator-app."} /></p>
        <Image src={factor.qr} alt="QR-code voor je authenticator-app" unoptimized width={192} height={192} />
      </>}
      <label><Translated value={"Code uit je authenticator-app"} />
        <input type="text" name="code" autoComplete="one-time-code" inputMode="numeric"
          pattern="[0-9]{6}" maxLength={6} disabled={busy} required />
      </label>
      <button className="button button-primary" disabled={busy}><Translated value={"Verifiëren"} /></button>
    </form> : <button className={`button button-primary ${styles.billing}`} disabled={busy} onClick={() => void prepare()}>
      <Translated value={"Authenticator gebruiken"} />
    </button>}
    {error && <p className={styles.feedback} role="alert">{error}</p>}
  </section>
}
