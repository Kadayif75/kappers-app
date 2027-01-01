import 'server-only'
import { revalidatePath } from 'next/cache'
import type { createAdminClient } from '@/lib/supabase/admin'

export type PlatformActionResult = { error?: string; message?: string; url?: string }
type Client = ReturnType<typeof createAdminClient>
type Activity = { actor_id: string; target_kind: 'account' | 'salon'; target_id?: string; action: string;
  details?: Record<string, string | number> }

export async function recordPlatformAction(
  db: Client, entry: Activity,
  run: (operationId: string) => Promise<PlatformActionResult & { targetId?: string }>,
): Promise<PlatformActionResult> {
  const { data, error } = await db.from('barbr_platform_activity')
    .insert({ ...entry, outcome: 'started' }).select('id').single()
  if (error || !data) return { error: 'Het logboek is niet beschikbaar. De actie is niet uitgevoerd.' }

  let outcome: 'succeeded' | 'failed' | 'unconfirmed'
  let result: PlatformActionResult & { targetId?: string }
  try {
    result = await run(data.id)
    outcome = result.error ? 'failed' : 'succeeded'
  } catch {
    result = { error: 'Het resultaat kon niet worden bevestigd. Vernieuw de pagina voordat je opnieuw probeert.' }
    outcome = 'unconfirmed'
  }
  const { error: auditError } = await db.from('barbr_platform_activity')
    .update({ outcome, target_id: result.targetId ?? entry.target_id ?? null }).eq('id', data.id)
  revalidatePath('/admin/platform/logboek')
  if (auditError) return { error: 'De actie is gestart, maar het logboek kon niet worden bijgewerkt. Controleer het resultaat.' }
  const { targetId, ...feedback } = result
  if (targetId) revalidatePath('/admin/platform/accounts/' + targetId)
  return feedback
}
