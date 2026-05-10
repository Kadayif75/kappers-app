import { DienstenView } from './DienstenView';
import { createClient } from '@/lib/supabase/server' // Gebruik SERVER

export async function generateMetadata() {
  const supabase = await createClient(); // VOEG AWAIT TOE
  const { data: salon } = await supabase.from('salons').select('name').single();
  const salonName = salon?.name || 'Kappers App';
  return { title: `Diensten | ${salonName}` };
}

export default async function DienstenPage() {
  const supabase = await createClient(); // VOEG AWAIT TOE
  const { data: salon } = await supabase.from('salons').select('id').single();

  if (!salon) return <div className="p-20 text-center font-black italic uppercase">Laden...</div>;
  return <DienstenView salonId={salon.id} />;
}