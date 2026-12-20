'use client'

import { useEffect } from 'react'
import useSWR from 'swr'
import { createClient } from '@/lib/supabase/client'
import { showLiveToast } from '@/components/LiveToast'
import { bookingService } from '@/services/bookingService'
import TeamWorkspace from './TeamWorkspace'
import type { Employee, Invitation, TeamBooking } from './teamTypes'

type Team = { employees: Employee[]; invitations: Invitation[] }

async function teamRequest<T>(method: 'GET' | 'POST' | 'PUT' | 'DELETE', url: string, body?: object): Promise<T> {
  const response = await fetch(url, {
    method,
    cache: 'no-store',
    ...(body ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : {}),
  })
  const data = await response.json()
  if (!response.ok || !data.success) throw new Error(data.error || 'De wijziging is mislukt.')
  return data
}

export default function TeamView({ salonId, initialTeam, initialBookings }: {
  salonId: string
  initialTeam: Team | null
  initialBookings: TeamBooking[] | null
}) {
  const { data: team, error: teamError, mutate: loadTeam } = useSWR(
    ['team', salonId],
    () => teamRequest<Team>('GET', `/api/employees?details=team&salon_id=${encodeURIComponent(salonId)}`),
    { fallbackData: initialTeam ?? undefined },
  )
  const { data: bookings, error: bookingError, mutate: loadBookings } = useSWR<TeamBooking[]>(
    ['bookings', salonId], () => bookingService.getAllBookings(salonId),
    { fallbackData: initialBookings ?? undefined },
  )

  useEffect(() => {
    const supabase = createClient()
    let connected = false
    const channel = supabase
      .channel(`team-changes-${salonId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'employees' }, event => {
        if (event.eventType !== 'DELETE' && event.new.salon_id !== salonId) return
        if (event.eventType === 'INSERT') showLiveToast('Medewerker toegevoegd', 'Een medewerker is toegevoegd aan het team', '👥')
        void loadTeam()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'salon_invitations' }, event => {
        if (event.eventType !== 'DELETE' && event.new.salon_id !== salonId) return
        void loadTeam()
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'bookings', filter: `salon_id=eq.${salonId}` }, () => { void loadBookings() })
      .subscribe(state => {
        if (state !== 'SUBSCRIBED') return
        if (connected) {
          void loadTeam()
          void loadBookings()
        }
        connected = true
      })
    return () => { void supabase.removeChannel(channel) }
  }, [salonId, loadTeam, loadBookings])

  function updateTeam(update: (current: Team) => Team) {
    return loadTeam(current => update(current ?? team ?? { employees: [], invitations: [] }), { revalidate: false })
  }

  async function save(employee: Employee) {
    const result = await teamRequest<{ employee: Employee }>('PUT', '/api/employees', {
      ...employee,
      salon_id: salonId,
      photo: employee.photo ?? null,
      experience: employee.experience ?? null,
    })
    await updateTeam(current => ({
      ...current,
      employees: current.employees.map(item => item.id === employee.id ? result.employee : item),
    }))
  }

  async function remove(id: string, type: 'employee' | 'invitation') {
    await teamRequest('DELETE', '/api/employees', { id, type, salon_id: salonId })
    await updateTeam(current => type === 'employee'
      ? { ...current, employees: current.employees.filter(item => item.id !== id) }
      : { ...current, invitations: current.invitations.filter(item => item.id !== id) })
  }

  async function sendInvitation(id: string) {
    await teamRequest('POST', '/api/send-invite', { salon_id: salonId, id })
  }

  async function add(name: string, email: string, invite: boolean) {
    const result = await teamRequest<{ invitation?: Invitation; employee?: Employee }>('POST', '/api/employees', {
      salon_id: salonId, name, email, type: invite ? 'invitation' : 'employee',
    })
    const { employee, invitation } = result
    await updateTeam(current => ({
      employees: employee ? [...current.employees.filter(item => item.id !== employee.id), employee] : current.employees,
      invitations: invitation ? [...current.invitations.filter(item => item.id !== invitation.id), invitation] : current.invitations,
    }))
    if (!invitation) return 'Medewerker toegevoegd.'
    try {
      await sendInvitation(invitation.id)
      return 'Uitnodiging verstuurd.'
    } catch {
      return 'Uitnodiging opgeslagen. De e-mail kon niet worden verstuurd.'
    }
  }

  return (
    <TeamWorkspace employees={team?.employees ?? []} invitations={team?.invitations ?? []} bookings={bookings ?? null}
      loading={!team && !teamError} teamError={Boolean(teamError)} bookingError={Boolean(bookingError)} onRetry={() => { void loadTeam() }}
      onSave={save} onRemove={remove} onAdd={add} onResend={sendInvitation} />
  )
}
