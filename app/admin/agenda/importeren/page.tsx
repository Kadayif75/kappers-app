import Link from 'next/link'
import { redirect } from 'next/navigation'
import { management } from '@/lib/supabase/management'
import { createClient } from '@/lib/supabase/server'
import { PageHeading } from '../../StudioUi'
import ImportWorkspace from './ImportWorkspace'
import styles from './calendarImport.module.css'

export const metadata = { title: 'Afspraken importeren | BARBR' }

export default async function ImportPage() {
  const { salon, ownedSalonIds } = await management()
  if (!salon) redirect('/admin/locaties')
  if (!ownedSalonIds.includes(salon.id)) redirect('/admin/agenda')
  const db = await createClient()
  const [{ data: employees }, { data: services }] = await Promise.all([
    db.from('employees').select('id,name,is_active').eq('salon_id', salon.id).order('name').throwOnError(),
    db.from('services').select('id,name').eq('salon_id', salon.id).order('name').throwOnError(),
  ])

  return <main className={styles.workspace}>
    <Link href="/admin/agenda" className="text-link">← Terug naar agenda</Link>
    <PageHeading title="Afspraken importeren" description={'Importeer afspraken in ' + salon.name + '.'} />
    {!employees.length
      ? <div className="panel"><p>Voeg eerst een medewerker toe aan deze vestiging zodat BARBR afspraken kan toewijzen.</p>
        <Link href="/admin/medewerkers" className="button">Naar medewerkers</Link></div>
      : <ImportWorkspace key={salon.id} salonId={salon.id} employees={employees} services={services} />}
  </main>
}
