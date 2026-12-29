export type Salon = { id: string; name: string; slug: string }

export type BookingChoice = { salon_id: string; employee_id: string; service_ids: string[]; date: string }

export type BookingSummary = {
  id: string
  employee_id: string | null
  employees?: { name: string } | null
  booking_time: string
  customer_name: string
  customer_email?: string | null
  service_names?: string
  status?: string
  tip?: number
  total_duration?: number | string | null
  total_price?: number | string | null
}

export type Review = { id: string; featured: boolean; name: string; barber: string | null; rating: number; text: string }

export type CashTransaction = {
  id: string; time: string; type: 'Ontvangst' | 'Uitgave'
  description: string; amount: number; vat: string; author: string
}

export type CashLedger = { day: string; closed: boolean; opening: number | null; balance: number; transactions: CashTransaction[] }

export type CashCommand = { day: string } & (
  { kind: 'close' } |
  { kind: 'opening'; amount: number } |
  { kind: 'entry'; id: string; direction: 'income' | 'expense'; amount: number; vat: number; description: string }
)

export type SoundPreference = { sound: string; destination: 'dashboard' | 'off' }

export type WorkspaceChange = {
  kind: 'created' | 'updated' | 'deleted'
  id?: string
  customerName?: string
  status?: string
}

export type WorkspaceSubscription = {
  collection: 'appointments' | 'staff' | 'invitations' | 'treatments'
  scope: { salonId: string } | { employeeId: string }
  onChange: (event: WorkspaceChange) => void
}
