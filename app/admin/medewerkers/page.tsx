import TeamView from './TeamView';
import { createClient } from '@/lib/supabase';

export async function generateMetadata() {
  const supabase = createClient();
  const { data: salon } = await supabase.from('salons').select('name').single();
  return { title: `Team | ${salon?.name || 'Kappers App'}` };
}

export default async function MedewerkersPage() {
  const supabase = createClient();
  const { data: salon } = await supabase.from('salons').select('id').single();
  
  if (!salon) return <div>Laden...</div>;

  // Hier roepen we je oude code aan en geven het ID door
  return <TeamView salonId={salon.id} />;
}