import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname
  const dashboard = path.startsWith('/admin') || path.startsWith('/employee')
  if (path === '/api/login' || path === '/api/register' || path === '/api/password-recovery') return NextResponse.next()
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
  if (!error && data?.claims.sub) {
    const approval = await supabase.rpc('barbr_current_login_allowed')
    if (approval.error || approval.data !== true) {
      const denied = dashboard ? NextResponse.redirect(new URL('/login', request.url))
        : NextResponse.json({ error: 'Bevestig je apparaat via BARBR.' }, { status: 401 })
      denied.headers.set('Cache-Control', 'no-store')
      return denied
    }
  } else if (dashboard) {
    return NextResponse.redirect(new URL('/login', request.url))
  }

  // 2. Voorkom browser-caching van gevoelige dashboard data
  if (dashboard) {
    response.headers.set('Cache-Control', 'no-store, max-age=0, must-revalidate')
  }

  return response
}

export const config = {
  matcher: ['/admin/:path*', '/employee/:path*', '/api/:path*'],
}
