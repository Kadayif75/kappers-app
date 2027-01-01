import 'server-only'

export async function boundedBody(response: Request | Response, maximum: number) {
  if (Number(response.headers.get('content-length')) > maximum) throw new RangeError('Het bestand is te groot.')
  const reader = response.body?.getReader()
  if (!reader) throw new Error('Het bestand ontbreekt.')
  const chunks: Uint8Array[] = []
  let size = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return Buffer.concat(chunks, size)
      size += value.byteLength
      if (size > maximum) throw new RangeError('Het bestand is te groot.')
      chunks.push(value)
    }
  } finally {
    void reader.cancel().catch(() => undefined)
    reader.releaseLock()
  }
}
