'use client'

import { useState } from 'react'
import { setPlatformBookingPause } from './actions'

export default function BookingPause({ salonId, paused }: { salonId: string; paused: boolean }) {
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function toggle() {
    setBusy(true)
    setMessage('')
    try {
      setMessage(await setPlatformBookingPause(salonId, !paused) ?? '')
    } catch {
      setMessage('De boekingsstatus kon niet worden gewijzigd.')
    } finally {
      setBusy(false)
    }
  }

  return <>
    <button className="button" type="button" disabled={busy} onClick={() => void toggle()}>
      {busy ? 'Opslaan…' : paused ? 'Hervat online boeken' : 'Pauzeer online boeken'}
    </button>
    {message && <p role="alert">{message}</p>}
  </>
}
