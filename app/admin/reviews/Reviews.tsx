'use client'
import { Translated } from '@/components/LanguageProvider'

import { Check, Star } from 'lucide-react'
import { useState } from 'react'
import useSWR from 'swr'
import { createClient } from '@/lib/supabase/client'
import { useAdminSalon } from '../AdminSalonProvider'
import shell from '../barbr.module.css'
import styles from './reviews.module.css'

export type Review = { id: string; featured: boolean; name: string; barber: string | null; rating: number; text: string }

export default function Reviews({ initial }: { initial: Review[] }) {
  const { salonId } = useAdminSalon()
  const { data: reviews, mutate } = useSWR(['reviews', salonId], async () => {
    const { data } = await createClient().from('kapper_reviews')
      .select('id,name:author,barber,rating,text:body,featured:published')
      .eq('salon_id', salonId).order('created_at', { ascending: false }).throwOnError()
    return data as Review[]
  }, { fallbackData: initial })
  const [saving, setSaving] = useState('')
  const [failed, setFailed] = useState(false)

  async function toggle(id: string, featured: boolean) {
    setSaving(id)
    const { error } = await createClient().from('kapper_reviews').update({ published: featured })
      .eq('id', id).eq('salon_id', salonId).select('id').single()
    setSaving('')
    setFailed(!!error)
    if (!error) void mutate(rows => (rows ?? reviews ?? initial).map(row => row.id === id ? { ...row, featured } : row),
      { revalidate: false })
  }

  return (
    <main className={`${shell.overview} ${styles.content}`}>
      <header>
        <h1><Translated value={"Reviews"} /></h1>
        <p><Translated value={"Selecteer reviews om uit te lichten op je pagina."} /></p>
      </header>
      {failed && <p role="alert"><Translated value={"De review kon niet worden bijgewerkt."} /></p>}
      {reviews?.length ? (
        <ul className={styles.list}>
          {reviews.map(review => {
            const { featured } = review
            return (
              <li key={review.id}>
                <input type="checkbox" aria-label={`Review van ${review.name} uitlichten`} checked={featured}
                  disabled={!!saving} onChange={event => toggle(review.id, event.target.checked)} />
                <div>
                  <div className={styles.reviewHeader}>
                    <strong>{review.name}</strong>
                    <span className={styles.rating} role="img" aria-label={`${review.rating} van 5 sterren`}>
                      {Array.from({ length: review.rating }, (_, index) => <Star size={12} key={index} fill="currentColor" aria-hidden="true" />)}
                    </span>
                    {featured ? <span className={styles.featured}><Check size={11} /> <Translated value={"Uitgelicht"} /></span> : null}
                  </div>
                  <p>{review.text}</p>
                  {review.barber && <small><Translated value={"Geholpen door"} /> {review.barber}</small>}
                </div>
              </li>
            )
          })}
        </ul>
      ) : <p className={styles.empty}><Translated value={"Er zijn nog geen reviews."} /></p>}
    </main>
  )
}
