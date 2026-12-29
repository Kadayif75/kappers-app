'use client'
import { apiFetch } from '@/services/http'
import BookingLayout from '@/components/BookingLayout'
import ui from '@/components/booking.module.css'
import { bookingCopy } from '@/lib/bookingCopy'
import { languageHeader } from '@/lib/language'
import { useLanguage, useLocalizedCopy } from '@/components/LanguageProvider'
import { useState } from 'react'
import { useParams, useRouter } from 'next/navigation'

export default function CancelBooking() {
  const { language } = useLanguage()
  const copy = useLocalizedCopy(bookingCopy)
  const { id } = useParams()
  const router = useRouter()
  const [status, setStatus] = useState<'confirm' | 'loading' | 'success' | 'error'>('confirm')
  const [problem, setProblem] = useState('')

  const handleCancel = async () => {
    setStatus('loading')
    try {
      const response = await apiFetch('/api/bookings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', [languageHeader]: language },
        body: JSON.stringify({ id, token: window.location.hash.slice(1) }),
      })
      if (!response.ok) {
        const result = await response.json()
        throw new Error(response.status === 429 ? copy.rateLimited : result.error || copy.cancelError)
      }
      window.history.replaceState(null, '', window.location.pathname + window.location.search)
      setStatus('success')
    } catch (err) {
      setProblem(err instanceof Error ? err.message : copy.cancelError)
      setStatus('error')
    }
  }

  return (
    <BookingLayout>
      <h1>{status === 'success' ? copy.cancelled : copy.cancel}</h1>
      {status === 'confirm' && <>
        <p>{copy.cancelQuestion}</p>
        <div className={ui.actions}><button className={ui.primary} onClick={handleCancel}>{copy.confirmCancel}</button>
          <button className={ui.secondary} onClick={() => router.push('/')}>{copy.keep}</button></div>
      </>}
      {status === 'loading' && <p role="status">{copy.cancelling}</p>}
      {status === 'success' && <p role="status">{copy.slotReleased}</p>}
      {status === 'error' && <p className={ui.notice} role="alert">{problem}</p>}
      {(status === 'success' || status === 'error') && <div className={ui.actions}><button className={ui.secondary} onClick={() => router.push('/')}>{copy.backToSalons}</button></div>}
    </BookingLayout>
  )
}
