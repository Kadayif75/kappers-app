import { createServerClient, type CookieOptions } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function middleware(request: NextRequest) {
  let response = NextResponse.next({
    request: {
      headers: request.headers,
    },
  })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        get(name: string) {
          return request.cookies.get(name)?.value
        },
        set(name: string, value: string, options: CookieOptions) {
          request.cookies.set({ name, value, ...options })
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          })
          response.cookies.set({ name, value, ...options })
        },
        remove(name: string, options: CookieOptions) {
          request.cookies.set({ name, value: '', ...options })
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          })
          response.cookies.set({ name, value: '', ...options })
        },
      },
    }
  )

  // Haal de sessie op
  const { data: { session } } = await supabase.auth.getSession()

  const url = new URL(request.url)
  const isLoginPage = url.pathname === '/login'
  const isAdminPage = url.pathname.startsWith('/admin')

  // 1. Beveiliging: Als je naar /admin wilt maar niet bent ingelogd -> Stuur naar /login
  if (isAdminPage && !session) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  // 2. UX: Als je al bent ingelogd en je probeert naar /login te gaan -> Stuur naar /admin
  if (isLoginPage && session) {
    return NextResponse.redirect(new URL('/admin', request.url))
  }

  return response
}

export const config = {
  /*
   * Matcher draait op:
   * 1. Alle paden die beginnen met /admin
   * 2. De /login pagina
   * Exclusief: _next/static, _next/image, favicon.ico, etc.
   */
  matcher: [
    '/admin/:path*',
    '/login',
  ],
}