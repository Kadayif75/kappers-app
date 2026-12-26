export function embedOrigin(value: string, local: boolean) {
  const address = value.trim()
  if (!/^https?:\/\/[^\s/?#\\]+\/?$/i.test(address)) return null
  try {
    const url = new URL(address)
    if (url.username || url.password) return null
    const loopback = url.hostname === 'localhost' || url.hostname === '127.0.0.1'
    if (loopback) return local ? url.origin : null
    if (url.protocol !== 'https:' || !/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(url.hostname)) return null
    return url.origin
  } catch {
    return null
  }
}

export function embedFrameAncestors(origins: string[] | null | undefined, local: boolean) {
  if (origins === null) return local ? 'https: http://localhost:* http://127.0.0.1:*' : 'https:'
  const allowed = origins?.flatMap(value => {
    const origin = typeof value === 'string' ? embedOrigin(value, local) : null
    return origin ? [origin] : []
  }) ?? []
  return allowed.length ? [...new Set(allowed)].join(' ') : "'none'"
}
