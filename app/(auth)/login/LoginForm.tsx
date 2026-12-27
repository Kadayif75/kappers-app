'use client'

import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createClient } from '@/lib/supabase/client'
import { createClient as createRecoveryClient } from '@supabase/supabase-js'
import Link from 'next/link'
import { Eye, EyeOff, Moon, Sun } from 'lucide-react'
import shell from '../../admin/barbr.module.css'
import styles from './login.module.css'
import { setTheme, useLightTheme } from '@/lib/theme'
import { LanguageSelect, useLanguage, useLocalizedCopy } from '@/components/LanguageProvider'
import { bookingCopy } from '@/lib/bookingCopy'
import { authCopy } from '../authCopy'

const configured = Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY)

export default function LoginForm({ recovery = false, invitation = false, registered = false, mailWarning, accountNotice }: {
  mailWarning?: string; recovery?: boolean; invitation?: boolean; registered?: boolean; accountNotice?: string
}) {
  const { language } = useLanguage()
  const copy = useLocalizedCopy(authCopy)
  const common = useLocalizedCopy(bookingCopy)
  const [mode, setMode] = useState<'login' | 'request' | 'recovery' | 'code'>(recovery ? 'recovery' : 'login')
  // Keep the password in memory only for the current challenge.
  const challengePassword = useRef('')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [codeCaret, setCodeCaret] = useState(0)
  const [showPassword, setShowPassword] = useState(false)
  const light = useLightTheme()
  const [error, setError] = useState('')
  const warning = mailWarning === 'invites' ? ' Niet alle uitnodigingen zijn verzonden. Verstuur ze opnieuw via Team.'
    : mailWarning === 'welcome' ? ' De welkomstmail kon niet worden verstuurd.' : ''
  const [notice, setNotice] = useState(registered ? 'Je account is aangemaakt. Je kunt nu inloggen.' + warning : accountNotice ?? '')
  const [loading, setLoading] = useState(false)
  const [recoveryState, setRecoveryState] = useState<'waiting' | 'ready' | 'token' | 'invalid'>(configured ? 'waiting' : 'invalid')

  useEffect(() => {
    if (!recovery || !configured) return
    const supabase = createClient()
    const { data: { subscription } } = supabase.auth.onAuthStateChange(event => {
      if (event === 'PASSWORD_RECOVERY') setRecoveryState('ready')
      if (event === 'INITIAL_SESSION') {
        // Only consume the recovery token when the user submits a new password.
        const token = new URLSearchParams(window.location.hash.slice(1)).get('herstel')
        setRecoveryState(current => token ? 'token' : current === 'waiting' ? 'invalid' : current)
      }
    })
    return () => subscription.unsubscribe()
  }, [recovery])

  function changeMode(next: 'login' | 'request') {
    challengePassword.current = ''
    setCode('')
    setCodeCaret(0)
    setMode(next)
    setShowPassword(false)
    setError('')
    setNotice('')
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    setNotice('')
    const form = new FormData(event.currentTarget)
    const password = String(form.get('password') ?? '')
    const address = email.trim()
    setLoading(true)
    try {
      if (!configured) {
        throw new Error('Inloggen is niet beschikbaar zolang de Supabase-instellingen ontbreken.')
      }

      const supabase = createClient()
      if (mode === 'request') {
        const response = await fetch('/api/password-recovery', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ email: address }),
        })
        const result = await response.json()
        if (!response.ok) throw new Error(result.error || 'De herstellink kon niet worden aangevraagd.')
        if (result.useSupabase) {
          const { error } = await supabase.auth.resetPasswordForEmail(address, {
            redirectTo: new URL('/login?herstel=1', window.location.origin).href,
          })
          if (error) throw new Error('De herstellink kon niet worden aangevraagd. Probeer het opnieuw.')
        }
        setNotice('Als er een account met dit e-mailadres bestaat, ontvang je een herstellink.')
        return
      }

      if (mode === 'recovery') {
        if (recoveryState !== 'ready' && recoveryState !== 'token') return
        if (password !== form.get('confirmation')) throw new Error('De wachtwoorden komen niet overeen.')
        const token = recoveryState === 'token' ? new URLSearchParams(window.location.hash.slice(1)).get('herstel') : null
        if (recoveryState === 'token' && !token) {
          setRecoveryState('invalid')
          return
        }
        const auth = token ? createRecoveryClient(
          process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
          { auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false } },
        ).auth : supabase.auth
        if (token) {
          const { error, data } = await auth.verifyOtp({ type: invitation ? 'invite' : 'recovery', token_hash: token })
          if (error || !data.session) {
            setRecoveryState('invalid')
            return
          }
        }
        const { error } = await auth.updateUser({ password })
        await auth.signOut({ scope: 'local' })
        if (error) {
          setRecoveryState('invalid')
          throw new Error('Het wachtwoord kon niet worden gewijzigd. Vraag een nieuwe link aan en kies een sterker wachtwoord.')
        }
        setRecoveryState('invalid')
        changeMode('login')
        setNotice(invitation ? 'Je BARBR-account is geactiveerd. Je kunt nu inloggen.' : 'Je wachtwoord is gewijzigd. Je kunt nu inloggen.')
        window.history.replaceState(null, '', '/login')
        return
      }

      const response = await fetch('/api/login', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: address, password: mode === 'code' ? challengePassword.current : password,
          code: mode === 'code' ? form.get('code') : undefined, registered,
        }),
      })
      const result = await response.json()
      if (!response.ok) throw new Error(language === 'nl' ? result.error || copy.loginError
        : response.status === 429 ? common.rateLimited : mode === 'code' ? common.invalidCode : copy.loginError)
      if (result.requiresCode) {
        challengePassword.current = password
        setMode('code')
        setNotice(copy.deviceSent)
        return
      }
      challengePassword.current = ''
      if (result.theme) setTheme(result.theme)
      window.location.replace(result.destination)
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Er ging iets mis. Probeer het opnieuw.')
    } finally {
      setLoading(false)
    }
  }

  const title = mode === 'code' ? copy.verifyDevice
    : mode === 'login' ? common.login : mode === 'request' ? copy.forgot : copy.newPassword
  return (
    <main className={styles.page}>
      <header className={styles.top}>
        <Link aria-label="BARBR home" href="/" className={shell.brand}>BARBR</Link>
        <div className={styles.topActions}>
          <LanguageSelect />
          <button type="button" className={styles.theme} aria-label={light ? copy.dark : copy.light} onClick={() => setTheme(light ? 'dark' : 'light')}>
            {light ? <Moon size={16} /> : <Sun size={16} />}
          </button>
        </div>
      </header>
      <div className={styles.content}>
        <h1>{title}</h1>
        {error ? <p className={styles.error} role="alert">{error}</p> : null}
        {notice ? <p className={styles.notice} role="status">{notice}</p> : null}
        {mode !== 'recovery' || recoveryState === 'ready' || recoveryState === 'token' ? (
          <form key={mode} onSubmit={submit}>
            {mode === 'login' || mode === 'request' ? (
              <div className={styles.field}>
                <label htmlFor="login-email">{common.email}</label>
                <input id="login-email" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required />
              </div>
            ) : null}
            {mode === 'login' || mode === 'recovery' ? (
              <div className={styles.field}>
                <div className={styles.fieldHeading}>
                  <label htmlFor="login-password">{mode === 'login' ? copy.password : copy.newPassword}</label>
                  {mode === 'login' ? <button className={styles.subtle} type="button" onClick={() => changeMode('request')}>{copy.forgotShort}</button> : null}
                </div>
                <div className={styles.password}>
                  <input id="login-password" name="password" type={showPassword ? 'text' : 'password'}
                    autoComplete={mode === 'login' ? 'current-password' : 'new-password'} placeholder="••••••••"
                    minLength={mode === 'recovery' ? 8 : undefined} required />
                  <button type="button" className={styles.reveal} aria-label={showPassword ? copy.hidePassword : copy.showPassword}
                    onClick={() => setShowPassword(value => !value)}>{showPassword ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                </div>
              </div>
            ) : null}
            {mode === 'code' ? (
              <div className={styles.field}>
                <label htmlFor="login-code">{copy.loginCode}</label>
                <div className={styles.codeField}>
                  <input id="login-code" name="code" type="text" inputMode="numeric" autoComplete="one-time-code"
                    pattern="[0-9]{6}" value={code} autoFocus required
                    onChange={event => {
                      const input = event.currentTarget
                      const digits = input.value.replace(/\D/g, '').slice(0, 6)
                      setCode(digits)
                      setCodeCaret(input.value.slice(0, input.selectionStart ?? input.value.length).replace(/\D/g, '').length)
                    }}
                    onPaste={event => {
                      const digits = event.clipboardData.getData('text').replace(/\D/g, '')
                      if (digits.length !== 6) return
                      event.preventDefault()
                      setCode(digits)
                      setCodeCaret(digits.length)
                    }}
                    onClick={event => {
                      if (event.detail !== 1) return
                      const input = event.currentTarget
                      const { left, width } = input.getBoundingClientRect()
                      const index = Math.max(0, Math.min(code.length, 5, Math.floor((event.clientX - left) * 6 / width)))
                      input.setSelectionRange(index, Math.min(index + 1, code.length))
                      setCodeCaret(index)
                    }}
                    onSelect={event => setCodeCaret(event.currentTarget.selectionStart ?? code.length)} />
                  <div className={styles.codeDigits} aria-hidden="true">
                    {Array.from({ length: 6 }, (_, index) =>
                      <span key={index} data-caret={index === Math.min(codeCaret, 5)}>{code[index]}</span>
                    )}
                  </div>
                </div>
              </div>
            ) : null}
            {mode === 'recovery' ? (
              <div className={styles.field}>
                <label htmlFor="login-confirm">{copy.repeatPassword}</label>
                <input id="login-confirm" name="confirmation" type="password" autoComplete="new-password" minLength={8} required />
              </div>
            ) : null}
            <button type="submit" className={styles.submit} disabled={loading}>
              {loading ? common.waiting : mode === 'code' ? copy.deviceButton
                : mode === 'login' ? common.login : mode === 'request' ? copy.sendRecovery : copy.save}
            </button>
          </form>
        ) : <p className={styles.notice} role="status">{recoveryState === 'waiting' ? copy.checkRecovery : copy.expired}</p>}
        {mode === 'login' ? (
          <p className={styles.signup}>{copy.noAccount} <Link href="/register">{copy.signUp}</Link></p>
        ) : (
          <p className={styles.signup}>
            {mode === 'recovery' && recoveryState === 'invalid' ? (
              <button type="button" onClick={() => changeMode('request')}>{copy.askRecovery}</button>
            ) : <button type="button" disabled={loading} onClick={() => changeMode('login')}>
              {mode === 'code' ? copy.askCode : copy.backToLogin}
            </button>}
          </p>
        )}
      </div>
    </main>
  )
}
