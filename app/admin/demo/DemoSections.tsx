'use client'

import Link from 'next/link'
import { Translated, useLanguage } from '@/components/LanguageProvider'
import { adminRoutes, demoSalonName } from '../adminRoutes'
import { offsetDays, salonDay } from '../agenda/agendaDate'
import { euro, type Page } from '../studioData'
import { demoEmployees, demoReviews, demoServices, type DemoBooking } from './data'
import styles from './demo.module.css'

type Section = Exclude<Page, 'Overzicht' | 'Agenda' | 'Klanten' | 'Inzichten'>
type Entry = { id?: string; title: string; detail: string; value?: string }
const examples: Record<Exclude<Section, 'Kasboek' | 'Betalingen'>, { heading: string; entries: Entry[] }> = {
  Team: { heading: 'Medewerkers', entries: demoEmployees.map(person => ({ title: person.name, detail: person.specialty, value: 'Actief' })) },
  Behandelingen: { heading: 'Behandelaanbod', entries: demoServices.map(service => ({
    title: service.name, detail: `${service.duration} min · ${service.description}`, value: euro(service.price),
  })) },
  Reviews: { heading: 'Klantbeoordelingen', entries: demoReviews.map(review => ({
    title: review.name, detail: `${review.text} Geholpen door ${review.barber}.`, value: `${review.rating} / 5 sterren`,
  })) },
  Boekingspagina: { heading: demoSalonName, entries: demoServices.map(service => ({
    title: service.name, detail: `${service.duration} min · ${service.description}`, value: euro(service.price),
  })) },
  Locaties: { heading: 'Vestigingen', entries: [{ title: demoSalonName, detail: 'Demostraat 1 · Eindhoven', value: 'Hoofdlocatie' }] },
  Schermen: { heading: 'Wachtrij', entries: [
    { title: 'Hoofdscherm', detail: 'Wachtruimte', value: 'Actief' },
    { title: 'Robin Demo', detail: 'Knippen bij Noor Demo', value: 'Aan de beurt' },
    { title: 'Mika Demo', detail: 'Skin fade bij Riley Demo', value: 'Wachtend' },
  ] },
  Marketing: { heading: 'Boekingspagina en reviews', entries: [
    { title: 'Boekingen delen', detail: 'Deel je boekingslink via je website en sociale kanalen.' },
    { title: 'Reviews uitlichten', detail: 'Voorbeeldreviews voor je boekingspagina.', value: String(demoReviews.length) },
  ] },
  Openingstijden: { heading: 'Weekrooster', entries: ['Maandag', 'Dinsdag', 'Woensdag', 'Donderdag', 'Vrijdag', 'Zaterdag', 'Zondag']
    .map(title => ({ title, detail: 'Geopend', value: '09:00 – 18:00' })) },
  Instellingen: { heading: 'Bedrijfsregels', entries: [
    { title: 'Online boeken', detail: 'Klanten kunnen online een behandeling kiezen.', value: 'Aan' },
    { title: 'Vooruit boeken', detail: 'Tijdstippen verschijnen tot twee weken vooruit.', value: '14 dagen' },
    { title: 'Annuleren', detail: 'Klanten kunnen tot 24 uur van tevoren annuleren.', value: '24 uur' },
  ] },
}

export default function DemoSections({ section, bookings, today }: { section: Section; bookings: DemoBooking[]; today: string }) {
  const { translate } = useLanguage()
  const settled = bookings.filter(booking => booking.status === 'completed' && salonDay(new Date(booking.booking_time)) >= offsetDays(today, -3))
  const revenue = settled.reduce((sum, booking) => sum + booking.total_price + booking.tip, 0)
  const { heading, entries } = section === 'Kasboek' || section === 'Betalingen' ? {
    heading: section === 'Kasboek' ? 'Kassaldo' : 'Ontvangen betalingen',
    entries: [
      { title: 'Totaal afgelopen vier dagen', detail: translate('Afgeronde afspraken') + ` · ${settled.length}`, value: euro(revenue) },
      ...settled.slice(-5).reverse().map(booking => ({
        id: booking.id, title: booking.customer_name, detail: booking.service_names, value: euro(booking.total_price + booking.tip),
      })),
    ],
  } : examples[section]

  return <div className={styles.sample}>
    {!['Team', 'Behandelingen', 'Schermen', 'Openingstijden', 'Instellingen'].includes(section) &&
      <header className="page-heading"><h1>{translate(section)}</h1></header>}
    {section === 'Boekingspagina' && <section className="panel">
      <div className="record-body booking-share">
        <h2><Translated value="Boeken op je eigen website" /></h2>
        <p><Translated value="Koppel je salon om de insluitcode voor je website te krijgen." /></p>
        <div><Link className="button button-primary" href={adminRoutes.Locaties}><Translated value="Salon koppelen" /></Link></div>
      </div>
    </section>}
    <section className="panel record-body">
      <h2>{translate(heading)}</h2>
      <ul className={styles.entries}>{entries.map(entry => <li key={entry.id ?? entry.title}>
        <div><strong>{translate(entry.title)}</strong><p>{translate(entry.detail)}</p></div>
        {entry.value && <span>{translate(entry.value)}</span>}
      </li>)}</ul>
    </section>
  </div>
}
