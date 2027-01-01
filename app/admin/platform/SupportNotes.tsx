import { platformDateTime } from './billing'
import { savePlatformNote } from './supportActions'
import ManagementForm from './ManagementForm'
import type { createAdminClient } from '@/lib/supabase/admin'
import styles from './platform.module.css'

export default async function SupportNotes({ db, kind, id }: {
  db: ReturnType<typeof createAdminClient>; kind: 'account' | 'salon'; id: string
}) {
  const { data: notes } = await db.from('barbr_platform_support_notes').select('id,body,created_at')
    .eq(kind === 'account' ? 'account_id' : 'salon_id', id).order('created_at', { ascending: false }).limit(25)
    .returns<{ id: string; body: string; created_at: string }[]>().throwOnError()
  return <section className="panel" id="support">
    <h2>Interne supportnotities</h2>
    <ManagementForm action={savePlatformNote.bind(null, kind, id)} label="Notitie toevoegen">
      <label>Notitie <textarea name="note" rows={3} maxLength={2000} required /></label>
    </ManagementForm>
    {notes.length ? <ul className={styles.notes}>
      {notes.map(note => <li key={note.id}>
        <time dateTime={note.created_at}>{platformDateTime(note.created_at)}</time><p>{note.body}</p>
      </li>)}
    </ul> : <p className={styles.empty}>Er zijn nog geen supportnotities.</p>}
  </section>
}
