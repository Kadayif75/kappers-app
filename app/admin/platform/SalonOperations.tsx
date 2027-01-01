import { platformDateTime } from './billing'
import ManagementForm from './ManagementForm'
import { managePlatformSalon, transferPlatformSalon } from './supportActions'
import type { PlatformEmployee, PlatformService, salonDiagnostics } from './salonDiagnostics'
import styles from './platform.module.css'

type Diagnosis = Awaited<ReturnType<typeof salonDiagnostics>>
const weekdays = ['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag', 'Zondag']

export function BookingDiagnosis({ salonId, diagnosis, archived, settings, owner }: {
  salonId: string; diagnosis: Diagnosis; archived: boolean; owner: boolean
  settings: { booking_enabled: boolean; platform_booking_paused: boolean; requires_subscription: boolean } | null
}) {
  const issues: { message: string; href: string; label: string }[] = []
  if (archived) issues.push({ message: 'Deze vestiging is gearchiveerd.', href: '#beheer', label: 'Archiefstatus beheren' })
  if (settings?.platform_booking_paused) issues.push({ message: 'Platformbeheer heeft online boeken gepauzeerd.', href: '#boekingsinstelling', label: 'Pauze beheren' })
  if (!settings?.booking_enabled) issues.push({ message: 'Online boeken staat uit in de saloninstellingen.', href: '#boekingsinstelling', label: 'Boeken inschakelen' })
  if (!owner) issues.push({ message: 'Er is geen eigenaar gekoppeld via de salonrollen.', href: '#eigenaars', label: 'Eigenaar controleren' })
  if (!diagnosis.bookable && settings?.requires_subscription && settings.booking_enabled && !settings.platform_booking_paused && !archived) {
    issues.push({ message: 'De salon heeft geen geldige toegang voor online boeken.', href: '#eigenaars', label: 'Abonnement of gratis toegang bekijken' })
  }
  if (!diagnosis.publicTeam) issues.push({ message: 'Geen actieve medewerker is zichtbaar op de boekingspagina.', href: '#team', label: 'Boekbaar team bekijken' })
  if (!diagnosis.activeServices) issues.push({ message: 'Geen actieve behandeling beschikbaar.', href: '#behandelingen', label: 'Behandelingen bekijken' })
  if (diagnosis.publicTeam > 0 && diagnosis.activeServices > 0 && !diagnosis.linkedEmployees) {
    issues.push({ message: 'Geen zichtbare medewerker kan een actieve behandeling uitvoeren.', href: '#behandelingen', label: 'Koppelingen bekijken' })
  }
  if (diagnosis.availabilityChecked && !diagnosis.first) {
    issues.push({ message: 'Binnen de komende 14 dagen is er geen vrij tijdstip voor een online behandeling.', href: '#openingstijden', label: 'Rooster en openingstijden bekijken' })
  }
  return <section className={`panel ${styles.diagnosis}`} id="boekingsdiagnose">
    <div className={styles.sectionHeading}><h2>Boekingsdiagnose</h2>
      <span className={styles.badge} data-status={!issues.length && diagnosis.first ? 'active' : 'past_due'}>
        {issues.length ? 'Aandacht nodig' : diagnosis.first ? 'Online boekbaar' : 'Controleer beschikbaarheid'}
      </span>
    </div>
    {issues.length > 0 && <ul className={styles.issueList}>{issues.map(issue => <li key={issue.message}>
      <span>{issue.message}</span><a href={issue.href}>{issue.label}</a>
    </li>)}</ul>}
    {diagnosis.first && <p>Eerst beschikbaar op <strong>{platformDateTime(diagnosis.first.instant)}</strong> voor {diagnosis.first.service} bij {diagnosis.first.employee}.</p>}
    {diagnosis.bookable && diagnosis.linkedEmployees > 0 && !diagnosis.availabilityChecked &&
      <p className={styles.secondaryText}>Bekijk de boekingspagina voor actuele beschikbaarheid bij deze vestiging.</p>}
    {settings && <ManagementForm action={managePlatformSalon.bind(null, salonId, null)} operation="booking" label="Boekingsinstelling opslaan">
      <label className={styles.check}><input type="checkbox" name="enabled" defaultChecked={settings.booking_enabled} /> Online boeken toestaan</label>
    </ManagementForm>}
  </section>
}

export function SalonSetup({ salonId, diagnosis }: { salonId: string; diagnosis: Diagnosis }) {
  const setting = managePlatformSalon.bind(null, salonId, null)
  return <>
    <section className="panel" id="team">
      <h2>Team en online zichtbaarheid</h2>
      {diagnosis.staff.map(person => <details className={styles.confirm} key={person.id}>
        <summary>{person.name} · {person.is_active && person.shown_on_page ? 'Online zichtbaar' : 'Niet online zichtbaar'}</summary>
        <EmployeeForm salonId={salonId} person={person} />
      </details>)}
      {!diagnosis.staff.length && <p className={styles.empty}>Deze vestiging heeft nog geen medewerkers.</p>}
      <details className={styles.confirm}>
        <summary>Medewerker toevoegen</summary>
        <EmployeeForm salonId={salonId} />
      </details>
    </section>
    <section className="panel" id="behandelingen">
      <h2>Behandelingen en koppelingen</h2>
      {diagnosis.services.map(service => {
        const assigned = diagnosis.staff.filter(person => service.employee_ids?.includes(person.id))
        return <details className={styles.confirm} key={service.id}><summary>{service.name} · {service.active ? 'Actief' : 'Inactief'}</summary>
          <small className={styles.secondaryText}>{service.duration} min · {service.employee_ids?.length
            ? assigned.map(person => person.name).join(', ') || 'Geen geldige medewerker' : 'Alle medewerkers'}</small>
          <ServiceForm salonId={salonId} service={service} staff={diagnosis.staff} />
        </details>
      })}
      {!diagnosis.services.length && <p className={styles.empty}>Deze vestiging heeft nog geen behandelingen.</p>}
      <details className={styles.confirm}>
        <summary>Behandeling toevoegen</summary>
        <ServiceForm salonId={salonId} staff={diagnosis.staff} />
      </details>
    </section>
    <section className="panel" id="openingstijden">
      <h2>Openingstijden</h2>
      {diagnosis.settings?.opening_hours.map((day, index) => <details className={styles.confirm} key={weekdays[index]}>
        <summary>{weekdays[index]} · {day.open ? day.slots.map(slot => slot.start + '–' + slot.end).join(', ') : 'Gesloten'}</summary>
        <ManagementForm action={setting} operation="opening" label={weekdays[index] + ' opslaan'}>
          <input type="hidden" name="day" value={index} />
          <label className={styles.check}><input type="checkbox" name="open" defaultChecked={day.open} /> Geopend</label>
          {[...day.slots, { start: '', end: '' }].slice(0, 10).map((slot, position) => <div className={styles.formColumns} key={position}>
            <label>Vanaf <input type="time" name="start" defaultValue={slot.start} /></label>
            <label>Tot <input type="time" name="end" defaultValue={slot.end} /></label>
          </div>)}
        </ManagementForm>
      </details>)}
      {!diagnosis.settings && <p className={styles.empty}>Er is geen rooster gevonden voor deze vestiging.</p>}
    </section>
    <section className="panel" id="widget">
      <h2>Widget en toegestane websites</h2>
      <p className={styles.secondaryText}>Vul één website per regel in. Een lege lijst blokkeert insluiten, tenzij je alle HTTPS-websites toestaat.</p>
      <ManagementForm action={setting} operation="widget" label="Widgettoegang opslaan">
        <label className={styles.check}><input type="checkbox" name="allowAll" defaultChecked={diagnosis.widget?.origins === null} /> Alle HTTPS-websites toestaan</label>
        <label>Toegestane websites <textarea name="origins" rows={4} maxLength={3000} defaultValue={diagnosis.widget?.origins?.join('\n') ?? ''} /></label>
      </ManagementForm>
    </section>
  </>
}

function EmployeeForm({ salonId, person }: { salonId: string; person?: PlatformEmployee }) {
  return <ManagementForm action={managePlatformSalon.bind(null, salonId, person?.id ?? null)} operation="employee_edit"
    label={person ? 'Medewerker opslaan' : 'Medewerker toevoegen'}>
    <label>Naam <input name="name" defaultValue={person?.name} maxLength={100} required /></label>
    <div className={styles.formColumns}>
      <label>Werkt vanaf <input name="start" type="time" defaultValue={person?.start_time?.slice(0, 5) ?? '09:00'} required /></label>
      <label>Werkt tot <input name="end" type="time" defaultValue={person?.end_time?.slice(0, 5) ?? '17:00'} required /></label>
    </div>
    <div className={styles.formColumns} role="group" aria-label="Werkdagen">
      {weekdays.map((day, index) => <label className={styles.check} key={day}>
        <input type="checkbox" name="days" value={(index + 1) % 7}
          defaultChecked={person ? person.working_days?.includes((index + 1) % 7) : index < 5} /> {day}
      </label>)}
    </div>
    <label className={styles.check}><input name="enabled" type="checkbox" defaultChecked={person?.shown_on_page ?? true} /> Toon op de boekingspagina</label>
  </ManagementForm>
}

function ServiceForm({ salonId, service, staff }: { salonId: string; service?: PlatformService; staff: PlatformEmployee[] }) {
  return <ManagementForm action={managePlatformSalon.bind(null, salonId, service?.id ?? null)} operation="service_edit"
    label={service ? 'Behandeling opslaan' : 'Behandeling toevoegen'}>
    <label>Behandeling <input name="name" defaultValue={service?.name} maxLength={100} required /></label>
    <div className={styles.formColumns}>
      <label>Prijs in euro <input type="number" name="price" min={0} step={0.01} max={99999.99} defaultValue={service?.price} required /></label>
      <label>Duur in minuten <input type="number" name="duration" min={1} max={1440} defaultValue={service?.duration ?? 30} required /></label>
    </div>
    <label className={styles.check}><input name="enabled" type="checkbox" defaultChecked={service?.active ?? true} /> Actieve behandeling</label>
    {staff.length > 0 && <div role="group" aria-label="Gekoppelde medewerkers">
      <p className={styles.secondaryText}>Zonder selectie kunnen alle medewerkers deze behandeling uitvoeren.</p>
      {staff.map(person => <label className={styles.check} key={person.id}>
        <input name="employees" value={person.id} type="checkbox" defaultChecked={service?.employee_ids?.includes(person.id)} /> {person.name}
      </label>)}
    </div>}
  </ManagementForm>
}

export function SalonAdministration({ salonId, archived, ownerId, canTransfer }: {
  salonId: string; archived: boolean; ownerId?: string; canTransfer: boolean
}) {
  return <section className="panel" id="beheer">
    <h2>Vestigingsbeheer</h2>
    <details className={styles.confirm}>
      <summary>{archived ? 'Vestiging herstellen' : 'Vestiging archiveren'}</summary>
      <p className={styles.secondaryText}>Een gearchiveerde vestiging verdwijnt uit de openbare salonlijst en neemt geen online boekingen aan. Afspraken, team en facturatie blijven beschikbaar.</p>
      <ManagementForm action={managePlatformSalon.bind(null, salonId, null)} operation={archived ? 'restore' : 'archive'}
        label={archived ? 'Vestiging herstellen' : 'Vestiging archiveren'} destructive={!archived}>
        <label className={styles.check}><input name="confirmed" type="checkbox" required /> Ik bevestig deze wijziging.</label>
      </ManagementForm>
    </details>
    {canTransfer && <details className={styles.confirm}>
      <summary>{ownerId ? 'Eigendom overdragen' : 'Eigenaar koppelen'}</summary>
      <p className={styles.secondaryText}>Gebruik het account-ID van de nieuwe eigenaar. De vestiging telt daarna voor diens pakketlimieten. Stripe-abonnementen blijven bij hun eigen account.</p>
      <ManagementForm action={transferPlatformSalon.bind(null, salonId, ownerId ?? null)} label={ownerId ? 'Eigendom overdragen' : 'Eigenaar koppelen'} destructive>
        <label>Account-ID nieuwe eigenaar <input name="accountId" maxLength={36} required /></label>
        <label>Typ OVERDRAGEN <input name="confirmation" autoComplete="off" maxLength={10} required /></label>
      </ManagementForm>
    </details>}
  </section>
}
