import { activeSalon } from '@/lib/supabase/management'
import { createClient } from '@/lib/supabase/server'
import Reviews from './Reviews'

export const metadata = { title: 'Reviews | BARBR' }

export default async function ReviewsPage() {
  const [salon, db] = await Promise.all([activeSalon(), createClient()])
  const { data, error } = await db.from('kapper_reviews')
    .select('id,name:author,barber,rating,text:body,featured:published')
    .eq('salon_id', salon.id).order('created_at', { ascending: false })
  if (error) throw new Error('Reviews konden niet worden geladen.')
  return <Reviews key={salon.id} initial={data} />
}
