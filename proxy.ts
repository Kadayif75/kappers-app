import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { embedFrameAncestors } from '@/lib/embedPolicy'
import { checkApiRequest } from '@/lib/apiRequestPolicy'

async function embedResponse(segment: string) {
  let origins: string[] | null | undefined
  try {
    const slug = decodeURIComponent(segment)
    const { data } = await createAdminClient().rpc('barbr_embed_origins', { p_slug: slug })
      .maybeSingle<{ origins: string[] | null }>().throwOnError()
    origins = data?.origins
  } catch {
    // Keep framing closed while the policy is unavailable.
  }
  const response = NextResponse.next()
  const ancestors = embedFrameAncestors(origins, process.env.NODE_ENV === 'development')
  response.headers.set('Content-Security-Policy', `base-uri 'self'; object-src 'none'; frame-ancestors ${ancestors}; form-action 'self'`)
  response.headers.set('Cache-Control', 'private, no-store')
  return response
}

export async function proxy(request: NextRequest) {
  const path = request.nextUrl.pathname
  const rejected = checkApiRequest(request, path, process.env.NEXT_PUBLIC_BASE_URL)
  if (rejected) return NextResponse.json({ error: rejected.error }, { status: rejected.status, headers: { 'Cache-Control': 'no-store' } })
  if (path === '/api/cron/appointment-reminders') return NextResponse.next()
  const embed = path.match(/^\/embed\/([^/]+)$/)
  if (embed) return embedResponse(embed[1])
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
  matcher: ['/admin/:path*', '/employee/:path*', '/api/:path*', '/embed/:slug'],
}
