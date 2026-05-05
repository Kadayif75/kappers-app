'use server'

import { createClient } from '@/lib/supabase'
import { redirect } from 'next/navigation'
import { revalidatePath } from 'next/cache'

export async function signOut() {
  const supabase = createClient()
  
  // Log de gebruiker uit bij Supabase
  await supabase.auth.signOut()
  
  // Forceer een refresh van de hele site zodat de admin-layout verdwijnt
  revalidatePath('/', 'layout')
  
  // Stuur de gebruiker naar de inlogpagina
  redirect('/login')
}