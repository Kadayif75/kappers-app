import type { SupabaseClient } from '@supabase/supabase-js'
import type { CashLedger, Review } from '@/services/contracts'

export async function readSalonReviews(db: SupabaseClient, salonId: string): Promise<Review[]> {
  const { data } = await db.from('kapper_reviews').select('id,name:author,barber,rating,text:body,featured:published')
    .eq('salon_id', salonId).order('created_at', { ascending: false }).throwOnError()
  return data
}

export async function readCashLedger(db: SupabaseClient, salonId: string, day: string): Promise<CashLedger> {
  const { data } = await db.rpc('cashbook_day', { p_salon: salonId, p_day: day }).throwOnError()
  return data
}

export async function countWaitingCustomers(db: SupabaseClient, salonId: string, day: string) {
  const { count } = await db.from('waitlist').select('id', { count: 'exact', head: true })
    .eq('salon_id', salonId).eq('day', day).is('served_at', null).throwOnError()
  return count ?? 0
}
