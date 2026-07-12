import AgendaView from './AgendaView';
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation';

export async function generateMetadata() {
  const supabase = await createClient();
  
  // 1. Haal de ingelogde gebruiker op
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { title: 'Agenda | Kappers App' };

  // 2. Zoek de salon die aan deze gebruiker is gekoppeld
  const { data: managerData } = await supabase
    .from('salon_managers')
    .select('salon_id, salons(name)')
    .eq('user_id', user.id)
    .single();

  const salonName = (managerData?.salons as any)?.name;
  return { title: `Agenda | ${salonName || 'Kappers App'}` };
}

export default async function AgendaPage() {
  const supabase = await createClient();

  // 1. Haal de ingelogde gebruiker op
  const { data: { user } } = await supabase.auth.getUser();
  
  // Als er geen gebruiker is, stuur ze terug naar login
  if (!user) {
    redirect('/login');
  }

  // 2. Haal de specifieke salon op via de salon_managers tabel
  const { data: managerData, error } = await supabase
    .from('salon_managers')
    .select('salon_id')
    .eq('user_id', user.id)
    .single();

  // Als de manager-koppeling niet bestaat, toon een duidelijke melding in plaats van oneindig laden
  if (error || !managerData?.salon_id) {
    return (
      <div className="p-20 text-center font-black italic uppercase text-red-500">
        Geen salon gekoppeld aan dit account. Log in met de juiste salon-admin.
      </div>
    );
  }

  return <AgendaView salonId={managerData.salon_id} />;
}