import LoginForm from './LoginForm';
import { createClient } from '@/lib/supabase/server'

export async function generateMetadata() {
  const supabase = await createClient(); // VOEG AWAIT TOE
  const { data: salon } = await supabase.from('salons').select('name').single();
  return { title: `Login | ${salon?.name || 'Musti Barber'}` };
}

export default async function LoginPage() {
  const supabase = await createClient(); // VOEG AWAIT TOE
  const { data: salon } = await supabase.from('salons').select('name').single();
  return <LoginForm salonName={salon?.name || 'Musti Barber'} />;
}