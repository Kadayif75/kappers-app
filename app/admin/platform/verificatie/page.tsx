import { notFound, redirect } from 'next/navigation'
import { management } from '@/lib/supabase/management'
import { PageHeading } from '../../StudioUi'
import PlatformVerification from './PlatformVerification'

export const metadata = { title: 'Platformbeheer verifiëren | BARBR' }

export default async function PlatformVerificationPage() {
  const { platformRole, platformAdmin } = await management()
  if (!platformRole) notFound()
  if (platformAdmin) redirect('/admin/platform')

  return <>
    <PageHeading title="Tweestapsverificatie" description="Bevestig je sessie om Platformbeheer te openen." />
    <PlatformVerification />
  </>
}
