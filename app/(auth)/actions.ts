'use server'

import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'

/**
 * Meldt de gebruiker af, wist de cache en stuurt door naar de loginpagina.
 */
export async function signOut() {
  const supabase = await createClient()
  
  // 1. Log de gebruiker uit bij de database
  await supabase.auth.signOut()
  
  // 2. Wis de cache voor de gehele admin-sectie
  // Dit zorgt ervoor dat Next.js geen oude data (zoals je agenda) meer laat zien.
  revalidatePath('/admin', 'layout')
  
  // 3. Wis ook de algemene layout cache voor de zekerheid
  revalidatePath('/', 'layout')
  
  // 4. Stuur de gebruiker terug naar de inlogpagina
  // Je middleware zal nu elke poging om terug te gaan naar /admin blokkeren.
  redirect('/login')
}
