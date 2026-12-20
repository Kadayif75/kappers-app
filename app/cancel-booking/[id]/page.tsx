'use client'
import BookingLayout from '@/components/BookingLayout'
import ui from '@/components/booking.module.css'
import { useState } from 'react'
import { useParams, useRouter } from 'next/navigation'

export default function CancelBookingPage() {
  const { id } = useParams()
  const router = useRouter()
  const [status, setStatus] = useState<'confirm' | 'loading' | 'success' | 'error'>('confirm')
  const [problem, setProblem] = useState('')

  const handleCancel = async () => {
    setStatus('loading')
    try {
      const response = await fetch('/api/bookings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id, token: window.location.hash.slice(1) }),
      })
      if (!response.ok) {
        const result = await response.json()
        throw new Error(result.error)
      }
      window.history.replaceState(null, '', window.location.pathname)
      setStatus('success')
    } catch (err) {
      setProblem(err instanceof Error ? err.message : 'Probeer het later opnieuw.')
      setStatus('error')
    }
  }

  return (
    <BookingLayout>
      <h1>{status === 'success' ? 'Afspraak geannuleerd' : 'Afspraak annuleren'}</h1>
      {status === 'confirm' && <>
        <p>Wil je deze afspraak annuleren? Je tijdstip komt dan weer vrij.</p>
        <div className={ui.actions}><button className={ui.primary} onClick={handleCancel}>Ja, annuleer mijn afspraak</button>
          <button className={ui.secondary} onClick={() => router.push('/')}>Behoud mijn afspraak</button></div>
      </>}
      {status === 'loading' && <p role="status">Je afspraak wordt geannuleerd…</p>}
      {status === 'success' && <p role="status">Je tijdstip is weer vrijgegeven.</p>}
      {status === 'error' && <p className={ui.notice} role="alert">{problem}</p>}
      {(status === 'success' || status === 'error') && <div className={ui.actions}><button className={ui.secondary} onClick={() => router.push('/')}>Terug naar salons</button></div>}
    </BookingLayout>
  )
}
