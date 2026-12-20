'use client'
import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { ArrowLeft, ArrowRight, ArrowUpRight, Check, Eye, EyeOff, Mail, Plus, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { useRouter } from 'next/navigation'
import { ALL_COUNTRIES, validatePhoneNumber } from '@/components/PhoneInput'
import shell from '../../admin/barbr.module.css'
import styles from './register.module.css'

const countries = [...ALL_COUNTRIES].sort((a, b) => a.name.localeCompare(b.name, 'nl'))

function suggestedSlug(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 100).replace(/-+$/g, '')
}

export default function RegisterForm({ viaLink }: { viaLink: boolean }) {
  const router = useRouter()
  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [confirmationSent, setConfirmationSent] = useState('')
  const [otpCode, setOtpCode] = useState('')
  const [resendCooldown, setResendCooldown] = useState(0)

  const [showPassword, setShowPassword] = useState(false)
  const [editedSlug, setEditedSlug] = useState(false)
  const [otpEmail, setOtpEmail] = useState('')
  const [editingReview, setEditingReview] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)

  useEffect(() => {
    headingRef.current?.focus({ preventScroll: true })
    headingRef.current?.scrollIntoView({ block: 'nearest' })
  }, [step])

  useEffect(() => {
    if (resendCooldown <= 0) return
    const timeout = setTimeout(() => setResendCooldown(value => Math.max(0, value - 1)), 1000)
    return () => clearTimeout(timeout)
  }, [resendCooldown])

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    password: '',
    salonName: '',
    slug: '',
    phoneNumber: '',
    country: 'NL',
    kvkNumber: '',
  })

  const [employees, setEmployees] = useState<{ name: string; email: string }[]>([])
  const [newEmpName, setNewEmpName] = useState('')
  const [newEmpEmail, setNewEmpEmail] = useState('')

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target
    if (name === 'slug') setEditedSlug(true)
    setFormData(prev => ({
      ...prev, [name]: value,
      ...(name === 'salonName' && !editedSlug ? { slug: suggestedSlug(value) } : {}),
    }))
    setErrorMsg(null)
  }

  const goToStep = (targetStep: number) => {
    setErrorMsg(null)
    setStep(targetStep)
  }

  const validateStep1 = () => {
    if (!formData.firstName.trim()) {
      setErrorMsg('Vul je voornaam in.')
      return
    }
    if (!formData.lastName.trim()) {
      setErrorMsg('Vul je achternaam in.')
      return
    }
    if (!formData.email.trim()) {
      setErrorMsg('Vul je e-mailadres in.')
      return
    }
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
    if (!emailRegex.test(formData.email.trim())) {
      setErrorMsg('Vul een geldig e-mailadres in (bijv. naam@domein.nl).')
      return
    }
    if (!formData.password || formData.password.length < 6) {
      setErrorMsg('Het wachtwoord moet minimaal 6 tekens bevatten.')
      return
    }
    finishStep(2)
  }

  const validateStep2 = () => {
    if (!formData.salonName.trim()) {
      setErrorMsg('Vul de naam van de salon in.')
      return
    }
    const slug = formData.slug.trim().toLowerCase()
    if (!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)) {
      setErrorMsg('Vul een unieke URL-link (slug) in.')
      return
    }
    
    const phoneCheck = validatePhoneNumber(formData.country, formData.phoneNumber)
    if (!phoneCheck.valid) {
      setErrorMsg(phoneCheck.reason || 'Vul een geldig telefoonnummer in.')
      return
    }

    setFormData(prev => ({ ...prev, slug, phoneNumber: phoneCheck.formatted ?? prev.phoneNumber }))
    finishStep(3)
  }

  const addEmployee = () => {
    if (employees.length >= 40) {
      setErrorMsg('Je kunt tijdens registratie maximaal 40 medewerkers toevoegen.')
      return false
    }
    if (!newEmpName.trim()) {
      setErrorMsg('Vul de naam van de medewerker in.')
      return false
    }
    if (!newEmpEmail.trim()) {
      setErrorMsg('Vul het e-mailadres van de medewerker in.')
      return false
    }
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
    if (!emailRegex.test(newEmpEmail.trim())) {
      setErrorMsg('Vul een geldig e-mailadres in voor de medewerker.')
      return false
    }

    if (employees.some(item => item.email.toLowerCase() === newEmpEmail.trim().toLowerCase())) {
      setErrorMsg('Deze medewerker is al toegevoegd.')
      return false
    }
    setEmployees(prev => [...prev, { name: newEmpName.trim(), email: newEmpEmail.trim().toLowerCase() }])
    setNewEmpName('')
    setNewEmpEmail('')
    setErrorMsg(null)
    return true
  }

  const removeEmployee = (index: number) => {
    setEmployees(prev => prev.filter((_, i) => i !== index))
  }

  async function registerWithLink() {
    setLoading(true)
    setErrorMsg(null)
    const email = formData.email.trim().toLowerCase()
    const { password, ...details } = formData
    const db = createClient()
    try {
      if (confirmationSent !== email) {
        const { data, error } = await db.auth.signUp({
          email, password,
          options: {
            emailRedirectTo: new URL('/login', window.location.origin).href,
            data: { first_name: details.firstName.trim(), last_name: details.lastName.trim() },
          },
        })
        if (error) throw new Error('Aanmelden mislukt. Controleer je gegevens of probeer later opnieuw.')
        setConfirmationSent(email)
        if (!data.session) {
          goToStep(5)
          return
        }
      } else {
        const { error } = await db.auth.signInWithPassword({ email, password })
        if (error) throw new Error('Controleer je wachtwoord en bevestig eerst de link in je e-mail.')
      }
      const result = await fetch('/api/register', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...details, email, employees }),
      })
      const data = await result.json()
      if (!result.ok) throw new Error(data.error || 'Salon aanmaken mislukt.')
      router.replace('/admin/agenda')
      router.refresh()
    } catch (error) {
      setErrorMsg(error instanceof Error ? error.message : 'Aanmelden mislukt.')
    } finally {
      setLoading(false)
    }
  }

  const handleRequestOtp = async () => {
    setLoading(true)
    setErrorMsg(null)

    try {
      const res = await fetch('/api/send-otp', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: formData.email,
          firstName: formData.firstName
        })
      })

      const data = await res.json()

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Kon verificatiecode niet versturen.')
      }

      setOtpEmail(formData.email.trim().toLowerCase())
      setOtpCode('')
      setResendCooldown(60)
      goToStep(5)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Aanmelden mislukt.')
    } finally {
      setLoading(false)
    }
  }

  const handleFinalSubmit = async (e: React.FormEvent) => {
    e.preventDefault()

    if (!otpCode || otpCode.trim().length !== 6) {
      setErrorMsg('Vul de volledige 6-cijferige verificatiecode in.')
      return
    }

    setLoading(true)
    setErrorMsg(null)

    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ...formData,
          employees,
          otpCode: otpCode.trim()
        })
      })

      const result = await res.json()

      if (!res.ok) {
        throw new Error(result.error || 'Er is iets misgegaan tijdens de registratie.')
      }

      const warning = !result.invited ? 'invites' : !result.welcomed ? 'welcome' : ''
      router.push('/login?registered=true' + (warning ? '&mail=' + warning : ''))
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Aanmelden mislukt.')
      setLoading(false)
    }
  }

  const country = ALL_COUNTRIES.find(item => item.code === formData.country) ?? ALL_COUNTRIES[0]
  const needsConfirmation = confirmationSent === formData.email.trim().toLowerCase()
  const canResumeOtp = otpEmail === formData.email.trim().toLowerCase()
  const titles = ['Maak je account aan', 'Stel je salon in', 'Nodig je team uit', 'Controleer je gegevens', 'Bevestig je e-mailadres']
  const descriptions = [
    'Gebruik het e-mailadres waarmee je je salon wilt beheren.',
    'Deze gegevens vormen de basis van je online boekingspagina.',
    'Voeg collega’s toe of regel je team later vanuit het dashboard.',
    'Controleer je account, salon en uitnodigingen voordat je verdergaat.',
    viaLink ? 'Open de link uit je e-mail en keer terug naar dit tabblad.' : 'Vul de zescijferige code uit je e-mail in om je salon aan te maken.',
  ]
  const steps = ['Account', 'Salon', 'Team', 'Controle', 'Bevestiging']

  function finishStep(nextStep: number) {
    goToStep(editingReview ? 4 : nextStep)
    setEditingReview(false)
  }

  function editReview(target: number) {
    setEditingReview(true)
    goToStep(target)
  }

  function back() {
    goToStep(step - 1)
    setEditingReview(false)
  }

  return (
    <main className={styles.page}>
      <header className={styles.top}>
        <Link aria-label="BARBR home" href="/" className={shell.brand}>BARBR</Link>
        <Link href="/login" className={styles.login}>Inloggen <ArrowUpRight size={15} aria-hidden="true" /></Link>
      </header>

      <div className={styles.workspace}>
        <aside className={styles.rail}>
          <div className={styles.railTitle}>Salon registreren</div>
          <ol className={styles.steps} aria-label="Registratiestappen">
            {steps.map((label, index) => {
              const number = index + 1
              return (
                <li key={label} aria-current={number === step ? 'step' : undefined} data-completed={number < step}>
                  <span className={styles.stepNumber} aria-hidden="true">
                    {number < step ? <Check size={15} /> : number}
                  </span>
                  <span className={styles.stepLabel}>{label}</span>
                </li>
              )
            })}
          </ol>
        </aside>

        <section key={step} className={styles.panel} aria-labelledby="registration-title">
          <div className={styles.intro}>
            <p className={styles.position}>Stap {step} van {steps.length}</p>
            <h1 id="registration-title" ref={headingRef} tabIndex={-1}>{titles[step - 1]}</h1>
            <p>{descriptions[step - 1]}</p>
          </div>
          {errorMsg && <p className={styles.error} role="alert">{errorMsg}</p>}

          <form onSubmit={event => {
            event.preventDefault()
            if (loading) return
            if (step === 1) validateStep1()
            if (step === 2) validateStep2()
            if (step === 3 && (!(newEmpName.trim() || newEmpEmail.trim()) || addEmployee())) goToStep(4)
            if (step === 4) {
              if (viaLink ? needsConfirmation : canResumeOtp) goToStep(5)
              else void (viaLink ? registerWithLink() : handleRequestOtp())
            }
            if (step === 5) void (viaLink ? registerWithLink() : handleFinalSubmit(event))
          }}>
            <fieldset disabled={loading} className={styles.fields}>
              {step === 1 && <>
                <div className={styles.pair}>
                  <label>Voornaam<input name="firstName" autoComplete="given-name" maxLength={150} value={formData.firstName} onChange={handleInputChange} required /></label>
                  <label>Achternaam<input name="lastName" autoComplete="family-name" maxLength={150} value={formData.lastName} onChange={handleInputChange} required /></label>
                </div>
                <label>E-mailadres<input type="email" name="email" autoComplete="email" maxLength={150} value={formData.email} onChange={handleInputChange} required /></label>
                <label htmlFor="register-password">Wachtwoord</label>
                <div className={styles.password}>
                  <input id="register-password" type={showPassword ? 'text' : 'password'} name="password"
                    autoComplete="new-password" minLength={6} value={formData.password} onChange={handleInputChange} required
                    aria-describedby="password-hint" />
                  <button type="button" className={styles.icon} onClick={() => setShowPassword(value => !value)}
                    aria-label={showPassword ? 'Verberg wachtwoord' : 'Toon wachtwoord'}>
                    {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
                  </button>
                </div>
                <p id="password-hint" className={styles.hint}>Minimaal 6 tekens.</p>
              </>}
              {step === 2 && <>
                <label>Salonnaam<input name="salonName" autoComplete="organization" maxLength={150} value={formData.salonName} onChange={handleInputChange} required /></label>
                <label>Boekingslink
                  <span className={styles.urlField}>
                    <span aria-hidden="true">/</span>
                    <input name="slug" autoComplete="off" autoCapitalize="none" spellCheck={false} maxLength={100}
                      value={formData.slug} onChange={handleInputChange} placeholder="jouw-salon" required aria-describedby="slug-hint" />
                  </span>
                </label>
                <p id="slug-hint" className={styles.hint}>Gebruik letters, cijfers en streepjes.</p>
                <div className={styles.pair}>
                  <label>Land<select name="country" value={formData.country} onChange={handleInputChange}>
                    {countries.map(item => <option key={item.code} value={item.code}>{item.name} ({item.dialCode})</option>)}
                  </select></label>
                  <label>Telefoonnummer<input type="tel" name="phoneNumber" autoComplete="tel" maxLength={32}
                    placeholder={country.example} value={formData.phoneNumber} onChange={handleInputChange} required /></label>
                </div>
                <label>{formData.country === 'NL' ? 'KvK-nummer' : formData.country === 'BE' ? 'Ondernemingsnummer' : 'Handelsregisternummer'}
                  <input name="kvkNumber" value={formData.kvkNumber} onChange={handleInputChange} placeholder="Optioneel" maxLength={150} />
                </label>
              </>}
              {step === 3 && <>
                <div className={styles.pair}>
                  <label>Naam medewerker<input maxLength={150} value={newEmpName}
                    onChange={event => { setNewEmpName(event.target.value); setErrorMsg(null) }} /></label>
                  <label>E-mailadres<input type="email" maxLength={150} value={newEmpEmail}
                    onChange={event => { setNewEmpEmail(event.target.value); setErrorMsg(null) }} /></label>
                </div>
                <button className={styles.secondary} type="button" onClick={addEmployee}><Plus size={16} aria-hidden="true" /> Medewerker toevoegen</button>
                {employees.length > 0 && <ul className={styles.people} aria-label="Genodigde medewerkers">
                  {employees.map((employee, index) => <li key={employee.email}>
                    <div><strong>{employee.name}</strong><span>{employee.email}</span></div>
                    <button className={styles.icon} type="button" onClick={() => removeEmployee(index)}
                      aria-label={`Verwijder ${employee.name}`}><X size={17} /></button>
                  </li>)}
                </ul>}
              </>}
              {step === 4 && <>
                <div className={styles.review}>
                  <div><h2>Account</h2><button type="button" aria-label="Wijzig account" onClick={() => editReview(1)}>Wijzigen</button></div>
                  <p>{formData.firstName} {formData.lastName}</p><p>{formData.email}</p>
                </div>
                <div className={styles.review}>
                  <div><h2>Salon</h2><button type="button" aria-label="Wijzig salon" onClick={() => editReview(2)}>Wijzigen</button></div>
                  <p>{formData.salonName} <span className={styles.path}>/{formData.slug}</span></p>
                  <p>{country.name} · {formData.phoneNumber}</p>
                  {formData.kvkNumber && <p>Registratienummer {formData.kvkNumber}</p>}
                </div>
                <div className={styles.review}>
                  <div><h2>Team</h2><button type="button" aria-label="Wijzig team" onClick={() => editReview(3)}>Wijzigen</button></div>
                  {employees.length ? <ul>{employees.map(person => <li key={person.email}>{person.name} · {person.email}</li>)}</ul>
                    : <p>Geen uitnodigingen toegevoegd.</p>}
                  {viaLink && employees.length > 0 && <p>Uitnodigingen worden opgeslagen voor later.</p>}
                </div>
              </>}
              {step === 5 && <>
                <div className={styles.recipient}><Mail size={18} aria-hidden="true" /><strong>{formData.email}</strong></div>
                {!viaLink && <>
                  <label>Verificatiecode<input className={styles.code} name="otp" type="text" inputMode="numeric"
                    autoComplete="one-time-code" pattern="[0-9]{6}" maxLength={6} placeholder="000000" required value={otpCode}
                    onChange={event => {
                      setOtpCode(event.target.value.replace(/\D/g, ''))
                      setErrorMsg(null)
                    }} /></label>
                  <button type="button" className={styles.secondary} onClick={handleRequestOtp} disabled={resendCooldown > 0}>
                    {resendCooldown > 0 ? `Nieuwe code over ${resendCooldown}s` : 'Verstuur een nieuwe code'}
                  </button>
                </>}
                <button type="button" className={styles.textButton} onClick={() => editReview(1)}>E-mailadres wijzigen</button>
              </>}
            </fieldset>

            <div className={styles.actions}>
              {step > 1 && <button className={styles.back} type="button" disabled={loading} onClick={back}><ArrowLeft size={16} aria-hidden="true" /> Terug</button>}
              <button className={styles.primary} type="submit" disabled={loading || (step === 5 && !viaLink && otpCode.length !== 6)}>
                {loading ? 'Even geduld…' : step < 3 ? editingReview ? 'Naar overzicht' : 'Verder' : step === 3
                  ? employees.length || newEmpName.trim() || newEmpEmail.trim() ? 'Naar overzicht' : 'Team overslaan'
                  : step === 4 ? viaLink ? needsConfirmation ? 'Naar bevestiging' : 'Account en salon aanmaken'
                    : canResumeOtp ? 'Naar verificatie' : 'Verstuur verificatiecode'
                  : viaLink ? 'Salon aanmaken' : 'Bevestig en maak mijn salon aan'}
                <ArrowRight size={16} aria-hidden="true" />
              </button>
            </div>
          </form>
        </section>
      </div>
    </main>
  )
}
