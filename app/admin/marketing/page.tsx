import Link from 'next/link'
import { Icon, PageHeading } from '../StudioUi'

export default function Marketing() {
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
          <Link className="text-link" href="/admin/boekingspagina">
            Bekijk je pagina <Icon name="arrow" size={16} />
          </Link>
        </section>
        <section className="panel feature-card">
          <span className="panel-icon">
            <Icon name="star" />
          </span>
          <h2>Licht reviews uit</h2>
          <p>Gebruik de ervaringen van klanten om je salon te presenteren.</p>
          <Link className="text-link" href="/admin/reviews">
            Beheer reviews <Icon name="arrow" size={16} />
          </Link>
        </section>
        <section className="panel feature-card">
          <span className="panel-icon">
            <Icon name="mail" />
          </span>
          <h2>Afspraakherinnering</h2>
          <p>Kies per vestiging wanneer klanten een e-mail over hun afspraak krijgen.</p>
          <Link className="text-link" href="/admin/instellingen?tab=email">
            Beheer afspraakherinneringen <Icon name="arrow" size={16} />
          </Link>
        </section>
      </div>
    </>
}
