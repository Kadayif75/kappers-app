import { Translated } from '@/components/LanguageProvider'
import { Icon, PageHeading } from '../StudioUi'
export default function Payments() {
  const features = [
    ["No-showkosten", "Breng kosten in rekening wanneer een klant niet komt opdagen."],
    ["Accepteer fooien", "Laat klanten tijdens of na het boeken een fooi toevoegen."],
    ["Directe uitbetaling", "Ontvang betalingen rechtstreeks op je Stripe-account."],
  ];
  return (
    <>
      <PageHeading title="Betalingen" description="Beheer hoe klanten online afrekenen." />
      <section className="panel feature-banner">
        <div className="panel-icon">
          <Icon name="card" size={24} />
        </div>
        <div>
          <span className="eyebrow"><Translated value={"Online betalingen"} /></span>
          <h2><Translated value={"Ontvang betalingen met Stripe"} /></h2>
          <p><Translated value={"Laat klanten hun afspraak direct afrekenen wanneer ze boeken."} /></p>
        </div>
        <button className="button button-primary" disabled>
          <Translated value={"Nog niet gekoppeld"} /> <Icon name="arrow" size={16} />
        </button>
      </section>
      <div className="card-grid section-spaced">
        {features.map(([title, text]) => (
          <article className="panel feature-card" key={title}>
            <span className="panel-icon">
              <Icon name="check" />
            </span>
            <h2>{title}</h2>
            <p>{text}</p>
          </article>
        ))}
      </div>
    </>
  );
}
