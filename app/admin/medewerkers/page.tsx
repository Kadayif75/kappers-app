import TeamView from './TeamView';
import { createClient } from '@/lib/supabase/server' // Gebruik SERVER

export async function generateMetadata() {
  const supabase = await createClient(); // VOEG AWAIT TOE
  const { data: salon } = await supabase.from('salons').select('name').single();
  return { title: `Team | ${salon?.name || 'Kappers App'}` };
}

export default async function MedewerkersPage() {
  const supabase = await createClient(); // VOEG AWAIT TOE
  const { data: salon } = await supabase.from('salons').select('id').single();

  if (!salon) return <div>Laden...</div>;
  return <TeamView salonId={salon.id} />;
}