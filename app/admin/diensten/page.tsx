// app/admin/diensten/page.tsx
import { DienstenView } from './DienstenView';
import { createClient } from '@/lib/supabase';

// 1. Dynamische tab-naam (Tab: Diensten | Musti Barber)
export async function generateMetadata() {
  const supabase = createClient();
  const { data: salon } = await supabase.from('salons').select('name').single();
  
  // Geen spellingverschillen meer: we gebruiken overal dezelfde fallback
  const salonName = salon?.name || 'Kappers App';

  return {
    title: `Diensten | ${salonName}`,
  };
}

// 2. Data ophalen en de View inladen
export default async function DienstenPage() {
  const supabase = createClient();
  const { data: salon } = await supabase.from('salons').select('id').single();

  if (!salon) return <div className="p-20 text-center">Laden...</div>;

  return <DienstenView salonId={salon.id} />;
}