import assert from 'node:assert/strict'
import { execSync } from 'node:child_process'
import { randomUUID } from 'node:crypto'
import { setTimeout as wait } from 'node:timers/promises'
import { createServerClient } from '@supabase/ssr'
import { createClient } from '@supabase/supabase-js'

// Run against npm run dev:local. Use a disposable salon and the local inbox only.
const local = JSON.parse(execSync('npx --yes supabase@3.6.0 status -o json', {
  encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
}))
assert.equal(local.API_URL, 'http://127.0.0.1:54321')
const origin = 'http://127.0.0.1:' + Number(process.argv[2] || 3000)
const inbox = 'http://127.0.0.1:54324/api/v1'
const testId = randomUUID()
const email = testId + '@owner.test'
const staff = testId + '@staff.test'
const customer = testId + '@customer.test'
const password = randomUUID() + 'aA1!'
const admin = createClient(local.API_URL, local.SERVICE_ROLE_KEY, { auth: { persistSession: false } })
let cookies = []
const db = createServerClient(local.API_URL, local.ANON_KEY, {
  cookies: { getAll: () => cookies, setAll: next => { cookies = next } },
})

async function run(operation) {
  const { data, error } = await operation
  if (error) throw new Error(error.code || 'Lokale databasefout')
  return data
}

async function request(path, body, method = 'POST', expected = 200, authenticated = true) {
  const response = await fetch(origin + '/api/' + path, {
    method, redirect: 'error',
    headers: {
      'Content-Type': 'application/json',
      ...(authenticated && { Cookie: cookies.map(c => c.name + '=' + c.value).join('; ') }),
    },
    body: JSON.stringify(body),
  })
  assert.equal(response.status, expected, method + ' ' + path + ' gaf HTTP ' + response.status)
  if (path === 'register') {
    cookies = response.headers.getSetCookie().map(header => {
      const pair = header.split(';', 1)[0]
      const separator = pair.indexOf('=')
      return { name: pair.slice(0, separator), value: decodeURIComponent(pair.slice(separator + 1)) }
    })
  }
  return response.json()
}

async function messages(recipient) {
  const { messages } = await (await fetch(inbox + '/messages?limit=100')).json()
  return messages.filter(item => item.To[0]?.Address === recipient)
}

async function latest(recipient) {
  const [message] = await messages(recipient)
  assert.ok(message, 'Geen testbericht gevonden in Mailpit')
  return (await fetch(inbox + '/message/' + message.ID)).json()
}

await fetch(inbox + '/info')
await request('send-otp', { email })
const otpCode = (await latest(email)).Text.match(/\b\d{6}\b/)?.[0]
assert.ok(otpCode, 'Start eerst npm run dev:local')
await request('send-otp', { email }, 'POST', 429)
const salonName = 'Mailtest & ' + testId
const registration = await request('register', {
  email, password, otpCode, firstName: 'Test', lastName: 'Eigenaar',
})
const { user } = await run(db.auth.getUser())
assert.equal(user.email, email)
let salon_id
try {
  assert.ok(registration.welcomed && registration.signedIn)
  assert.deepEqual(await run(db.from('salon_managers').select('id').eq('user_id', user.id)), [])
  const headers = { Cookie: cookies.map(c => c.name + '=' + c.value).join('; ') }
  for (const entry of ['/admin/welkom', '/admin/dashboard']) {
    const demo = await fetch(origin + entry, { headers })
    assert.equal(demo.status, 200)
    assert.equal(new URL(demo.url).pathname, '/admin/demo')
    assert.match(await demo.text(), /Demomodus/)
  }
  const demoAgenda = await fetch(origin + '/admin/demo/agenda', { redirect: 'error', headers })
  assert.equal(demoAgenda.status, 200)
  assert.match(await demoAgenda.text(), /Noor Demo/)
  assert.deepEqual(await run(db.from('salon_managers').select('id').eq('user_id', user.id)), [])
  salon_id = await run(admin.rpc('register_salon', {
    p_owner: user.id, p_name: salonName, p_slug: 'mail-' + testId, p_phone: '', p_country: 'NL',
    p_kvk: null, p_address: '', p_invites: [],
  }))
  assert.equal(await run(admin.rpc('kapper_booking_allowed', { p_salon: salon_id })), false)
  await run(admin.from('kapper_billing').insert({
    owner_id: user.id, stripe_customer: 'cus_mailtest_' + testId, plan: 'starter', status: 'active',
  }))
  const dashboard = await fetch(origin + '/admin/demo', { headers })
  assert.equal(dashboard.status, 200)
  assert.equal(new URL(dashboard.url).pathname, '/admin/dashboard')
  assert.doesNotMatch(await dashboard.text(), /Demomodus/)
  await request('employees', { salon_id, type: 'invitation', name: 'Test Team', email: staff })
  const invitation = await run(admin.from('salon_invitations').select('id').eq('salon_id', salon_id).single())
  await request('send-invite', { salon_id, id: invitation.id })
  const invite = await latest(staff)
  assert.ok(invite.HTML.includes('Mailtest &amp; ' + testId))
  const token = invite.Text.split('/invite#token=')[1]?.split(/\s/)[0]
  assert.ok(token)
  const preview = await request('accept-invite', { token, preview: true })
  assert.equal(preview.invitation.email, staff)
  console.log('Verificatie, wachttijd, welkomstmail en uitnodiging geslaagd.')

  const settings = changes => run(admin.from('kapper_salon_settings').update(changes).eq('salon_id', salon_id))
  const { id: employee_id } = await run(admin.from('employees')
    .insert({ salon_id, name: 'Test', working_days: [0, 1, 2, 3, 4, 5, 6] }).select('id').single())
  const service = await run(admin.from('services')
    .insert({ salon_id, name: 'Test', duration: 30, price: 20 }).select('id').single())
  const date = new Date(Date.now() + 5 * 86400000).toISOString().slice(0, 10)
  const choice = { salon_id, employee_id, date, service_ids: [service.id] }
  const { slots } = await request('bookings/availability', choice)
  const selectedSlot = { ...choice, booking_time: slots[0].booking_time }
  const body = { ...selectedSlot, customer_name: 'Test', customer_email: customer, notes: 'Opmerking voor de salon' }
  await request('bookings', { ...body, customer_email: 'ongeldig' }, 'POST', 400, false)
  await request('send-otp', { email: customer, booking: selectedSlot }, 'POST', 410, false)
  assert.equal((await messages(customer)).length, 0)
  const { booking } = await request('bookings', body, 'POST', 200, false)
  assert.ok(booking.emailed)
  const confirmation = await latest(customer)
  assert.ok(confirmation.Text.includes(origin + booking.cancelPath))
  assert.ok(!confirmation.Text.includes(body.notes))
  const saved = await run(admin.from('bookings').select('notes').eq('id', booking.id).single())
  assert.equal(saved.notes, body.notes)
  await request('bookings', body, 'POST', 409, false)
  assert.ok(!(await latest(email)).Text.includes('cancel-booking'))
  const move = { id: booking.id, booking_time: slots[1].booking_time }
  await request('bookings', move, 'PUT')
  await request('bookings', move, 'PUT')
  assert.equal((await messages(customer)).length, 2)
  assert.equal((await messages(email)).length, 4)
  await settings({ email: { cancel: false } })
  const cancel = { id: booking.id, token: booking.cancelPath.split('#')[1] }
  await request('bookings', cancel, 'PATCH')
  await request('bookings', cancel, 'PATCH', 404)
  assert.equal((await messages(customer)).length, 3)
  assert.equal((await messages(email)).length, 4)
  console.log('Boeking, wijziging, annulering en meldingsvoorkeuren geslaagd.')

  // Supabase revokes other sessions when the account password is reset.
  assert.ok(await run(db.rpc('delete_owned_salon', { p_salon: salon_id, p_name: salonName })))
  salon_id = undefined

  await request('password-recovery', { email })
  for (let i = 0; i < 30 && (await messages(email)).length < 5; i++) await wait(200)
  const hash = (await latest(email)).Text.split('#herstel=')[1]?.split(/\s/)[0]
  assert.ok(hash)
  const { auth } = createClient(local.API_URL, local.ANON_KEY, { auth: { persistSession: false } })
  const verification = { type: 'recovery', token_hash: decodeURIComponent(hash) }
  const { enforced_at } = await run(admin.from('barbr_device_login_policy').select('enforced_at').single())
  if (enforced_at) {
    assert.equal((await run(admin.from('barbr_login_devices').select('user_id').eq('user_id', user.id))).length, 1)
  }
  await run(auth.verifyOtp(verification))
  await run(auth.updateUser({ password: randomUUID() + 'aA1!' }))
  assert.ok((await auth.verifyOtp(verification)).error)
  assert.deepEqual(await run(admin.from('barbr_login_devices').select('user_id').eq('user_id', user.id)), [])
  await auth.signOut({ scope: 'local' })
  console.log('Eenmalig wachtwoordherstel geslaagd.')
} finally {
  if (salon_id) await run(db.rpc('delete_owned_salon', { p_salon: salon_id, p_name: salonName }))
  await run(admin.auth.admin.deleteUser(user.id))
}
