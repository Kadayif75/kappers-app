import assert from 'node:assert/strict'
import { test } from 'node:test'
import { appRequestOrigin, checkApiRequest, readApiJson } from '../lib/apiRequestPolicy.ts'
import { apiJson, jsonBody } from '../services/http.ts'

const origin = 'https://salon.example.test'
const bookingPath = '/api/bookings'

test('browser API accepts JSON on its own origin and checks media type', () => {
  const same = new Request(origin + bookingPath, { method: 'POST', headers: { origin, 'content-type': 'application/json; charset=utf-8' } })
  const wrongFormat = new Request(origin + bookingPath, { method: 'POST', headers: { origin, 'content-type': 'text/plain' } })
  assert.equal(appRequestOrigin(same), origin)
  assert.equal(checkApiRequest(same, bookingPath), null)
  assert.equal(checkApiRequest(wrongFormat, bookingPath)?.status, 415)
})

test('browser origin and configured canonical domain are checked separately from provider callbacks', () => {
  const request = new Request(origin + bookingPath, { method: 'POST', headers: { origin: 'https://another.example.test' } })
  assert.equal(checkApiRequest(request, bookingPath)?.status, 403)
  assert.equal(appRequestOrigin(request, 'https://another.example.test/app'), 'https://another.example.test')
  const callback = new Request(origin + '/api/stripe/webhook', { method: 'POST' })
  assert.equal(checkApiRequest(callback, '/api/stripe/webhook'), null)
})

test('JSON parser preserves text and caps bodies with or without a declared length', async () => {
  const normal = new Request(origin + bookingPath, { method: 'POST', ...jsonBody({ name: 'Chloë' }) })
  assert.deepEqual(await readApiJson(normal), { name: 'Chloë' })
  const tooLarge = new Request(origin + bookingPath, { method: 'POST', ...jsonBody({ note: 'x'.repeat(33_000) }) })
  assert.equal(await readApiJson(tooLarge), null)
  const declared = new Request(origin + bookingPath, { method: 'POST', headers: { 'content-type': 'application/json', 'content-length': '33000' } })
  assert.equal(checkApiRequest(declared, bookingPath)?.status, 413)
  const portrait = new Request(origin + '/api/employees', { method: 'PUT', ...jsonBody({ photo: 'x'.repeat(700_000) }) })
  assert.equal((await readApiJson(portrait)).photo.length, 700_000)
})

test('HTTP facade keeps same-origin credentials, cancellation and status', async context => {
  const controller = new AbortController()
  context.mock.method(globalThis, 'fetch', async (path, options) => {
    assert.equal(path, bookingPath)
    assert.equal(options.credentials, 'same-origin')
    assert.equal(options.signal, controller.signal)
    return Response.json({ error: 'Wacht even.' }, { status: 429 })
  })
  assert.deepEqual(await apiJson(bookingPath, { signal: controller.signal }), {
    ok: false, status: 429, data: { error: 'Wacht even.' },
  })
})
