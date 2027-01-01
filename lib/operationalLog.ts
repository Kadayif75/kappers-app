import 'server-only'
import { createAdminClient } from './supabase/admin'

type Operation = 'mail.send' | 'mail.provider' | 'account.password-recovery' | 'reminders.load' | 'reminders.delivery' | 'stripe.sync'

export function reportOperationFailure(operation: Operation, details?: { status?: number | null; failedCount?: number }) {
  console.error({ service: 'barbr', operation, ...details })
}

export async function recordOperationHealth(operation: 'mail' | 'stripe' | 'reminders', ok: boolean) {
  try {
    await createAdminClient().rpc('barbr_platform_health_record', { p_operation: operation, p_ok: ok })
      .abortSignal(AbortSignal.timeout(1500)).throwOnError()
  } catch {
    // Recording a status cannot change the outcome of a send or webhook.
    console.warn({ service: 'barbr', operation: 'health.record', category: operation })
  }
}
