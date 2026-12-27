import PublicBooking from '@/app/[slug]/PublicBooking'
import PublicLanguage from '@/components/PublicLanguage'

export default function EmbeddedBookingPage() {
  return <PublicLanguage><PublicBooking embedded /></PublicLanguage>
}
