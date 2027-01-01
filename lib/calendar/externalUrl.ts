export function externalCalendarUrl(value: unknown) {
  if (typeof value !== 'string' || value.length > 2048) return null
  let url: URL
  try { url = new URL(value.trim().replace(/^webcal:/i, 'https:')) } catch { return null }
  if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash) return null
  const path = url.pathname
  if (url.hostname === 'calendar.google.com' && /^\/calendar\/ical\/[^/]+\/(?:public|private-[^/]+)\/basic\.ics$/.test(path)) return url.href
  if (/^(?:p\d{1,4}-)?caldav\.icloud\.com$/.test(url.hostname) && /^\/published\/2\/[^/]+\/?$/.test(path)) return url.href
  if (['outlook.live.com', 'outlook.office.com', 'outlook.office365.com', 'outlook.office365.us'].includes(url.hostname) &&
    /^\/owa\/calendar\/[^/]+\/(?:[^/]+\/)*calendar\.ics$/i.test(path)) return url.href
  return null
}
