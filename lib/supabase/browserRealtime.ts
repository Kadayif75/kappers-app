import type { WorkspaceSubscription } from '@/services/contracts'
import { createClient } from './client'

const tables: Record<WorkspaceSubscription['collection'], string> = {
  appointments: 'bookings',
  staff: 'employees',
  invitations: 'salon_invitations',
  treatments: 'services',
}

export function subscribeToWorkspace(name: string, subscriptions: WorkspaceSubscription[], onReconnect?: () => void) {
  const client = createClient()
  const channel = client.channel(name)
  let connected = false
  let active = true

  for (const { collection, scope, onChange } of subscriptions) {
    const employee = 'employeeId' in scope
    const column = employee ? 'employee_id' : 'salon_id'
    const id = employee ? scope.employeeId : scope.salonId
    // Keep the existing server filter for bookings. Other collections also invalidate
    // on a DELETE, where Postgres Changes can omit the salon and only returns the key.
    const filter = collection === 'appointments' ? `${column}=eq.${id}` : undefined

    channel.on('postgres_changes', { event: '*', schema: 'public', table: tables[collection], filter }, event => {
      if (!active) return
      if (event.eventType === 'DELETE') {
        onChange({ kind: 'deleted' })
        return
      }
      const row = event.new
      if (row[column] !== id) return
      onChange({
        kind: event.eventType === 'INSERT' ? 'created' : 'updated',
        id: typeof row.id === 'string' || typeof row.id === 'number' ? String(row.id) : undefined,
        customerName: typeof row.customer_name === 'string' ? row.customer_name : undefined,
        status: typeof row.status === 'string' ? row.status : undefined,
      })
    })
  }

  channel.subscribe(state => {
    if (!active || state !== 'SUBSCRIBED') return
    if (connected) onReconnect?.()
    connected = true
  })
  return () => {
    active = false
    void client.removeChannel(channel)
  }
}
