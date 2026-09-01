'use client'
import { useEffect, useState, Suspense } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'

function InviteContent() {
  const searchParams = useSearchParams()
  const token = searchParams.get('token')
  const router = useRouter()

  const [invitation, setInvitation] = useState<any>(null)
  const [loading, setLoading] = useState(true)
  const [password, setPassword] = useState('')
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [success, setSuccess] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    async function verifyToken() {
      if (!token) {
        setErrorMsg('Geen geldige uitnodigingscode gevonden in de link.')
        setLoading(false)
        return
      }

      try {
        const res = await fetch(`/api/accept-invite?token=${encodeURIComponent(token)}`)
        const data = await res.json()

        if (!res.ok || !data.success) {
          setErrorMsg(data.error || 'Deze uitnodiging is niet meer geldig of al geaccepteerd.')
        } else {
          setInvitation(data.invitation)
        }
      } catch (err: any) {
        setErrorMsg('Kon de uitnodiging niet verifiëren. Controleer je internetverbinding.')
      } finally {
        setLoading(false)
      }
    }

    verifyToken()
  }, [token])

  const handleAccept = async (e: React.FormEvent) => {
    e.preventDefault()
    if (password.length < 6) {
      setErrorMsg('Wachtwoord moet minimaal 6 tekens lang zijn.')
      return
    }

    setIsSubmitting(true)
    setErrorMsg(null)

    try {
      const res = await fetch('/api/accept-invite', {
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
    } catch (err: any) {
      setErrorMsg(err.message)
      setIsSubmitting(false)
    }
  }

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-slate-50 p-6 font-sans">
        <div className="text-center space-y-3">
          <div className="w-8 h-8 border-4 border-slate-900 border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-sm font-medium text-slate-600">Uitnodiging controleren...</p>
        </div>
      </main>
    )
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-slate-50 p-6 text-slate-900 font-sans">
      <div className="w-full max-w-md bg-white p-8 rounded-3xl shadow-xl shadow-slate-200/50 border border-slate-100">
        {errorMsg && (
          <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-sm font-semibold mb-6 flex items-start gap-3">
            <span className="text-lg">⚠️</span>
            <span>{errorMsg}</span>
          </div>
        )}

        {success ? (
          <div className="text-center space-y-4 py-4">
            <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center text-2xl font-black mx-auto">
              ✓
            </div>
            <h2 className="text-2xl font-black italic tracking-tight uppercase">Account Geactiveerd!</h2>
            <p className="text-sm text-slate-500">
              Welkom bij het team! Je wordt automatisch doorgestuurd naar het loginscherm...
            </p>
          </div>
        ) : invitation ? (
          <form onSubmit={handleAccept} className="space-y-5">
            <div>
              <div className="inline-block bg-black text-white text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full mb-3">
                Team Uitnodiging
              </div>
              <h2 className="text-3xl font-black italic uppercase tracking-tighter text-black">
                Welkom, {invitation.name}!
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Kies een veilig wachtwoord om je kapperaccount te activeren.
              </p>
            </div>

            <div>
              <label className="text-[11px] font-black text-slate-500 uppercase tracking-widest block mb-1.5 ml-1">
                E-mailadres
              </label>
              <input
                type="email"
                value={invitation.email}
                disabled
                className="w-full border border-slate-200 rounded-2xl p-4 text-sm bg-slate-50 text-slate-600 font-semibold outline-none cursor-not-allowed"
              />
            </div>

            <div>
              <label className="text-[11px] font-black text-slate-500 uppercase tracking-widest block mb-1.5 ml-1">
                Nieuw Wachtwoord
              </label>
              <input
                type="password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value)
                  if (errorMsg) setErrorMsg(null)
                }}
                className="w-full border border-slate-200 rounded-2xl p-4 text-sm bg-slate-50/50 outline-none focus:border-black font-medium transition-all"
                placeholder="Minimaal 6 tekens"
                required
              />
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="w-full bg-black text-white p-4 rounded-2xl font-black text-xs uppercase tracking-widest hover:bg-slate-800 transition-all shadow-lg shadow-black/10 disabled:bg-slate-400 mt-2"
            >
              {isSubmitting ? 'Account aanmaken...' : 'Uitnodiging Accepteren →'}
            </button>
          </form>
        ) : null}
      </div>
    </main>
  )
}

export default function InvitePage() {
  return (
    <Suspense fallback={
      <div className="min-h-screen flex items-center justify-center bg-slate-50 font-sans">
        <div className="w-8 h-8 border-4 border-slate-900 border-t-transparent rounded-full animate-spin" />
      </div>
    }>
      <InviteContent />
    </Suspense>
  )
}