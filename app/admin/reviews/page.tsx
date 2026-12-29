import { activeSalon } from '@/lib/supabase/management'
import { createClient } from '@/lib/supabase/server'
import { readSalonReviews } from '@/lib/supabase/workspaceReads'
import Reviews from './Reviews'

export const metadata = { title: 'Reviews | BARBR' }

export default async function ReviewsPage() {
  const [salon, db] = await Promise.all([activeSalon(), createClient()])
  const data = await readSalonReviews(db, salon.id).catch(() => { throw new Error('Reviews konden niet worden geladen.') })
  return <Reviews key={salon.id} initial={data} />
}
