'use client'

import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'

function filterPageUrl<T extends { url: string }>(event: T): T | null {
  const url = new URL(event.url, window.location.origin)
  if (['/account-bevestigen', '/admin/platform', '/cancel-booking', '/invite', '/login'].some(
    path => url.pathname === path || url.pathname.startsWith(path + '/'),
  )) return null

  url.search = ''
  url.hash = ''
  return { ...event, url: url.href }
}

export default function VercelTelemetry() {
  return <>
    <Analytics beforeSend={filterPageUrl} />
    <SpeedInsights beforeSend={filterPageUrl} />
  </>
}
