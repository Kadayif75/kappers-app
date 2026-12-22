import { execSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'

const localUrl = 'http://127.0.0.1:54321'
const email = 'demo@barbr.test'
const password = 'BarbrDemoOnly!42'
const slug = 'barbr-demo'
const seedMarker = 'BARBR lokale demo'

const employees = [
  { id: '431ed360-765c-43e9-a824-b9809b0f3ae5', name: 'Noor Demo', specialty: 'Knippen' },
  { id: 'fbca40a1-a490-42dc-8d35-c446141011a9', name: 'Sam Demo', specialty: 'Baard en styling' },
]
const services = [
  { id: '824270d5-e61b-4e88-bc7b-8ee2efbab53d', name: 'Knippen', price: 28, duration: 30 },
  { id: '5ff00358-b0fd-4f4b-8be0-4553afeddae4', name: 'Baard trimmen', price: 18, duration: 30 },
  { id: 'dabd9250-83b0-4127-9e83-5c38641468f8', name: 'Knippen en baard', price: 40, duration: 60 },
]
const appointments = [
  { day: -3, time: '10:00', employee: 0, service: 0, customer: 'Robin Demo', status: 'completed' },
  { day: -2, time: '14:00', employee: 1, service: 2, customer: 'Alex Demo', status: 'completed' },
  { day: -1, time: '11:00', employee: 1, service: 1, customer: 'Jamie Demo', status: 'completed' },
  { day: 0, time: '10:30', employee: 0, service: 0, customer: 'Sacha Demo', status: 'confirmed' },
  { day: 0, time: '13:00', employee: 1, service: 2, customer: 'Charlie Demo', status: 'confirmed' },
  { day: 1, time: '11:30', employee: 0, service: 1, customer: 'Jules Demo', status: 'confirmed' },
]

function localStack() {
  let stack
  try {
    stack = JSON.parse(execSync('npx --yes supabase@3.6.0 status -o json', {
      encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'],
    }))
  } catch {
    throw new Error('Start eerst Docker Desktop en voer npx supabase@3.6.0 start uit.')
  }
  if (stack.API_URL !== localUrl || !stack.ANON_KEY || !stack.SERVICE_ROLE_KEY) {
    throw new Error('De seeder verwacht de lokale Supabase-stack op 127.0.0.1:54321.')
  }
  return stack
}

async function run(label, operation) {
  const { data, error } = await operation
  if (error) throw new Error(label + ': ' + (error.message ?? error.code))
  return data
}

async function demoOwner(admin, auth) {
  const { data } = await auth.auth.signInWithPassword({ email, password })
  if (data.user) {
    if (data.user.app_metadata.barbr_local_demo !== true) {
      throw new Error('Dit lokale e-mailadres hoort al bij een ander account.')
    }
    await run('Demo-aanmeldsessie sluiten', auth.auth.signOut({ scope: 'local' }))
    if (data.user.app_metadata.barbr_platform_admin !== true) {
      await run('Lokaal platformbeheer beschikbaar maken', admin.auth.admin.updateUserById(data.user.id, {
        app_metadata: { ...data.user.app_metadata, barbr_platform_admin: true },
      }))
    }
    return data.user
  }
  const result = await run('Demoaccount aanmaken', admin.auth.admin.createUser({
    email, password, email_confirm: true,
    user_metadata: { first_name: 'BARBR', last_name: 'Demo' },
    app_metadata: { barbr_local_demo: true, barbr_platform_admin: true },
  }))
  return result.user
}

async function demoSalon(admin, ownerId) {
  const salon = await run('Demosalon zoeken', admin.from('salons').select('id').eq('slug', slug).maybeSingle())
  if (salon) {
    const membership = await run('Eigenaar controleren', admin.from('salon_managers').select('id')
      .eq('salon_id', salon.id).eq('user_id', ownerId).eq('role', 'owner').maybeSingle())
    if (!membership) throw new Error('De boekingslink barbr-demo is al in gebruik door een andere salon.')
    return salon.id
  }
  return run('Demosalon aanmaken', admin.rpc('register_salon', {
    p_owner: ownerId, p_name: 'BARBR Demo', p_slug: slug, p_phone: '', p_country: 'NL',
    p_kvk: null, p_address: 'Demostraat 1', p_invites: [],
  }))
}

const dayFormat = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Amsterdam', year: 'numeric', month: '2-digit', day: '2-digit',
})
const offsetFormat = new Intl.DateTimeFormat('en', { timeZone: 'Europe/Amsterdam', timeZoneName: 'longOffset' })

function appointmentTime(dayOffset, time) {
  const date = new Date(dayFormat.format(new Date()) + 'T12:00:00Z')
  date.setUTCDate(date.getUTCDate() + dayOffset)
  const offset = offsetFormat.formatToParts(date).find(part => part.type === 'timeZoneName').value.slice(3)
  return dayFormat.format(date) + 'T' + time + ':00' + offset
}

async function seedAppointments(admin, salonId) {
  const existing = await run('Demoafspraken controleren', admin.from('bookings').select('notes')
    .eq('salon_id', salonId).like('notes', seedMarker + ' %'))
  const notes = new Set(existing.map(item => item.notes))
  const missing = appointments.flatMap((item, index) => {
    const marker = seedMarker + ' ' + (index + 1)
    if (notes.has(marker)) return []
    const service = services[item.service]
    return [{
      salon_id: salonId, employee_id: employees[item.employee].id,
      booking_time: appointmentTime(item.day, item.time), customer_name: item.customer,
      service_ids: [service.id], service_names: service.name, total_price: service.price,
      total_duration: service.duration, status: item.status, notes: marker,
    }]
  })
  if (missing.length) await run('Demoafspraken vullen', admin.from('bookings').insert(missing))
  return existing.length + missing.length
}

async function main() {
  const stack = localStack()
  const options = { auth: { persistSession: false, autoRefreshToken: false } }
  const admin = createClient(localUrl, stack.SERVICE_ROLE_KEY, options)
  const auth = createClient(localUrl, stack.ANON_KEY, options)
  const owner = await demoOwner(admin, auth)
  const salonId = await demoSalon(admin, owner.id)

  await run('Lokale proefboekingen inschakelen', admin.from('kapper_salon_settings')
    .update({ requires_subscription: false }).eq('salon_id', salonId).select('salon_id').single())
  await run('Demoteam vullen', admin.from('employees')
    .upsert(employees.map(item => ({ ...item, salon_id: salonId })), { ignoreDuplicates: true }))
  await run('Demobehandelingen vullen', admin.from('services')
    .upsert(services.map(item => ({ ...item, salon_id: salonId })), { ignoreDuplicates: true }))
  const bookingCount = await seedAppointments(admin, salonId)
  console.log(`BARBR Demo • ${employees.length} medewerkers, ${services.length} behandelingen, ${bookingCount} afspraken`)
  console.log('Start de app met npm run dev:local.')
  console.log('Lokaal inloggen • ' + email + ' / ' + password)
}

main().catch(error => {
  console.error(error.message)
  process.exitCode = 1
})
