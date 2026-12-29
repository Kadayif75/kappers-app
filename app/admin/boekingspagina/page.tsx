import { Translated } from '@/components/LanguageProvider'
import { Icon, PageHeading } from '../StudioUi'
import { activeSalon, management } from '@/lib/supabase/management'
import { hasPlanAccess } from '@/lib/subscription'
import { createClient } from '@/lib/supabase/server'
import Link from 'next/link'
import BookingShare from './BookingShare'
import WidgetAppearanceForm from './WidgetAppearanceForm'
import { defaultWidgetAppearance, widgetAppearanceColumns, type WidgetAppearance } from '@/lib/widgetAppearance'

export default async function BookingPage() {
  const [salon, { billing, ownedSalonIds }, db] = await Promise.all([activeSalon(), management(), createClient()])
  const isOwner = ownedSalonIds.includes(salon.id)
  const [{ data }, policy, appearance] = await Promise.all([
    db.from('salon_preferences').select('intro,address').eq('salon_id', salon.id).single(),
    isOwner ? db.from('salon_embed_policies').select('origins').eq('salon_id', salon.id).maybeSingle() : null,
    isOwner ? db.from('salon_widget_appearance').select(widgetAppearanceColumns).eq('salon_id', salon.id)
      .maybeSingle<WidgetAppearance>() : null,
  ])
  const url = '/' + encodeURIComponent(salon.slug)
  return <>
    <PageHeading title="Boekingspagina" description="Bekijk hoe je salon zich presenteert aan nieuwe klanten." />
    <div className="booking-grid">
      <section className="panel">
        <div className="record-body">
          <h2>{salon.name}</h2>
          <p>{data?.address}</p>
          <p>{data?.intro}</p>
          <Link className="info-row interactive-row" href="/admin/medewerkers"><Translated value={"Team beheren"} /> <Icon name="right" /></Link>
          <Link className="info-row interactive-row" href="/admin/reviews"><Translated value={"Reviews beheren"} /> <Icon name="right" /></Link>
          <Link className="info-row interactive-row" href="/admin/instellingen?tab=openingstijden"><Translated value={"Openingstijden"} /> <Icon name="right" /></Link>
        </div>
      </section>
      <section className="panel booking-preview">
        <div className="booking-hero">
          <span className="eyebrow"><Translated value={"Barbershop"} /></span>
          <h2>{salon.name}</h2>
          <Link href={url} className="button button-primary"><Translated value={"Afspraak boeken"} /> <Icon name="arrow" /></Link>
        </div>
      </section>
    </div>
    <BookingShare key={salon.id} salonId={salon.id} slug={salon.slug} origin={process.env.NEXT_PUBLIC_BASE_URL || 'https://barbr.pw'}
      canDownloadQr={isOwner && hasPlanAccess(billing, 'starter')}
      embedOrigins={policy && !policy.error ? (policy.data ? policy.data.origins : []) : undefined}
      embedPolicyError={Boolean(policy?.error)} />
    {appearance?.error && <p role="alert"><Translated value="Het widgetthema kon niet worden geladen." /></p>}
    {appearance && !appearance.error && <WidgetAppearanceForm key={salon.id} salonId={salon.id} salonName={salon.name}
      initial={appearance.data ?? defaultWidgetAppearance} />}
  </>
}
