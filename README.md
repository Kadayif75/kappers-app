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

## Validatie voor boekingen

Voer de Supabase-migratie `20261220221944_input_validation.sql` uit vóór je deze appversie deployt. Openbare boekingen gebruiken een eenmalige e-mailcode. Controleer daarom vóór livegang de Resend-instellingen en `NEXT_PUBLIC_BASE_URL` met een proefboeking. In de lokale Docker-testomgeving gaat die e-mail naar Mailpit.

## Automatische afspraakherinneringen

De herinnering staat standaard aan, 25 uur voor de afspraak. Via **Instellingen → E-mail** kan elke vestiging de herinnering uitzetten of het verzendmoment aanpassen. Kies een interval van 30 minuten tot 7 dagen of een vaste Nederlandse kloktijd op de dag van de afspraak of maximaal 7 dagen eerder. De taak kan tot twee uur na het geplande verzendmoment opnieuw proberen zolang de afspraak nog moet beginnen. De annuleringslink verschijnt zolang de annuleringstermijn open is.

1. Pas de migraties `20261226230700_appointment_email_reminders.sql` en `20261226232214_appointment_reminder_timing.sql` toe en deploy de app met de bestaande Resend-instellingen en `NEXT_PUBLIC_BASE_URL=https://barbr.pw`.
2. Bewaar één willekeurige serversleutel van minstens 32 tekens als gevoelige productievariabele `APPOINTMENT_REMINDER_CRON_SECRET` in Vercel. Bewaar dezelfde waarde in Supabase Vault onder `barbr_appointment_reminder_cron_secret`. Deze sleutel is uitsluitend voor de herinneringstaak. Deploy opnieuw als de variabele na stap 1 is toegevoegd.
3. Schakel Supabase Cron (`pg_cron`) en `pg_net` in. Plan daarna onderstaande taak in het productieproject. [Supabase-documentatie over geplande HTTP-aanroepen](https://supabase.com/docs/guides/functions/schedule-functions)

```sql
select cron.schedule(
  'barbr-appointment-reminders',
  '*/5 * * * *',
  $job$
    select net.http_post(
      url := 'https://barbr.pw/api/cron/appointment-reminders',
      headers := jsonb_build_object(
        'Authorization', 'Bearer ' || decrypted_secret,
        'Content-Type', 'application/json'
      ),
      timeout_milliseconds := 60000
    )
    from vault.decrypted_secrets
    where name = 'barbr_appointment_reminder_cron_secret'
      and length(decrypted_secret) >= 32;
  $job$
);
```

Controleer de HTTP-respons in de Vercel-logs. Een succesvolle aanroep retourneert aantallen voor verzonden, overgeslagen en uitgestelde afspraken. Pauzeer verzending indien nodig met `select cron.unschedule('barbr-appointment-reminders');`.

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
