'use client'
import { Translated } from '@/components/LanguageProvider'
import { useState } from 'react'
import { Avatar, PageHeading } from '../StudioUi'

export default function Customers({ customers }: { customers: {name: string; email: string; visits: string[]}[] }) {
  const [query, setQuery] = useState('')
  const [index, setIndex] = useState(0)
  const matches = customers.filter(person => (person.name + ' ' + person.email).toLowerCase().includes(query.toLowerCase()))
  const selected = matches[index]
  return <>
    <PageHeading title="Klanten" description={customers.length + ' klanten met afspraken'} />
    <div className="split-layout">
      <section className="panel directory">
        <input className="w-full p-4" type="search" aria-label="Zoek klant" placeholder="Zoek klant" value={query} onChange={event => {
          setQuery(event.target.value)
          setIndex(0)
        }} />
        <div className="directory-results">
          {matches.map((person, i) => <button key={i} className="directory-row" aria-pressed={i === index} onClick={() => setIndex(i)}>
            <Avatar name={person.name} /><span className="stacked-text"><strong>{person.name}</strong><small>{person.email}</small></span>
          </button>)}
          {!matches.length && <p className="no-results"><Translated value={"Geen klanten gevonden."} /></p>}
        </div>
      </section>
      {selected && <section className="panel record-panel">
        <div className="record-body">
          <h2>{selected.name}</h2><p>{selected.email}</p>
          {selected.visits.map((visit, i) => <div key={i} className="info-row">{visit}</div>)}
        </div>
      </section>}
    </div>
  </>
}
