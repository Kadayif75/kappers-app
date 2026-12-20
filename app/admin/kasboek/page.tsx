import { activeSalon } from '@/lib/supabase/management'
import { createClient } from '@/lib/supabase/server'
import Cashbook from './Cashbook'
import { salonDay } from '../agenda/agendaDate'

export const metadata = { title: 'Kasboek | BARBR' }

export default async function CashbookPage() {
  const [salon, db] = await Promise.all([activeSalon(), createClient()])
  const today = salonDay(new Date())
  const { data } = await db.rpc('cashbook_day', { p_salon: salon.id, p_day: today })
  return <Cashbook key={salon.id} today={today} initialLedger={data} />
}
