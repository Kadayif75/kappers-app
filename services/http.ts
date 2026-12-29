export type ApiPath = `/api/${string}`

export type ApiFailure = { error?: string }

export function apiFetch(path: ApiPath, init?: RequestInit): Promise<Response> {
  return fetch(path, { ...init, credentials: 'same-origin' })
}

export async function apiJson<T>(path: ApiPath, init?: RequestInit) {
  const response = await apiFetch(path, init)
  return { ok: response.ok, status: response.status, data: await response.json() as T }
}

export function jsonBody(value: unknown) {
  return { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) }
}
