import { DienstenView } from './DienstenView';
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation';

export async function generateMetadata() {
  const supabase = await createClient();
  
  // 1. Haal de ingelogde gebruiker op
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { title: 'Diensten | Kappers App' };

  // 2. Zoek de salon die aan deze gebruiker is gekoppeld
  const { data: managerData } = await supabase
    .from('salon_managers')
    .select('salon_id, salons(name)')
    .eq('user_id', user.id)
    .single();

  const salonName = (managerData?.salons as any)?.name;
  return { title: `Diensten | ${salonName || 'Kappers App'}` };
}

export default async function DienstenPage() {
  const supabase = await createClient();

  // 1. Haal de ingelogde gebruiker op
  const { data: { user } } = await supabase.auth.getUser();
  
  // Als er geen gebruiker is, stuur ze terug naar login
  if (!user) {
    redirect('/login');
  }

  // 2. Haal de specifieke salon op via de salon_managers tabel
  let { data: managerData } = await supabase
    .from('salon_managers')
    .select('salon_id')
    .eq('user_id', user.id)
    .maybeSingle();

  let targetSalonId = managerData?.salon_id;

  if (!targetSalonId) {
    const { data: firstSalon } = await supabase
      .from('salons')
      .select('id')
      .limit(1)
      .maybeSingle();

    targetSalonId = firstSalon?.id;
  }

  if (!targetSalonId) {
    return (
      <div className="p-20 text-center font-black italic uppercase text-red-500">
        Geen salon gevonden in het systeem.
      </div>
    );
  }

  return <DienstenView salonId={targetSalonId} />;
}