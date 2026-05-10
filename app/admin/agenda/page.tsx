import AgendaView from './AgendaView';
import { createClient } from '@/lib/supabase/server' // Gebruik SERVER

export async function generateMetadata() {
  const supabase = await createClient(); // VOEG AWAIT TOE
  const { data: salon } = await supabase.from('salons').select('name').single();
  return { title: `Agenda | ${salon?.name || 'Kappers App'}` };
}

export default async function AgendaPage() {
  const supabase = await createClient(); // VOEG AWAIT TOE
  const { data: salon } = await supabase.from('salons').select('id').single();

  if (!salon) return <div className="p-20 text-center font-black italic uppercase">Laden...</div>;
  return <AgendaView salonId={salon.id} />;
}