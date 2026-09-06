import DashboardView from './DashboardView';
import { createClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';

export async function generateMetadata() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return { title: 'Dashboard | Kappers App' };

  const { data: managerData } = await supabase
    .from('salon_managers')
    .select('salon_id, salons(name)')
    .eq('user_id', user.id)
    .single();

  const salonName = (managerData?.salons as any)?.name;
  return { title: `Dashboard | ${salonName || 'Kappers App'}` };
}

export default async function DashboardPage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) {
    redirect('/login');
  }

  const { data: managerData, error } = await supabase
    .from('salon_managers')
    .select('salon_id')
    .eq('user_id', user.id)
    .single();

  if (error || !managerData?.salon_id) {
    return (
      <div className="p-20 text-center font-black italic uppercase text-red-500">
        Geen salon gekoppeld aan dit account.
      </div>
    );
  }

  return <DashboardView salonId={managerData.salon_id} />;
}
