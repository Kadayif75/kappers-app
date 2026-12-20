import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function proxy(request: NextRequest) {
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
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({
            request: {
              headers: request.headers,
            },
          })
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        },
      },
    }
  )

  // Verify signed claims and refresh expired cookies here. Pages and mutations
  // still check the current user and salon permissions before accessing data.
  const { data, error } = await supabase.auth.getClaims()
  const url = new URL(request.url)

  // 1. Bescherm de admin- en employee-omgeving: Geen actieve gebruiker? Terug naar login.
  if ((url.pathname.startsWith('/admin') || url.pathname.startsWith('/employee')) && (error || !data?.claims.sub)) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  // 2. Voorkom browser-caching van gevoelige dashboard data
  if (url.pathname.startsWith('/admin') || url.pathname.startsWith('/employee')) {
    response.headers.set('Cache-Control', 'no-store, max-age=0, must-revalidate')
  }

  return response
}

// Toegevoegd: /employee/:path* zodat de cookies daar ook worden bijgewerkt
export const config = {
  matcher: ['/admin/:path*', '/employee/:path*'],
}
