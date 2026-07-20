'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'

export default function RegisterForm() {
  const router = useRouter()
  const [step, setStep] = useState(1)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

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
  }

  // Medewerker toevoegen aan de tijdelijke lijst
  const addEmployee = () => {
    if (!newEmpName || !newEmpEmail) return
    setEmployees(prev => [...prev, { name: newEmpName, email: newEmpEmail }])
    setNewEmpName('')
    setNewEmpEmail('')
  }

  // Medewerker verwijderen uit de tijdelijke lijst
  const removeEmployee = (index: number) => {
    setEmployees(prev => prev.filter((_, i) => i !== index))
  }

  // De uiteindelijke submit naar onze API-route
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setErrorMsg(null)

    try {
      const res = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...formData, employees })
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
      <div className="w-full max-w-xl bg-white p-8 rounded-2xl shadow-xl shadow-slate-200/50 border border-slate-100">
        
        {/* STAPPEN INDICATOR */}
        <div className="flex items-center justify-between mb-8 pb-4 border-b border-slate-100">
          {[1, 2, 3, 4].map((s) => (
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
              </span>
            </div>
          ))}
        </div>

        {/* FOUTMELDING */}
        {errorMsg && (
          <div className="mb-6 p-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-medium">
            ⚠️ {errorMsg}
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
              <input type="email" name="email" value={formData.email} onChange={handleInputChange} className="w-full border border-slate-200 rounded-xl p-3 text-sm bg-slate-50/50 outline-none focus:border-slate-900" required />
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">Wachtwoord</label>
              <input type="password" name="password" value={formData.password} onChange={handleInputChange} className="w-full border border-slate-200 rounded-xl p-3 text-sm bg-slate-50/50 outline-none focus:border-slate-900" placeholder="Minimaal 6 tekens" required />
            </div>
            <button type="button" onClick={() => formData.firstName && formData.lastName && formData.email && formData.password ? setStep(2) : setErrorMsg('Vul alle velden in.')} className="w-full bg-slate-950 text-white p-3.5 rounded-xl font-semibold text-sm hover:bg-slate-800 transition-all mt-4">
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
            <div className="grid grid-cols-3 gap-4">
              <div>
                <label className="text-xs font-semibold text-slate-600 block mb-1">Land</label>
                <select name="country" value={formData.country} onChange={handleInputChange} className="w-full border border-slate-200 rounded-xl p-3 text-sm bg-slate-50/50 outline-none focus:border-slate-900 font-medium">
                  <option value="NL">Nederland</option>
                  <option value="BE">België</option>
                  <option value="DE">Duitsland</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="text-xs font-semibold text-slate-600 block mb-1">Telefoonnummer</label>
                <input type="tel" name="phoneNumber" value={formData.phoneNumber} onChange={handleInputChange} className="w-full border border-slate-200 rounded-xl p-3 text-sm bg-slate-50/50 outline-none focus:border-slate-900" placeholder="+31 6 12345678" required />
              </div>
            </div>
            <div>
              <label className="text-xs font-semibold text-slate-600 block mb-1">
                {formData.country === 'NL' ? 'KvK-nummer (Optioneel)' : formData.country === 'BE' ? 'Ondernemingsnummer (Optioneel)' : 'Handelsregisternummer (Optioneel)'}
              </label>
              <input type="text" name="kvkNumber" value={formData.kvkNumber} onChange={handleInputChange} className="w-full border border-slate-200 rounded-xl p-3 text-sm bg-slate-50/50 outline-none focus:border-slate-900" />
            </div>
            <div className="flex gap-4 mt-4">
              <button type="button" onClick={() => setStep(1)} className="w-1/3 border border-slate-200 text-slate-700 p-3.5 rounded-xl font-semibold text-sm hover:bg-slate-50 transition-all">Terug</button>
              <button type="button" onClick={() => formData.salonName && formData.slug && formData.phoneNumber ? setStep(3) : setErrorMsg('Vul alle verplichte velden in.')} className="w-2/3 bg-slate-950 text-white p-3.5 rounded-xl font-semibold text-sm hover:bg-slate-800 transition-all">Volgende stap</button>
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
                <input type="text" placeholder="Naam kapper" value={newEmpName} onChange={(e) => setNewEmpName(e.target.value)} className="border border-slate-200 rounded-xl p-2.5 text-sm bg-white outline-none" />
                <input type="email" placeholder="E-mailadres" value={newEmpEmail} onChange={(e) => setNewEmpEmail(e.target.value)} className="border border-slate-200 rounded-xl p-2.5 text-sm bg-white outline-none" />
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
              <button type="button" onClick={() => setStep(2)} className="w-1/3 border border-slate-200 text-slate-700 p-3.5 rounded-xl font-semibold text-sm hover:bg-slate-50 transition-all">Terug</button>
              <button type="button" onClick={() => setStep(4)} className="w-2/3 bg-slate-950 text-white p-3.5 rounded-xl font-semibold text-sm hover:bg-slate-800 transition-all">Naar overzicht</button>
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

            <div className="flex gap-4 mt-4">
              <button type="button" disabled={loading} onClick={() => setStep(3)} className="w-1/3 border border-slate-200 text-slate-700 p-3.5 rounded-xl font-semibold text-sm hover:bg-slate-50 transition-all disabled:opacity-50">Terug</button>
              <button type="button" disabled={loading} onClick={handleSubmit} className="w-2/3 bg-slate-950 text-white p-3.5 rounded-xl font-semibold text-sm hover:bg-slate-800 active:scale-[0.98] transition-all disabled:opacity-50 flex justify-center items-center">
                {loading ? 'Salon aanmaken...' : 'Start mijn salon'}
              </button>
            </div>
          </div>
        )}

      </div>
    </main>
  )
}