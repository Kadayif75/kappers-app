-- Local integration tests. Every fixture is scoped to this transaction.
begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(35);

insert into auth.users (id, email) values
  ('b6b323c4-5c0c-471f-b973-4c9603f79001','owner-a@example.invalid'),
  ('b6b323c4-5c0c-471f-b973-4c9603f79002','owner-b@example.invalid'),
  ('b6b323c4-5c0c-471f-b973-4c9603f79003','employee@example.invalid');
set local role service_role;
insert into public.kapper_billing (owner_id, stripe_customer, plan, status)
values ('b6b323c4-5c0c-471f-b973-4c9603f79001', 'cus_basic_fixture', 'basic', 'active');
select set_config('qa.a', register_salon('b6b323c4-5c0c-471f-b973-4c9603f79001',
  'Salon A','qa-salon-a','','NL',null,'','[{"name":"Employee","email":"employee@example.invalid"}]')::text,true);
select set_config('qa.b', register_salon('b6b323c4-5c0c-471f-b973-4c9603f79002',
  'Salon B','qa-salon-b','','NL',null,'','[]')::text,true);
select is((barbr_plan_usage('b6b323c4-5c0c-471f-b973-4c9603f79001')->>'barbers')::integer,
  1, 'A pending invitation reserves a barber place');
select throws_ok($$insert into employees(salon_id,name) values(current_setting('qa.a')::uuid,'Extra')$$,
  'PZ001','Je hebt de teamlimiet van je abonnement bereikt.','A pending invite fills Basic');
select throws_ok($$insert into salon_invitations(salon_id,name,email)
  values(current_setting('qa.b')::uuid,'Extra','other@example.invalid')$$,
  'PZ001','Je hebt een actief abonnement nodig om je team uit te breiden.','A draft salon cannot add a team');
select accept_salon_invitation((select token from salon_invitations where salon_id=current_setting('qa.a')::uuid),
  'b6b323c4-5c0c-471f-b973-4c9603f79003');
select is((select count(*) from employees where salon_id=current_setting('qa.a')::uuid), 1::bigint, 'Employee linked by invitation');
select throws_ok($$insert into salon_invitations(salon_id,name,email)
  values(current_setting('qa.a')::uuid,'Extra','other@example.invalid')$$,
  'PZ001','Je hebt de teamlimiet van je abonnement bereikt.','An active employee fills Basic');
select ok(not has_function_privilege('authenticated','public.barbr_plan_usage(uuid)','EXECUTE'),
  'Capacity use of a different owner is unreadable from the browser');
select ok(kapper_set_otp('qa@example.invalid',repeat('a',64)), 'Verification code created');
select ok(kapper_verify_otp('qa@example.invalid',repeat('a',64)), 'Code accepted once');
select ok(not kapper_verify_otp('qa@example.invalid',repeat('a',64)), 'Code cannot be reused');
select ok(not has_table_privilege('anon','public.bookings','SELECT'), 'No public customer access');
select ok(not has_column_privilege('authenticated','public.salon_invitations','token','SELECT'), 'Invitation tokens stay server-side');

set local role authenticated;
select set_config('request.jwt.claims','{"role":"authenticated","sub":"b6b323c4-5c0c-471f-b973-4c9603f79001"}',true);
select is((select count(*) from salons),1::bigint,'One salon visible to its owner');
with renamed as (
  update salons set name='Salón A Centrum' where id=current_setting('qa.a')::uuid returning name, slug
)
select is((select array[name, slug] from renamed),array['Salón A Centrum','qa-salon-a'],
  'An owner can rename their salon while keeping its booking and embed URL');
with renamed as (
  update salons set name='Andere salon' where id=current_setting('qa.b')::uuid returning id
)
select is((select count(*) from renamed),0::bigint,'An owner cannot rename another salon');
select ok(not has_column_privilege('authenticated','public.salons','slug','UPDATE'),
  'Owners cannot set the booking URL directly');
select ok(not has_table_privilege('anon','public.salon_urls','SELECT'), 'URL history stays server-side');
select is((select count(*) from salon_preferences),1::bigint,'Settings view follows row policies');
select is((select jsonb_array_length(opening_hours) from salon_preferences),7,'Full week available');
select throws_ok($$insert into services(salon_id,name,duration,price) values
  (current_setting('qa.b')::uuid,'Other',30,20)$$,'42501',null,'Cannot add a service to another salon');
select ok(not has_column_privilege('authenticated','public.kapper_salon_settings','requires_subscription','UPDATE'),
  'Owners cannot circumvent billing');
insert into cash_days(salon_id,day,opening) values(current_setting('qa.a')::uuid,current_date,100);
insert into kapper_cash_entries(salon_id,occurred_on,kind,payment_method,description,amount_cents)
  values(current_setting('qa.a')::uuid,current_date,'income','cash','Haircut',2250);
select is((cashbook_day(current_setting('qa.a')::uuid,current_date)->>'balance')::int,2350,'Balance is calculated in cents');
update cash_days set closed=true where day=current_date;
select throws_ok($$insert into kapper_cash_entries(salon_id,occurred_on,kind,payment_method,description,amount_cents)
  values(current_setting('qa.a')::uuid,current_date,'income','cash','Haircut',2250)$$,
  'P0001','Deze kasdag is afgesloten','Closed day blocks new entries');
select set_config('request.jwt.claims','{"role":"authenticated","sub":"b6b323c4-5c0c-471f-b973-4c9603f79003"}',true);
select is((select count(*) from kapper_cash_entries),0::bigint,'An employee cannot read the cashbook');
with renamed as (
  update salons set name='Medewerkersnaam' where id=current_setting('qa.a')::uuid returning id
)
select is((select count(*) from renamed),0::bigint,'An employee cannot rename a salon they can see');
set local role service_role;
update salons set slug='qa-salon-b-current' where id=current_setting('qa.b')::uuid;
update salons set name='Salón A Centrum' where id=current_setting('qa.b')::uuid;
select is((select slug from salons where id=current_setting('qa.b')::uuid),'qa-salon-b-current',
  'Even a duplicate salon name leaves the current URL in place');
select is((select salon_id from salon_urls where slug='qa-salon-b'),current_setting('qa.b')::uuid,
  'An earlier URL still belongs to the original salon');
select throws_ok($$insert into salons(name,slug) values ('Nieuwe salon','qa-salon-b')$$,
  '23505','Deze boekingslink is al in gebruik.','A new salon cannot claim an earlier URL');
select is((select salon_id from salon_urls where slug='qa-salon-b-current'),current_setting('qa.b')::uuid,
  'The current URL is still reserved for the same salon');
select ok(not has_table_privilege('authenticated','public.barbr_platform_support_notes','SELECT'),
  'Support notes are not available to salon accounts');
select ok(not has_function_privilege('authenticated','public.barbr_platform_salon_setting(uuid,uuid,text,uuid,jsonb)','EXECUTE'),
  'Salon accounts cannot run platform management actions');
select ok(not has_column_privilege('authenticated','public.salons','platform_archived_at','UPDATE'),
  'Only the platform can archive a salon');
select ok(barbr_platform_salon_setting('b6b323c4-5c0c-471f-b973-4c9603f79001', current_setting('qa.a')::uuid, 'archive', null, null),
  'Platform can archive a salon');
select ok(not kapper_booking_allowed(current_setting('qa.a')::uuid), 'Archiving disables public bookings even with a paid plan');
select ok(barbr_platform_salon_setting('b6b323c4-5c0c-471f-b973-4c9603f79001', current_setting('qa.a')::uuid, 'restore', null, null),
  'Platform can restore a salon');
select ok(kapper_booking_allowed(current_setting('qa.a')::uuid), 'Restoring preserves the original public booking setting');
select * from finish();
rollback;
