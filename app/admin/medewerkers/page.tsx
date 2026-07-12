import TeamView from './TeamView';
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

export async function generateMetadata() {
  const supabase = await createClient();
  
  // Haal de ingelogde gebruiker op
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return { title: 'Team | Kappers App' }

  // Haal de gekoppelde salon op via salon_managers
  const { data: managerData } = await supabase
    .from('salon_managers')
    .select('salon_id, salons(name)')
    .eq('user_id', user.id)
    .single()

  const salonName = (managerData?.salons as any)?.name
  return { title: `Team | ${salonName || 'Kappers App'}` };
}

export default async function MedewerkersPage() {
  const supabase = await createClient();
  
  // 1. Haal de ingelogde gebruiker op
  const { data: { user } } = await supabase.auth.getUser()
  
  if (!user) {
    redirect('/login')
  }

  // 2. Haal de gekoppelde salon op uit salon_managers
  const { data: managerData } = await supabase
    .from('salon_managers')
    .select('salon_id')
    .eq('user_id', user.id)
    .single()

  if (!managerData?.salon_id) {
    // Geen salon gekoppeld? Toon het 'geen toegang' scherm
    redirect('/admin/agenda') 
  }

  return <TeamView salonId={managerData.salon_id} />;
}