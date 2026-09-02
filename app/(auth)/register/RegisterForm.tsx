'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import PhoneInput, { validatePhoneNumber } from '@/components/PhoneInput'

export default function RegisterForm() {
  const router = useRouter()
  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [otpCode, setOtpCode] = useState('')
  const [resendCooldown, setResendCooldown] = useState(0)

  // Alle formulierdata in één centrale state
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

  // State voor het dynamisch toevoegen van medewerkers tijdens onboarding
  const [employees, setEmployees] = useState<{ name: string; email: string }[]>([])
  const [newEmpName, setNewEmpName] = useState('')
  const [newEmpEmail, setNewEmpEmail] = useState('')

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) => {
    const { name, value } = e.target
    setFormData(prev => ({ ...prev, [name]: value }))
    if (errorMsg) setErrorMsg(null) // Wis foutmelding zodra de gebruiker typt
  }

  // Hulpfunctie om schoon naar een volgende/vorige stap te navigeren
  const goToStep = (targetStep: number) => {
    setErrorMsg(null)
    setStep(targetStep)
  }

  // Validatie voor Stap 1 (Accountgegevens)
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
    goToStep(2)
  }

  // Validatie voor Stap 2 (Salon & Bedrijfsgegevens)
  const validateStep2 = () => {
    if (!formData.salonName.trim()) {
      setErrorMsg('Vul de naam van de salon in.')
      return
    }
    if (!formData.slug.trim()) {
      setErrorMsg('Vul een unieke URL-link (slug) in.')
      return
    }
    
    // Telefoonnummer valideren op basis van gekozen land
    const phoneCheck = validatePhoneNumber(formData.country, formData.phoneNumber)
    if (!phoneCheck.valid) {
      setErrorMsg(phoneCheck.reason || 'Vul een geldig telefoonnummer in.')
      return
    }

    // Geformatteerd E.164 nummer opslaan (bijv. +31612345678)
    if (phoneCheck.formatted) {
      setFormData(prev => ({ ...prev, phoneNumber: phoneCheck.formatted! }))
    }

    goToStep(3)
  }

  // Medewerker toevoegen aan de tijdelijke lijst
  const addEmployee = () => {
    if (!newEmpName.trim()) {
      setErrorMsg('Vul de naam van de medewerker in.')
      return
    }
    if (!newEmpEmail.trim()) {
      setErrorMsg('Vul het e-mailadres van de medewerker in.')
      return
    }
    const emailRegex = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/
    if (!emailRegex.test(newEmpEmail.trim())) {
      setErrorMsg('Vul een geldig e-mailadres in voor de medewerker.')
      return
    }

    setEmployees(prev => [...prev, { name: newEmpName.trim(), email: newEmpEmail.trim() }])
    setNewEmpName('')
    setNewEmpEmail('')
    setErrorMsg(null)
  }

  // Medewerker verwijderen uit de tijdelijke lijst
  const removeEmployee = (index: number) => {
    setEmployees(prev => prev.filter((_, i) => i !== index))
  }

  // 6-cijferige verificatiecode versturen naar de beheerder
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

      // Start cooldown timer (60 seconden)
      setResendCooldown(60)
      const timer = setInterval(() => {
        setResendCooldown(prev => {
          if (prev <= 1) {
            clearInterval(timer)
            return 0
          }
          return prev - 1
        })
      }, 1000)

      goToStep(5) // Ga naar verificatiestap
    } catch (err: any) {
      setErrorMsg(err.message)
    } finally {
      setLoading(false)
    }
  }

  // De uiteindelijke submit met verificatiecode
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

      // Succes! Stuur de gebruiker naar het login-scherm
      router.push('/login?registered=true')
    } catch (err: any) {
      setErrorMsg(err.message)
      setLoading(false)
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 p-6 text-slate-900 font-sans">
      <div className="w-full max-w-xl bg-white p-8 rounded-3xl shadow-xl shadow-slate-200/50 border border-slate-100">
        
        {/* STAPPEN INDICATOR */}
        <div className="flex items-center justify-between mb-8 pb-4 border-b border-slate-100">
          {[1, 2, 3, 4, 5].map((s) => (
            <div key={s} className="flex items-center gap-2">
              <span className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold transition-all ${
                step === s ? 'bg-slate-950 text-white' : step > s ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-100 text-slate-400'
              }`}>
                {step > s ? '✓' : s}
              </span>
              <span className={`text-xs font-semibold hidden sm:inline ${step === s ? 'text-slate-900' : 'text-slate-400'}`}>
                {s === 1 && 'Account'}
                {s === 2 && 'Salon'}
                {s === 3 && 'Team'}
                {s === 4 && 'Overzicht'}
                {s === 5 && 'Verifieer'}
              </span>
            </div>
          ))}
        </div>

        {/* FOUTMELDING */}
        {errorMsg && (
          <div className="mb-6 p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-semibold flex items-start gap-2">
            <span>⚠️</span>
            <span>{errorMsg}</span>
          </div>
        )}

        {/* STAP 1: PERSOONSGEGEVENS */}
        {step === 1 && (
          <div className="space-y-4">
            <h2 className="text-xl font-bold tracking-tight">Maak je beheerdersaccount aan</h2>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Voornaam</label>
                <input type="text" name="firstName" value={formData.firstName} onChange={handleInputChange} className="w-full border border-slate-200 rounded-xl p-3 text-sm bg-slate-50/50 outline-none focus:border-slate-900" required />
              </div>
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Achternaam</label>
                <input type="text" name="lastName" value={formData.lastName} onChange={handleInputChange} className="w-full border border-slate-200 rounded-xl p-3 text-sm bg-slate-50/50 outline-none focus:border-slate-900" required />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">E-mailadres</label>
              <input type="email" name="email" value={formData.email} onChange={handleInputChange} className="w-full border border-slate-200 rounded-xl p-3 text-sm bg-slate-50/50 outline-none focus:border-slate-900" placeholder="naam@domein.nl" required />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Wachtwoord</label>
              <input type="password" name="password" value={formData.password} onChange={handleInputChange} className="w-full border border-slate-200 rounded-xl p-3 text-sm bg-slate-50/50 outline-none focus:border-slate-900" placeholder="Minimaal 6 tekens" required />
            </div>
            <button type="button" onClick={validateStep1} className="w-full bg-slate-950 text-white p-3.5 rounded-xl font-semibold text-sm hover:bg-slate-800 transition-all mt-4">
              Volgende stap
            </button>
          </div>
        )}

        {/* STAP 2: SALON & BEDRIJFSGEGEVENS */}
        {step === 2 && (
          <div className="space-y-4">
            <h2 className="text-xl font-bold tracking-tight">Salon & Bedrijfsgegevens</h2>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Naam van de salon</label>
              <input type="text" name="salonName" value={formData.salonName} onChange={handleInputChange} className="w-full border border-slate-200 rounded-xl p-3 text-sm bg-slate-50/50 outline-none focus:border-slate-900" placeholder="Bijv. Barbier Centraal" required />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Unieke URL-link (slug)</label>
              <input type="text" name="slug" value={formData.slug} onChange={handleInputChange} className="w-full border border-slate-200 rounded-xl p-3 text-sm bg-slate-50/50 outline-none focus:border-slate-900" placeholder="bijv. barbier-centraal" required />
            </div>
            
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Land & Telefoonnummer</label>
              <PhoneInput
                countryCode={formData.country}
                phoneNumber={formData.phoneNumber}
                onCountryChange={(code) => {
                  setFormData(prev => ({ ...prev, country: code }))
                  if (errorMsg) setErrorMsg(null)
                }}
                onPhoneChange={(phone) => {
                  setFormData(prev => ({ ...prev, phoneNumber: phone }))
                  if (errorMsg) setErrorMsg(null)
                }}
                error={!!errorMsg && errorMsg.includes('Telefoonnummer')}
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">
                {formData.country === 'NL' ? 'KvK-nummer (Optioneel)' : formData.country === 'BE' ? 'Ondernemingsnummer (Optioneel)' : 'Handelsregisternummer (Optioneel)'}
              </label>
              <input type="text" name="kvkNumber" value={formData.kvkNumber} onChange={handleInputChange} className="w-full border border-slate-200 rounded-xl p-3 text-sm bg-slate-50/50 outline-none focus:border-slate-900" />
            </div>
            <div className="flex gap-4 mt-4">
              <button type="button" onClick={() => goToStep(1)} className="w-1/3 border border-slate-200 text-slate-700 p-3.5 rounded-xl font-semibold text-sm hover:bg-slate-50 transition-all">Terug</button>
              <button type="button" onClick={validateStep2} className="w-2/3 bg-slate-950 text-white p-3.5 rounded-xl font-semibold text-sm hover:bg-slate-800 transition-all">Volgende stap</button>
            </div>
          </div>
        )}

        {/* STAP 3: TEAM UITNODIGEN */}
        {step === 3 && (
          <div className="space-y-4">
            <h2 className="text-xl font-bold tracking-tight">Team uitnodigen <span className="text-xs font-normal text-slate-400">(Optioneel)</span></h2>
            <p className="text-xs text-slate-500">Genoteerde medewerkers ontvangen direct een uitnodigingslink via e-mail om hun account te activeren.</p>
            
            <div className="p-4 border border-slate-100 rounded-xl bg-slate-50/50 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <input type="text" placeholder="Naam kapper" value={newEmpName} onChange={(e) => { setNewEmpName(e.target.value); if (errorMsg) setErrorMsg(null); }} className="border border-slate-200 rounded-xl p-2.5 text-sm bg-white outline-none" />
                <input type="email" placeholder="E-mailadres" value={newEmpEmail} onChange={(e) => { setNewEmpEmail(e.target.value); if (errorMsg) setErrorMsg(null); }} className="border border-slate-200 rounded-xl p-2.5 text-sm bg-white outline-none" />
              </div>
              <button type="button" onClick={addEmployee} className="w-full bg-slate-100 text-slate-900 p-2 rounded-xl font-bold text-xs hover:bg-slate-200 transition-all">+ Voeg toe aan lijst</button>
            </div>

            {/* LIJST MET TOEGEVOEGDE MEDEWERKERS */}
            {employees.length > 0 && (
              <div className="space-y-2 max-h-40 overflow-y-auto pr-1">
                {employees.map((emp, index) => (
                  <div key={index} className="flex items-center justify-between p-3 border border-slate-200 rounded-xl bg-white text-sm">
                    <div>
                      <span className="font-semibold block">{emp.name}</span>
                      <span className="text-xs text-slate-400">{emp.email}</span>
                    </div>
                    <button type="button" onClick={() => removeEmployee(index)} className="text-rose-500 font-bold text-xs hover:underline">Verwijder</button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-4 mt-4">
              <button type="button" onClick={() => goToStep(2)} className="w-1/3 border border-slate-200 text-slate-700 p-3.5 rounded-xl font-semibold text-sm hover:bg-slate-50 transition-all">Terug</button>
              <button type="button" onClick={() => goToStep(4)} className="w-2/3 bg-slate-950 text-white p-3.5 rounded-xl font-semibold text-sm hover:bg-slate-800 transition-all">Naar overzicht</button>
            </div>
          </div>
        )}

        {/* STAP 4: OVERZICHT & CONTROLE */}
        {step === 4 && (
          <div className="space-y-5">
            <h2 className="text-xl font-bold tracking-tight">Klopt alles?</h2>
            <div className="border border-slate-200 rounded-xl divide-y divide-slate-100 text-sm bg-slate-50/50">
              <div className="p-3"><span className="text-slate-400 font-medium block text-xs">Beheerder</span><span className="font-semibold">{formData.firstName} {formData.lastName} ({formData.email})</span></div>
              <div className="p-3"><span className="text-slate-400 font-medium block text-xs">Salon & Link</span><span className="font-semibold">{formData.salonName} ({formData.slug})</span></div>
              <div className="p-3"><span className="text-slate-400 font-medium block text-xs">Land & Telefoon</span><span className="font-semibold">{formData.country} • {formData.phoneNumber}</span></div>
              <div className="p-3"><span className="text-slate-400 font-medium block text-xs">Genodigde kappers</span><span className="font-semibold">{employees.length} medewerker(s)</span></div>
            </div>

            <p className="text-xs text-slate-500">
              Bij de volgende stap sturen we een 6-cijferige verificatiecode naar <strong>{formData.email}</strong> om je identiteit te bevestigen.
            </p>

            <div className="flex gap-4 mt-4">
              <button type="button" disabled={loading} onClick={() => goToStep(3)} className="w-1/3 border border-slate-200 text-slate-700 p-3.5 rounded-xl font-semibold text-sm hover:bg-slate-50 transition-all disabled:opacity-50">Terug</button>
              <button type="button" disabled={loading} onClick={handleRequestOtp} className="w-2/3 bg-slate-950 text-white p-3.5 rounded-xl font-semibold text-sm hover:bg-slate-800 active:scale-[0.98] transition-all disabled:opacity-50 flex justify-center items-center">
                {loading ? 'Code versturen...' : 'Verstuur verificatiecode →'}
              </button>
            </div>
          </div>
        )}

        {/* STAP 5: E-MAIL VERIFICATIECODE (OTP) */}
        {step === 5 && (
          <form onSubmit={handleFinalSubmit} className="space-y-5">
            <div>
              <div className="inline-block bg-black text-white text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full mb-3">
                Beveiligingscontrole
              </div>
              <h2 className="text-2xl font-black italic uppercase tracking-tighter">Voer verificatiecode in</h2>
              <p className="text-xs text-slate-500 mt-1">
                We hebben een 6-cijferige code gestuurd naar <strong className="text-slate-900">{formData.email}</strong>.
              </p>
            </div>

            <div>
              <input
                type="text"
                maxLength={6}
                value={otpCode}
                onChange={(e) => {
                  setOtpCode(e.target.value.replace(/\D/g, ''))
                  if (errorMsg) setErrorMsg(null)
                }}
                className="w-full border-2 border-slate-200 rounded-2xl p-4 text-center font-mono text-3xl tracking-[12px] font-black outline-none focus:border-slate-950 bg-slate-50/50 transition-all"
                placeholder="••••••"
                autoFocus
                required
              />
            </div>

            <div className="flex items-center justify-between text-xs pt-1">
              <span className="text-slate-400">Geen code ontvangen?</span>
              <button
                type="button"
                disabled={resendCooldown > 0 || loading}
                onClick={handleRequestOtp}
                className="font-bold text-slate-900 hover:underline disabled:text-slate-400 disabled:no-underline"
              >
                {resendCooldown > 0 ? `Opnieuw versturen (${resendCooldown}s)` : 'Stuur nieuwe code'}
              </button>
            </div>

            <div className="flex gap-4 mt-6">
              <button
                type="button"
                disabled={loading}
                onClick={() => goToStep(4)}
                className="w-1/3 border border-slate-200 text-slate-700 p-3.5 rounded-xl font-semibold text-sm hover:bg-slate-50 transition-all disabled:opacity-50"
              >
                Terug
              </button>
              <button
                type="submit"
                disabled={loading || otpCode.length !== 6}
                className="w-2/3 bg-slate-950 text-white p-3.5 rounded-xl font-semibold text-sm hover:bg-slate-800 active:scale-[0.98] transition-all disabled:opacity-50 flex justify-center items-center shadow-lg shadow-black/10"
              >
                {loading ? 'Verifiëren & Aanmaken...' : 'Account Bevestigen 🎉'}
              </button>
            </div>
          </form>
        )}

      </div>
    </main>
  )
}