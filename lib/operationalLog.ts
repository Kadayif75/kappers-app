import 'server-only'

type Operation = 'mail.send' | 'mail.provider' | 'account.password-recovery' | 'reminders.load' | 'reminders.delivery' | 'stripe.sync'

export function reportOperationFailure(operation: Operation, details?: { status?: number | null; failedCount?: number }) {
  console.error({ service: 'barbr', operation, ...details })
}
