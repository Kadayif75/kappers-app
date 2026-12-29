'use client'
import { Translated } from '@/components/LanguageProvider'

import Image from 'next/image'
import { useState, type FormEvent } from 'react'
import { prepareVerification, verifyAccount } from '@/services/accountAuth'
import styles from '../../setup.module.css'

export default function PlatformVerification() {
  const [factor, setFactor] = useState<{ id: string; qr?: string }>()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function prepare() {
    setBusy(true)
    setError('')
    try {
      setFactor(await prepareVerification())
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
      const { ok } = await verifyAccount(factor.id, code)
      if (!ok) throw Error()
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
