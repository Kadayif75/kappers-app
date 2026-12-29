# Supabase voor Kappers

## Online werken

Met `npm run dev` gebruikt Next.js het project uit `.env.local`. Op deze computer is dat Barber. Wijzigingen via het dashboard komen dus in de online database. Open [Inloggen](http://localhost:3000/login) met een Supabase Auth-account van dit project. De CLI-login geeft geen toegang tot het dashboard.

De server gebruikt de volgende omgevingsvariabelen.

| Variabele | Doel |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Project-URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publiceerbare sleutel voor de browser en het inloggen |
| `SUPABASE_SERVICE_ROLE_KEY` | Geheime sleutel voor serverroutes die extra rechten nodig hebben |
| `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `NEXT_PUBLIC_BASE_URL` | E-mailverzending via Resend en de URL voor knoppen in de berichten |

Houd de geheime sleutel buiten de browser, versiebeheer en logbestanden. Herstart de ontwikkelserver als je de configuratie verandert. Gebruik bij een afzonderlijke hostingomgeving de eigen publieke URL en stel daar de variabelen vóór de build in.

## E-mail

Bij `npm run dev` met Barber gaan berichten echt naar de opgegeven adressen. Gebruik een [geverifieerd Resend-domein](https://resend.com/domains) en bewaar de [API-sleutel](https://resend.com/api-keys) alleen op de server. Een sleutel met alleen verzendrechten voor het afzenderdomein volstaat. Vul in `.env.local` de drie regels in.

```dotenv
RESEND_API_KEY=
RESEND_FROM_EMAIL=noreply@barbr.pw
NEXT_PUBLIC_BASE_URL=http://localhost:3000
```

Links met localhost werken alleen op de computer die Next.js draait. Zet bij publicatie de basis-URL op het echte HTTPS-adres van de website en bouw opnieuw. De productieserver accepteert geen localhost als basis voor Resend.

- Registratie verstuurt een code die tien minuten geldig is. Na bevestiging volgen een welkomstmail en afzonderlijke uitnodigingen. Via Team kun je een openstaande uitnodiging opnieuw versturen.
- Bij wachtwoordherstel maakt Supabase Auth de eenmalige code aan. De app verstuurt de link via Resend. De link wordt gebruikt zodra je het nieuwe wachtwoord opslaat.
- De klant krijgt een bevestiging met een persoonlijke annuleringslink. Bij een annulering of verplaatsing via de boekings-API krijgt de klant een wijzigingsmail. De beheerders van de vestiging ontvangen een aparte melding volgens Instellingen → E-mail notificaties. Rechtstreekse wijzigingen in de database versturen geen mail.
- Bij een verzendfout blijft een opgeslagen boeking geldig. De klant kan de annuleringslink op de bevestigingspagina bewaren. Controleer de afleverstatus in [Resend](https://resend.com/emails).

Zonder Resend verloopt de registratie via Supabase Auth met de e-mailbevestigingsinstelling van het project. Eventuele uitnodigingen worden bewaard. Een klant krijgt na het boeken de annuleringslink op de bevestigingspagina.

De BARBR-app en Supabase Auth gebruiken dezelfde HTML-opmaak uit `lib/mailLayout.mjs`. Draai `node scripts/generate-auth-mail.mjs` na een wijziging aan die opmaak. De bestanden in `supabase/templates` worden lokaal ingeladen vanuit `supabase/config.jsonc`. Werk de zes [Auth-templates in Supabase](https://supabase.com/docs/guides/auth/auth-email-templates) bij wanneer je het ontwerp publiceert. De mail die Stripe zelf verstuurt, wordt beheerd in Stripe.

### Inloggen op een nieuw apparaat

De migratie voor apparaatbevestiging begint uitgeschakeld. Pas de migratie toe, publiceer de bijbehorende appversie en controleer de mailverzending voordat je de controle activeert in de database van die omgeving.

```sql
update public.barbr_device_login_policy set enforced_at = now() where id and enforced_at is null;
```

Bestaande sessies blijven actief bij inschakelen. Een onbekende browser vraagt een eenmalige code, met vijf pogingen en tien minuten geldigheid. Na bevestiging herkent BARBR de browser dertig dagen. Na een wijziging van wachtwoord of inlogadres moeten browsers bij hun volgende aanmelding opnieuw worden bevestigd. BARBR bewaart voor deze controle een afgeleide van de browsercookie. De melding bevat een geschatte locatie als Vercel die bij de aanvraag levert. Gebruik Mailpit om lokaal beide berichten te testen.

Bij een verzendstoring kun je de controle in de betreffende omgeving terugzetten met `update public.barbr_device_login_policy set enforced_at = null where id;`. Bij opnieuw activeren vallen de dan bestaande sessies onder de overgangsregeling.

## Lokaal testen

Start Docker Desktop. Stop de bestaande Next.js-ontwikkelserver voordat je van omgeving wisselt. Voer in de projectmap uit

```powershell
npx supabase@3.6.0 start -x edge-runtime,logflare,vector,supavisor,imgproxy,storage-api
npx supabase@3.6.0 migration up
npm run dev:local
```

Het testcommando leest de lokale sleutels uit de draaiende Supabase-stack, schakelt Resend uit en stopt bij een ontbrekende lokale installatie. Testberichten vind je in [Mailpit](http://127.0.0.1:54324). Het commando laat `.env.local` intact. De lokale database en Auth-gebruikers staan los van Barber. Een nieuwe lokale installatie bevat geen bedrijfsgegevens.

Voor een gevulde testomgeving draai je `npm run seed:local` zodra de lokale migraties zijn toegepast. Dit voegt **BARBR Demo** toe met twee medewerkers, drie behandelingen en zes afspraken. Het commando toont de lokale demo-inloggegevens. Start de app met `npm run dev:local` en open [Lokaal inloggen](http://127.0.0.1:3000/login). Opnieuw seeden vult ontbrekende voorbeelden aan en laat bestaande voorbeeldafspraken op hun oorspronkelijke tijd staan.

Het lokale demoaccount heeft via het accountmenu toegang tot **Platformbeheer**. Daar kun je salons, accounts en abonnementen zoeken en online boekingen tijdelijk pauzeren per salon. Onder **Boekingspagina** kopieer je de directe link of HTML-insluitcode voor een salon.

Voer in een tweede terminal `npm run test:mail` uit terwijl `npm run dev:local` draait. Bij een afwijkende poort gebruik je bijvoorbeeld `npm run test:mail -- 3101`. De test controleert de e-mails in Mailpit met een tijdelijke lokale salon en ruimt de salon en het testaccount weer op.

Draai `npm run test:db` met de lokale stack actief. De databaseproeven draaien in een transactie die na afloop wordt teruggedraaid. Gebruik `npm run lint` en `npm run build` voor de webapp.

### Stripe-sandbox

Het BARBR-abonnement gebruikt drie terugkerende EUR-prijzen per maand. `base` is € 5,00 inclusief btw (`inclusive`) voor de eigenaar, twee medewerkers en twee vestigingen. `barber` is € 1,00 per extra medewerker en `location` is € 0,50 per extra vestiging, beide exclusief btw (`exclusive`). Gebruik vaste eenheidsprijzen (`per_unit`, `licensed`). Configureer de prijs-ID’s in `STRIPE_FLEX_PRICES` voor de sandbox en `STRIPE_LIVE_FLEX_PRICES` voor productie.

Maak in Stripe een nieuwe maandprijs van € 5,00 met `tax_behavior=inclusive` op het bestaande BARBR-basisproduct. Stripe laat de btw-instelling van een bestaande exclusieve prijs niet wijzigen. Zet het nieuwe prijs-ID in `base` en houd de ID’s voor `barber` en `location` aan. Vul bij `legacyBase` het oude prijs-ID in als er nog abonnementen op dat tarief staan. BARBR herkent die abonnementen via de webhook en laat hun basisprijs intact. [Prijzen en belastinggedrag in Stripe](https://docs.stripe.com/tax/products-prices-tax-codes-tax-behavior).

Bewaar een beperkte sandbox-sleutel als `STRIPE_RESTRICTED_KEY` in `.env.local`. Checkout gebruikt Customers, Checkout Sessions, Subscriptions en Prices. Gebruik voor het portaal `STRIPE_PORTAL_CONFIGURATION`. Zet toegang tot facturen, aanpassen van de betaalmethode en opzeggen aan het einde van de periode aan. Laat wijzigen van producten en aantallen in het portaal uitstaan. Die wijzigingen lopen via BARBR.

Log in bij je sandbox met de Stripe CLI. Stuur de betaal- en abonnementsgebeurtenissen door naar de lokaal draaiende app.

```powershell
stripe listen --forward-to http://127.0.0.1:3000/api/stripe/test-webhook --events checkout.session.completed,checkout.session.async_payment_succeeded,customer.subscription.created,customer.subscription.updated,customer.subscription.pending_update_applied,customer.subscription.deleted,customer.subscription.paused,customer.subscription.resumed,invoice.paid,invoice.payment_failed
```

Bewaar de signing secret uit de CLI als `STRIPE_WEBHOOK_SECRET` in `.env.local` en herstart `npm run dev:local`. Pas het poortnummer in het voorwaartsadres aan als je een andere lokale poort gebruikt. De webhook werkt pas met beide sandbox-instellingen. Het abonnement verschijnt nadat Stripe de testbetaling heeft bevestigd.

### Stripe beheren vanuit Platformbeheer

Open het abonnement van een account om een betaallink te maken of te mailen, aantallen te wijzigen of een opzegging te beheren. BARBR neemt het abonnement en de extra capaciteit over uit Stripe. Uitbreidingen worden over het resterende deel van de betaalperiode gefactureerd. Een lagere capaciteit geldt voor de volgende factuur en kan worden ingesteld zodra het daadwerkelijke gebruik binnen de nieuwe aantallen valt.

Voor productie gebruikt BARBR aparte Vercel-variabelen. Bewaar een beperkte live-sleutel als `STRIPE_LIVE_RESTRICTED_KEY` en de signing secret van `https://barbr.pw/api/stripe/webhook` als `STRIPE_LIVE_WEBHOOK_SECRET`. Stel de drie productieprijs-ID's in via `STRIPE_LIVE_FLEX_PRICES` en het portaal via `STRIPE_LIVE_PORTAL_CONFIGURATION`. De live-sleutel heeft daarnaast leesrechten nodig voor Stripe Tax Settings en Registrations, Charges en de Billing Portal-configuratie, en toegang om Billing Portal-sessies aan te maken. `STRIPE_LIVE_PRICES` is alleen bedoeld voor synchronisatie van eventuele bestaande abonnementen op de oude tarieven.

Ontvang in productie dezelfde webhookgebeurtenissen als hierboven plus `charge.dispute.created`, `charge.refunded` en `radar.early_fraud_warning.created`. Deze risico-events verschijnen bij gekoppelde klanten in het platformlogboek. Productie-Checkout vereist een actieve Stripe Tax-configuratie en ten minste één actieve registratie. Controleer per land waar je btw int en koppel de passende productbelastingcode. Zie [Stripe Tax instellen voor abonnementen](https://docs.stripe.com/billing/taxes/collect-taxes).

## Gegevens en toegangsrechten

- De actieve vestiging komt uit de salonkoppelingen van het ingelogde account. Een cookie bewaart de locatiekeuze. Postgres controleert de toegang per rij.
- De tabel `kapper_salon_settings` bewaart wijzigingen. De view `salon_preferences` vult ontbrekende instellingen aan, waaronder de openingstijden. Controleer die tijden per vestiging voordat je boekingen aanneemt.
- Status, fooi, tijdstip, medewerker en prijs komen uit de boekingen. De omzet op het dashboard is boekingswaarde exclusief annuleringen en no-shows. Contante transacties worden apart in het kasboek vastgelegd. Een kasdag afsluiten is definitief.
- Openbare boekingen vereisen een beschikbare medewerker, een actieve behandeling en toestemming om online te boeken. Voor salons met `requires_subscription` blijft de bestaande abonnementscontrole gelden.
- De integratiestatus van Google Agenda, de schermen en de e-mailvoorkeuren staan in de database. Externe synchronisatie en het koppelen van nieuwe tv's vragen om de betreffende diensten.
