import AgendaView from './AgendaView';
import { createClient } from '@/lib/supabase';

// Regelt de tab-naam
export async function generateMetadata() {
  const supabase = createClient();
  const { data: salon } = await supabase.from('salons').select('name').single();
  
  return {
    title: `Agenda | ${salon?.name || 'Kappers App'}`,
  };
}

// Haalt de data op en laadt de view
export default async function AgendaPage() {
  const supabase = createClient();
  const { data: salon } = await supabase.from('salons').select('id').single();

  if (!salon) return <div className="p-20 text-center font-black italic uppercase">Laden...</div>;

  return <AgendaView salonId={salon.id} />;
}