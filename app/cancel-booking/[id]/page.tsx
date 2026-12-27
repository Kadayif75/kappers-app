import PublicLanguage from '@/components/PublicLanguage'
import CancelBooking from './CancelBooking'

export default async function CancelBookingPage({ searchParams }: { searchParams: Promise<{ lang?: string }> }) {
  const { lang } = await searchParams
  return <PublicLanguage hint={lang}><CancelBooking /></PublicLanguage>
}
