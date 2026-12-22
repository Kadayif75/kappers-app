import { Icon, PageHeading } from '../StudioUi'
import { activeSalon } from '@/lib/supabase/management'
import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import BookingShare from './BookingShare'

export default async function BookingPage() {
  const salon = await activeSalon()
  const db = await createClient()
  const { data } = await db.from('salon_preferences').select('intro,address').eq('salon_id', salon.id).single()
  const url = '/' + encodeURIComponent(salon.slug)
  return <>
    <PageHeading title="Boekingspagina" description="Bekijk hoe je salon zich presenteert aan nieuwe klanten." />
    <div className="booking-grid">
      <section className="panel">
        <div className="record-body">
          <h2>{salon.name}</h2>
          <p>{data?.address}</p>
          <p>{data?.intro}</p>
          <Link className="info-row interactive-row" href="/admin/medewerkers">Team beheren <Icon name="right" /></Link>
          <Link className="info-row interactive-row" href="/admin/reviews">Reviews beheren <Icon name="right" /></Link>
          <Link className="info-row interactive-row" href="/admin/instellingen?tab=openingstijden">Openingstijden <Icon name="right" /></Link>
        </div>
      </section>
      <section className="panel booking-preview">
        <div className="booking-hero">
          <span className="eyebrow">Barbershop</span>
          <h2>{salon.name}</h2>
          <Link href={url} className="button button-primary">Afspraak boeken <Icon name="arrow" /></Link>
        </div>
      </section>
    </div>
    <BookingShare slug={salon.slug} origin={process.env.NEXT_PUBLIC_BASE_URL || 'https://barbr.pw'} />
  </>
}
