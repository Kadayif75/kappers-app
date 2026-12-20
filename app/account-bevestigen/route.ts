import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export async function GET(request: Request) {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')
  const login = new URL('/login', url)
  if (code) {
    const { error } = await (await createClient()).auth.exchangeCodeForSession(code)
    if (!error) {
      login.searchParams.set('account', 'bevestigd')
      return NextResponse.redirect(login)
    }
  }
  login.searchParams.set('account', 'controleren')
  return NextResponse.redirect(login)
}
