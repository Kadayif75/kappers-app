'use client'
import { apiFetch } from '@/services/http'
import BookingLayout from '@/components/BookingLayout'
import LoadingStatus from '@/components/LoadingStatus'
import { useLocalizedCopy } from '@/components/LanguageProvider'
import { bookingCopy } from '@/lib/bookingCopy'
import ui from '@/components/booking.module.css'
import { useEffect, useState } from 'react'
import Link from 'next/link'

export default function SalonDirectory() {
  const copy = useLocalizedCopy(bookingCopy)
  const [salons, setSalons] = useState<{ id: string; slug: string; name: string }[]>([])
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    const fetchSalons = async () => {
      try {
        const res = await apiFetch('/api/salons', { cache: 'no-store' })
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
      <h1>{copy.book}</h1>
      <p>{copy.chooseSalon}</p>
      <div className={ui.options}>
        {loading ? <LoadingStatus>{copy.loadingSalons}</LoadingStatus> : failed ? <p role="alert" className={ui.notice}>{copy.loadSalonsError}</p>
          : salons.length === 0 ? <p role="status" className={ui.notice}>{copy.noSalons}</p>
          : salons.map(salon => <Link className={ui.choice} key={salon.id} href={`/${encodeURIComponent(salon.slug)}`}>
            <span><strong>{salon.name}</strong><small>{copy.availabilityLink}</small></span><span aria-hidden="true">→</span>
          </Link>)}
      </div>
    </BookingLayout>
  )
}
