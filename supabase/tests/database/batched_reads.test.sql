begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(6);

insert into auth.users (id, email, email_confirmed_at) values
  ('14fa9fac-0bdc-4c7a-8211-31a5c04ee6a1', 'confirmed@example.invalid', now()),
  ('14fa9fac-0bdc-4c7a-8211-31a5c04ee6a2', 'unconfirmed@example.invalid', null),
  ('14fa9fac-0bdc-4c7a-8211-31a5c04ee6a3', 'other-salon@example.invalid', now());

insert into public.salons (id, name, slug) values
  ('14fa9fac-0bdc-4c7a-8211-31a5c04ee6b1', 'Salon Batch A', 'qa-batch-a'),
  ('14fa9fac-0bdc-4c7a-8211-31a5c04ee6b2', 'Salon Batch B', 'qa-batch-b');

insert into public.salon_managers (salon_id, user_id) values
  ('14fa9fac-0bdc-4c7a-8211-31a5c04ee6b1', '14fa9fac-0bdc-4c7a-8211-31a5c04ee6a1'),
  ('14fa9fac-0bdc-4c7a-8211-31a5c04ee6b1', '14fa9fac-0bdc-4c7a-8211-31a5c04ee6a2'),
  ('14fa9fac-0bdc-4c7a-8211-31a5c04ee6b2', '14fa9fac-0bdc-4c7a-8211-31a5c04ee6a3');

select ok(not has_function_privilege('authenticated', 'public.barbr_salon_manager_emails(uuid)', 'EXECUTE'),
  'Manager emails are inaccessible to signed-in browsers');
select ok(not has_function_privilege('anon', 'public.barbr_platform_actor_emails(uuid[])', 'EXECUTE'),
  'Platform actor emails are inaccessible to anonymous browsers');
select ok(not has_function_privilege('authenticated', 'barbr_private.platform_actor_emails(uuid[])', 'EXECUTE'),
  'The internal actor lookup is service-only');

set local role service_role;
select results_eq($$ select email from barbr_salon_manager_emails('14fa9fac-0bdc-4c7a-8211-31a5c04ee6b1') $$,
  $$ values ('confirmed@example.invalid'::text) $$, 'Only confirmed managers of the requested salon receive mail');
select results_eq($$ select email from barbr_platform_actor_emails(array['14fa9fac-0bdc-4c7a-8211-31a5c04ee6a1']::uuid[]) $$,
  $$ values ('confirmed@example.invalid'::text) $$, 'The platform lookup only returns requested users');
select is_empty($$ select * from barbr_platform_actor_emails(array_fill('14fa9fac-0bdc-4c7a-8211-31a5c04ee6a1'::uuid, array[51])) $$,
  'The platform lookup is bounded by the log page size');

select * from finish();
rollback;
