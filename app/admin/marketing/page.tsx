import { Icon, PageHeading } from '../StudioUi'
import { activeSalon } from '@/lib/supabase/management'

export default async function Marketing() {
  const salon = await activeSalon()
  return <>
      <PageHeading
        title="Marketing"
        description="Laat meer klanten je salon ontdekken en terugkomen."
      />
      <div className="card-grid">
        <section className="panel feature-card">
          <span className="panel-icon">
            <Icon name="link" />
          </span>
          <h2>Deel je boekingspagina</h2>
          <p>Bekijk de pagina die nieuwe klanten te zien krijgen.</p>
          <a className="text-link" href="/admin/boekingspagina">
            Bekijk je pagina <Icon name="arrow" size={16} />
          </a>
        </section>
        <section className="panel feature-card">
          <span className="panel-icon">
            <Icon name="star" />
          </span>
          <h2>Licht reviews uit</h2>
          <p>Gebruik de ervaringen van klanten om je salon te presenteren.</p>
          <a className="text-link" href="/admin/reviews">
            Beheer reviews <Icon name="arrow" size={16} />
          </a>
        </section>
        <section className="panel feature-card">
          <span className="panel-icon">
            <Icon name="mail" />
          </span>
          <h2>Afspraakherinnering</h2>
          <p>Bekijk een voorbeeld van een herinnering voor je klanten.</p>
          <details>
            <summary className="text-link">Voorbeeld bekijken</summary>
            <p>Je hebt morgen een afspraak bij {salon.name}. Tot dan!</p>
          </details>
        </section>
      </div>
    </>
}
