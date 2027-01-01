'use client'
import { Translated, useLanguage } from '@/components/LanguageProvider'
import { useEffect, useState, type ReactNode } from 'react'
import Link from 'next/link'
import { Avatar, Calendar, Empty, Icon } from '../StudioUi'
import { formatDate, euro } from '../studioData'
import { salonDay } from '../agenda/agendaDate'
import { demoHref } from '../adminRoutes'

type Appointment = {
  id: string
  time: string
  name: string
  service: string
  confirmed: boolean
  barber: string
  duration: number
  status: string
  start: number
}

type TeamMember = {
  id: string
  name: string
  count: number
  specialty?: string
}

export type OverviewData = {
  date: string
  revenue: number
  bookings: number
  tips?: number
  waitlist?: number
  appointments: Appointment[]
  performance: TeamMember[]
  today: TeamMember[]
}

export function DatePicker({ date, setDate }: {date: string; setDate: (value: string) => void}) {
  const { locale, translate } = useLanguage()
  const [open, setOpen] = useState(false);
  return (
    <div className="popover-anchor">
      <button
        className="button button-outline date-button"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon name="calendar" size={16} />
        <span>{formatDate(date, locale)}</span>
        <Icon name="down" size={14} />
      </button>
      {open && (
        <>
          <button
            className="popover-dismiss"
            aria-label={translate('Sluit datumkiezer')}
            onClick={() => setOpen(false)}
          />
          <div className="popover date-popover">
            <Calendar
              selected={date}
              onSelect={(value) => {
                setDate(value);
                setOpen(false);
              }}
            />
            <button
              className="button button-outline full-width"
              onClick={() => {
                setDate(salonDay(new Date()));
                setOpen(false);
              }}
            >
              <Translated value={"Naar vandaag"} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}


export default function Overview({ data, status, date, setDate, salonName, accountName, initialTime, demo = false, checklist }: {
  data: OverviewData
  status?: string
  date: string
  setDate: (date: string) => void
  salonName: string
  accountName: string
  initialTime: number
  demo?: boolean
  checklist?: ReactNode
}) {
  const { locale, translate } = useLanguage()
  const [showAll, setShowAll] = useState(demo)
  const [detail, setDetail] = useState<Appointment | null>(null)
  const [now, setNow] = useState(initialTime)
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000)
    return () => clearInterval(timer)
  }, [])
  const sameDay = date === salonDay(new Date(now))
  const ordered = data.appointments
  const upcoming = ordered.filter(item => item.confirmed && item.start >= now)
  const next = upcoming[0]
  const schedule = showAll ? ordered : upcoming
  const currentTeam = data.today
  const ranking = data.performance
  const agendaHref = demo ? demoHref('Agenda') : '/admin/agenda'
  const teamHref = demo ? demoHref('Team') : '/admin/medewerkers'
  const topTotal = ranking[0]?.count || 1
  const numbers = [
    {
      title: "Omzet",
      value: euro(data.revenue, locale),
      note: "Geboekte omzet",
      icon: "wallet",
    },
    {
      title: "Boekingen",
      value: data.bookings,
      note: `${upcoming.length} ${translate('nog op de planning')}`,
      icon: "calendar",
    },
    { title: "Fooien", value: euro(data.tips ?? 0, locale), note: "Ontvangen fooien", icon: "heart" },
    { title: "Wachtrij", value: data.waitlist ?? 0, note: "Wachtende klanten", icon: "clock" },
  ] as const;

  return (
    <>
      {status && <p role="status">{translate(status)}</p>}
      {detail && <dialog ref={node => { if (node && !node.open) node.showModal() }} onClose={() => setDetail(null)} className="appointment-detail">
        <h2>{detail.name}</h2>
        <p>{formatDate(date, locale)} · {detail.time}</p>
        <p>{demo ? translate(detail.service) : detail.service} · {detail.duration} min · {detail.barber}</p>
        <form method="dialog"><button className="button button-primary"><Translated value={"Sluiten"} /></button></form>
      </dialog>}
      <section className="day-intro" aria-labelledby="day-title">
        <div className="day-editorial">
          <p className="section-index">
            <span /> {salonName} <b>/</b> <Translated value={"Dagoverzicht"} />
          </p>
          <h1 id="day-title">
            <Translated value={"De"} /> <em><Translated value={"werkdag."} /></em>
          </h1>
          <p className="day-greeting">
            {sameDay
              ? translate('Welkom, {name}. Zo staat je salon er vandaag voor.').replace('{name}', () => accountName.split(' ')[0])
              : translate('Bekijk de planning en cijfers van deze salondag.')}
          </p>
        </div>
        <div className="day-actions">
          {checklist}
          <DatePicker date={date} setDate={setDate} />
          <Link className="text-link" href={`${agendaHref}?date=${date}`}><Translated value={"Naar agenda"} /> <Icon name="arrow" /></Link>
        </div>
      </section>

      <section className="day-numbers" aria-label={translate('Kerncijfers voor de gekozen dag')}>
        {numbers.map(({ title, value, note, icon }) => (
          <div className="day-stat" key={title}>
            <div className="day-stat-title">
              <span>{translate(title)}</span>
              <Icon name={icon} size={17} />
            </div>
            <strong>{value}</strong>
              <small>{translate(note)}</small>
          </div>
        ))}
      </section>

      <div className="day-workspace">
        <section className="day-schedule" aria-labelledby="schedule-title">
          <div className="day-section-heading">
            <div>
              <p className="section-index"><Translated value={"Planning"} /></p>
              <h2 id="schedule-title"><Translated value={"Afspraken"} /></h2>
            </div>
            <div className="schedule-filter" role="group" aria-label={translate('Afspraakfilter')}>
              <button aria-pressed={!showAll} onClick={() => setShowAll(false)}>
                <Translated value={"Komend"} />
              </button>
              <button aria-pressed={showAll} onClick={() => setShowAll(true)}>
                <Translated value={"Hele dag"} />
              </button>
            </div>
          </div>
          {schedule.length ? (
            <ol className="day-timeline">
              {schedule.map((appointment) => (
                <li key={appointment.id}>
                  <button className="timeline-row" onClick={() => setDetail(appointment)}>
                    <time dateTime={`${date}T${appointment.time}`}>
                      {appointment.time}
                    </time>
                    <span className="timeline-point" aria-hidden="true" />
                    <span className="stacked-text">
                      <strong>{appointment.name}</strong>
                      <small>
                        {appointment.id === next?.id && `${translate('Volgende')} · `}
                        {demo ? translate(appointment.service) : appointment.service} · {appointment.duration} min
                      </small>
                    </span>
                    <span className="timeline-barber">
                      <Avatar name={appointment.barber} small />
                      <span>{appointment.barber.split(" ")[0]}</span>
                    </span>
                    <span className="timeline-status">{translate(appointment.status)}</span>
                    <Icon name="right" size={15} />
                  </button>
                </li>
              ))}
            </ol>
          ) : (
            <Empty
              icon="calendar"
              title={showAll ? "Geen afspraken op deze dag" : "Geen komende afspraken"}
              text="Kies een andere dag of open de agenda om een afspraak toe te voegen."
            />
          )}
        </section>

        <aside className="day-crew" aria-label={translate('Teamoverzicht')}>
          <section>
            <div className="day-section-heading">
              <div>
                <p className="section-index"><Translated value={"In de salon"} /></p>
                <h2><Translated value={"Barbers aan het werk"} /></h2>
              </div>
              <Link className="text-link" href={teamHref}><Translated value={"Team"} /> <Icon name="arrow" /></Link>
            </div>
            <div className="crew-grid">
              {currentTeam.map((barber) => (
                <Link
                  href={teamHref}
                  className="crew-person"
                  key={barber.id}
                >
                  <Avatar name={barber.name} />
                  <span className="stacked-text">
                    <strong>{barber.name}</strong>
                    <small>
                      {barber.count} {translate(barber.count === 1 ? 'afspraak' : 'afspraken')}
                    </small>
                  </span>
                </Link>
              ))}
            </div>
          </section>
          <section className="crew-ranking">
            <div className="day-section-heading">
              <div>
                <p className="section-index"><Translated value={"Alle afspraken"} /></p>
                <h2><Translated value={"Teamprestaties"} /></h2>
              </div>
              <Icon name="trophy" size={19} />
            </div>
            <div className="ranking">
              {ranking.map((barber, i) => (
                <div className="ranking-row" key={barber.id}>
                  <span className={i === 0 ? "rank-first" : ""}>
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <strong>{barber.name}</strong>
                  <span className="rank-track" aria-hidden="true">
                    <i style={{ width: `${(barber.count / topTotal) * 100}%` }} />
                  </span>
                  <b>{barber.count}</b>
                </div>
              ))}
            </div>
          </section>
        </aside>
      </div>
    </>
  );
}
