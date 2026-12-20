import { connection } from 'next/server'
import { usesEmailLink } from '@/lib/supabase/registration'
import RegisterForm from './RegisterForm'

export const metadata = {
  title: 'Salon registreren | BARBR',
}

export default async function RegisterPage() {
  await connection()
  return <RegisterForm viaLink={usesEmailLink()} />
}
