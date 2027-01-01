const providerEndpoints = new Set(['/api/stripe/webhook', '/api/stripe/test-webhook', '/api/cron/appointment-reminders', '/api/cron/external-calendars'])

const jsonEndpoints = new Set([
  '/api/accept-invite', '/api/account/email', '/api/bookings', '/api/bookings/availability',
  '/api/employees', '/api/login', '/api/password-recovery', '/api/register', '/api/salons',
  '/api/send-invite', '/api/send-otp', '/api/services', '/api/calendar/connections',
])

function jsonLimit(path: string) {
  // Employee changes include an optional data URL with up to 700,000 characters.
  return path === '/api/employees' ? 768_000 : 32_768
}

export function appRequestOrigin(request: Request, appUrl?: string): string | null {
  const origin = request.headers.get('origin')
  if (!origin) return null
  if (origin === new URL(request.url).origin) return origin
  return appUrl && URL.canParse(appUrl) && origin === new URL(appUrl).origin ? origin : null
}

export function checkApiRequest(request: Request, path: string, appUrl?: string) {
  if (!path.startsWith('/api/') || providerEndpoints.has(path) || ['GET', 'HEAD', 'OPTIONS'].includes(request.method)) return null
  const origin = request.headers.get('origin')
  if (origin ? !appRequestOrigin(request, appUrl) : request.headers.get('sec-fetch-site') === 'cross-site') {
    return { status: 403, error: 'Dit verzoek komt van een andere website.' }
  }
  if (!jsonEndpoints.has(path)) return null
  const mediaType = request.headers.get('content-type')?.split(';', 1)[0].trim().toLowerCase()
  if (mediaType !== 'application/json') return { status: 415, error: 'Verstuur dit verzoek als JSON.' }
  const size = Number(request.headers.get('content-length'))
  if (size > jsonLimit(path)) return { status: 413, error: 'Dit verzoek is te groot.' }
  return null
}

export async function readApiJson(request: Request) {
  const limit = jsonLimit(new URL(request.url).pathname)
  const reader = request.body?.getReader()
  if (!reader) return null
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let size = 0
  let body = ''
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return JSON.parse(body + decoder.decode())
      size += value.byteLength
      if (size > limit) return null
      body += decoder.decode(value, { stream: true })
    }
  } catch {
    return null
  } finally {
    void reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}
