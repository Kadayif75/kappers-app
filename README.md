This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

## BARBR-accountinstellingen

Voeg voor e-mailadreswijzigingen de exacte URL van `/account-bevestigen` toe aan de Redirect URLs in Supabase Auth. Gebruik hetzelfde domein als bij de aanvraag en configureer de bevestigingsmail in Supabase. Het lokale project bevat de callback-URL's voor poort 3000 en de testomgeving op poort 3001.

Voor het Stripe-testportaal zijn een gekoppelde Stripe-testklant in `kapper_billing`, een beperkte sandboxsleutel in `STRIPE_RESTRICTED_KEY` en een portalconfiguratie in `STRIPE_PORTAL_CONFIGURATION` nodig. Bewaar die instellingen op de server. Deze route accepteert uitsluitend testmodus. Voor productie zijn Stripe-webhooks nodig die de abonnementsstatus in BARBR bijwerken.

## Taalkeuze

BARBR biedt Nederlands, Engels, Frans en Duits op de openbare boekingspagina, in de widget, op de inlog- en registratiepagina’s en in het beheerdashboard. De e-mails over afspraken ondersteunen dezelfde vier talen. **Account → Taal** slaat de keuze op bij het account. Bezoekers bewaren hun eigen keuze in de browser.

Zonder opgeslagen keuze gebruikt BARBR de browsertaal, daarna de beschikbare talen van het land dat Vercel opgeeft en als laatste Engels. De gedeelde paginalayout toont op iedere ingang in meertalige landen de ondersteunde lokale talen en de volledige beschikbare lijst. Pas vóór publicatie de migratie `20261227154529_booking_customer_locale.sql` toe. Daarin bewaart BARBR de taal per afspraak voor bevestigingen, wijzigingen en herinneringen.

De vertalingen in `lib/reviewedInterface.ts` worden bij `npm run build` meegenomen en hebben geen vertaalaccount of sleutel nodig. Voor projecten die optioneel extra catalogi via Google Cloud Translation willen genereren, is er de aparte opdracht `npm run translations:sync`. Met `-- --preview` berekent die vooraf het aantal te vertalen tekens. De opdracht gebruikt `GOOGLE_TRANSLATION_API_KEY` en verwerkt alleen vaste interfaceteksten uit de code. [Cloud Translation Basic installeren](https://cloud.google.com/translate/docs/setup)

## Validatie voor boekingen

Voer de Supabase-migratie `20261220221944_input_validation.sql` uit vóór je deze appversie deployt. Openbare boekingen gebruiken een eenmalige e-mailcode. Controleer daarom vóór livegang de Resend-instellingen en `NEXT_PUBLIC_BASE_URL` met een proefboeking. In de lokale Docker-testomgeving gaat die e-mail naar Mailpit.

## Automatische afspraakherinneringen

De herinnering staat standaard aan, 25 uur voor de afspraak. Via **Instellingen → E-mail** kan elke vestiging de herinnering uitzetten of het verzendmoment aanpassen. Kies een interval van 30 minuten tot 7 dagen of een vaste Nederlandse kloktijd op de dag van de afspraak of maximaal 7 dagen eerder. De taak kan tot twee uur na het geplande verzendmoment opnieuw proberen zolang de afspraak nog moet beginnen. De annuleringslink verschijnt zolang de annuleringstermijn open is.

1. Pas de migraties `20261226230700_appointment_email_reminders.sql` en `20261226232214_appointment_reminder_timing.sql` toe en deploy de app met de bestaande Resend-instellingen en `NEXT_PUBLIC_BASE_URL=https://barbr.pw`.
2. Bewaar één willekeurige serversleutel van minstens 32 tekens als gevoelige productievariabele `APPOINTMENT_REMINDER_CRON_SECRET` in Vercel. Bewaar dezelfde waarde in Supabase Vault onder `barbr_appointment_reminder_cron_secret`. Deze sleutel is uitsluitend voor de herinneringstaak. Deploy opnieuw als de variabele na stap 1 is toegevoegd.
3. Schakel Supabase Cron (`pg_cron`) en de `http`-extensie in. Plan daarna onderstaande taak als databasebeheerder in het productieproject. De sleutel wordt alleen tijdens de HTTPS-aanroep uit Vault gelezen. [Supabase-documentatie over de HTTP-extensie](https://supabase.com/docs/guides/database/extensions/http)

```sql
select cron.schedule(
  'barbr-appointment-reminders',
  '*/5 * * * *',
  $job$
  do $run$
  declare
    response_status integer;
  begin
    perform set_config('http.curlopt_timeout_msec', '65000', true);
    select response.status into response_status
    from vault.decrypted_secrets secret
    cross join lateral extensions.http(row(
      'POST',
      'https://barbr.pw/api/cron/appointment-reminders',
      array[extensions.http_header('Authorization', 'Bearer ' || secret.decrypted_secret)],
      'application/json',
      '{}'
    )::extensions.http_request) response
    where secret.name = 'barbr_appointment_reminder_cron_secret'
      and length(secret.decrypted_secret) >= 32;
    if response_status is distinct from 200 then
      raise exception 'BARBR afspraakherinneringen HTTP %', coalesce(response_status::text, 'geen respons');
    end if;
  end;
  $run$;
  $job$
);
```

Controleer de uitvoeringen in Supabase Cron. Een geslaagde uitvoering ontvangt HTTP 200 van de verzendroute. Pauzeer verzending indien nodig met `select cron.unschedule('barbr-appointment-reminders');`.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
