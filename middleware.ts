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

  // Gebruik getUser() voor server-side validatie
  const { data: { user } } = await supabase.auth.getUser()

  const url = new URL(request.url)
  const isLoginPage = url.pathname === '/login'
  const isAdminPage = url.pathname.startsWith('/admin')

  // CASE 1: Gebruiker is NIET ingelogd en probeert naar /admin te gaan
  if (isAdminPage && !user) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  // CASE 2: Gebruiker IS ingelogd en probeert naar /login te gaan
  // Dit lost jouw specifieke probleem op
  if (isLoginPage && user) {
    return NextResponse.redirect(new URL('/admin', request.url))
  }

  return response
}

export const config = {
  // We draaien de middleware alleen op de relevante pagina's
  // Dit voorkomt dat hij op plaatjes of interne API's draait
  matcher: ['/admin/:path*', '/login'],
}