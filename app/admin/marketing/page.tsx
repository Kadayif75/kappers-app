import { Translated } from '@/components/LanguageProvider'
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
          <h2><Translated value={"Deel je boekingspagina"} /></h2>
          <p><Translated value={"Bekijk de pagina die nieuwe klanten te zien krijgen."} /></p>
          <Link className="text-link" href="/admin/boekingspagina">
            <Translated value={"Bekijk je pagina"} /> <Icon name="arrow" size={16} />
          </Link>
        </section>
        <section className="panel feature-card">
          <span className="panel-icon">
            <Icon name="star" />
          </span>
          <h2><Translated value={"Licht reviews uit"} /></h2>
          <p><Translated value={"Gebruik de ervaringen van klanten om je salon te presenteren."} /></p>
          <Link className="text-link" href="/admin/reviews">
            <Translated value={"Beheer reviews"} /> <Icon name="arrow" size={16} />
          </Link>
        </section>
        <section className="panel feature-card">
          <span className="panel-icon">
            <Icon name="mail" />
          </span>
          <h2><Translated value={"Afspraakherinnering"} /></h2>
          <p><Translated value={"Kies per vestiging wanneer klanten een e-mail over hun afspraak krijgen."} /></p>
          <Link className="text-link" href="/admin/instellingen?tab=email">
            <Translated value={"Beheer afspraakherinneringen"} /> <Icon name="arrow" size={16} />
          </Link>
        </section>
      </div>
    </>
}
