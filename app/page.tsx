'use client'
import BookingLayout from '@/components/BookingLayout'
import LoadingStatus from '@/components/LoadingStatus'
import ui from '@/components/booking.module.css'
import { useEffect, useState } from 'react'
import Link from 'next/link'

export default function Home() {
  const [salons, setSalons] = useState<{ id: string; slug: string; name: string }[]>([])
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchSalons = async () => {
      try {
        const res = await fetch('/api/salons', { cache: 'no-store' })
        const data = await res.json()
        if (!res.ok || !data.success) throw new Error()
        setSalons(data.salons)
      } catch {
        setFailed(true)
      } finally {
        setLoading(false)
      }
    }
    fetchSalons()
  }, [])

  return (
    <BookingLayout login>
      <h1>Afspraak maken</h1>
      <p>Kies de salon waar je een afspraak wilt maken.</p>
      <div className={ui.options}>
        {loading ? <LoadingStatus>Salons laden…</LoadingStatus> : failed ? <p role="alert" className={ui.notice}>De salons konden niet worden geladen. Probeer het later opnieuw.</p>
          : salons.length === 0 ? <p role="status" className={ui.notice}>Geen salons gevonden.</p>
          : salons.map(salon => <Link className={ui.choice} key={salon.id} href={`/${encodeURIComponent(salon.slug)}`}>
            <span><strong>{salon.name}</strong><small>Bekijk behandelingen en beschikbaarheid</small></span><span aria-hidden="true">→</span>
          </Link>)}
      </div>
    </BookingLayout>
  )
}
