import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: { headers: request.headers },
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() { return request.cookies.getAll() },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request: { headers: request.headers } })
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()
  const url = new URL(request.url)

  // 1. Bescherm de admin-omgeving: Geen gebruiker? Terug naar login.
  if (url.pathname.startsWith('/admin') && !user) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  // 2. Beveiliging tegen 'spook-data': Forceer de browser om admin pagina's nooit te cachen.
  if (url.pathname.startsWith('/admin')) {
    response.headers.set('Cache-Control', 'no-store, max-age=0, must-revalidate')
  }

  // 3. Reeds ingelogd? Stuur de login-pagina door naar de agenda.
  if (url.pathname === '/login' && user) {
    return NextResponse.redirect(new URL('/admin/agenda', request.url))
  }

  return response
}

export const config = {
  matcher: ['/admin/:path*', '/login'],
}