'use client'

import { apiFetch } from '@/services/http'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import Link from 'next/link'
import { ArrowRight, ArrowUpRight, Eye, EyeOff, Mail } from 'lucide-react'
import shell from '../../admin/barbr.module.css'
import styles from './register.module.css'
import { LanguageSelect, useLanguage, useLocalizedCopy } from '@/components/LanguageProvider'
import { bookingCopy } from '@/lib/bookingCopy'
import { authCopy } from '../authCopy'

export default function RegisterForm({ viaLink }: { viaLink: boolean }) {
  const { language, preference } = useLanguage()
  const copy = useLocalizedCopy(authCopy)
  const common = useLocalizedCopy(bookingCopy)
  const [details, setDetails] = useState({ firstName: '', lastName: '', email: '', password: '' })
  const [phase, setPhase] = useState<'account' | 'code' | 'link'>('account')
  const [code, setCode] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [busy, setBusy] = useState(false)
  const [cooldown, setCooldown] = useState(0)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const heading = useRef<HTMLHeadingElement>(null)
  const codeField = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (phase === 'code') codeField.current?.focus()
    if (phase === 'link') heading.current?.focus()
  }, [phase])

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = setTimeout(() => setCooldown(seconds => seconds - 1), 1000)
    return () => clearTimeout(timer)
  }, [cooldown])

  function update(field: keyof typeof details, value: string) {
    setDetails(current => ({ ...current, [field]: value }))
    setError('')
  }

  async function submitRegistration(resend = false) {
    if (busy) return
    const email = details.email.trim().toLowerCase()
    const sendingCode = !viaLink && (phase === 'account' || resend)
    setBusy(true)
    setError('')
    setNotice('')
    try {
      if (new TextEncoder().encode(details.password).length > 72) {
        throw new Error('Gebruik een korter wachtwoord.')
      }
      const response = await apiFetch(sendingCode ? '/api/send-otp' : '/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sendingCode ? { email } : { ...details, email, otpCode: code, languagePreference: preference }),
      })
      const result = await response.json()
      if (!response.ok || !result.success) throw new Error(language === 'nl' ? result.error || copy.registrationError
        : response.status === 429 ? common.rateLimited : copy.registrationError)

      if (sendingCode) {
        setCode('')
        setCooldown(60)
        setPhase('code')
        if (resend) {
          codeField.current?.focus()
          setNotice('Er is een nieuwe code verstuurd.')
        }
      } else if (result.confirmationRequired) {
        setDetails(current => ({ ...current, password: '' }))
        setPhase('link')
      } else {
        window.location.assign(result.signedIn ? '/admin/welkom' : '/login?registered=true')
      }
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Aanmelden mislukt. Probeer het opnieuw.')
    } finally {
      setBusy(false)
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    void submitRegistration()
  }

  return (
    <main className={styles.page}>
      <header className={styles.top}>
        <Link aria-label="BARBR home" href="/" className={shell.brand}>BARBR</Link>
        <div className={styles.topActions}>
          <LanguageSelect />
          <Link href="/login" className={styles.login}>{common.login} <ArrowUpRight size={15} aria-hidden="true" /></Link>
        </div>
      </header>

      <div className={styles.workspace}>
        <section className={styles.panel} aria-labelledby="registration-title">
          <div className={styles.intro}>
            <h1 id="registration-title" tabIndex={-1} ref={heading}>
              {phase === 'account' ? copy.createAccount : copy.confirmEmail}
            </h1>
            <p>{phase === 'account' ? copy.connectSalon : phase === 'code' ? common.enterCode : copy.openLink}</p>
          </div>
          {error && <p className={styles.error} role="alert">{error}</p>}
          {notice && <p className={styles.notice} role="status">{notice}</p>}
          {phase === 'link' ? <>
            <div className={styles.recipient}><Mail size={18} aria-hidden="true" /><strong>{details.email}</strong></div>
            <div className={styles.actions}><Link className={styles.primary} href="/login?registered=true">{copy.goToLogin} <ArrowRight size={16} aria-hidden="true" /></Link></div>
          </> : <form onSubmit={submit}>
            <fieldset disabled={busy} className={styles.fields}>
              {phase === 'account' ? <>
                <div className={styles.pair}>
                  <label>{copy.firstName}<input name="firstName" autoComplete="given-name" maxLength={100} value={details.firstName}
                    onChange={event => update('firstName', event.target.value)} required /></label>
                  <label>{copy.lastName}<input name="lastName" autoComplete="family-name" maxLength={100} value={details.lastName}
                    onChange={event => update('lastName', event.target.value)} required /></label>
                </div>
                <label>{common.email}<input type="email" name="email" autoComplete="email" maxLength={254} value={details.email}
                  onChange={event => update('email', event.target.value)} required /></label>
                <label htmlFor="register-password">{copy.password}</label>
                <div className={styles.password}>
                  <input id="register-password" type={showPassword ? 'text' : 'password'} name="password"
                    autoComplete="new-password" minLength={8} value={details.password}
                    onChange={event => update('password', event.target.value)} required aria-describedby="password-hint" />
                  <button type="button" className={styles.icon} onClick={() => setShowPassword(value => !value)}
                    aria-label={showPassword ? copy.hidePassword : copy.showPassword}>
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
                <p id="password-hint" className={styles.hint}>{copy.passwordLength}</p>
              </> : <>
                <div className={styles.recipient}><Mail size={18} aria-hidden="true" /><strong>{details.email}</strong></div>
                <label>{common.code}<input ref={codeField} className={styles.code} name="otp" type="text" inputMode="numeric"
                  autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} required value={code}
                  onChange={event => { setCode(event.target.value.replace(/\D/g, '')); setError('') }} /></label>
                <button className={styles.textButton} type="button" onClick={() => {
                  setError('')
                  setNotice('')
                  setPhase('account')
                }}>{copy.editEmail}</button>
                <button className={styles.textButton} type="button" disabled={cooldown > 0}
                  onClick={() => void submitRegistration(true)}>
                  {cooldown > 0 ? copy.resend(cooldown) : common.resendCode}
                </button>
              </>}
            </fieldset>
            <div className={styles.actions}>
              <button className={styles.primary} type="submit" disabled={busy || (phase === 'code' && code.length !== 6)}>
                {busy ? common.waiting : phase === 'code' ? copy.confirmAccount : viaLink ? copy.create : common.sendCode}
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </form>}
        </section>
      </div>
    </main>
  )
}
