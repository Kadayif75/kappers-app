begin;

alter table public.kapper_salon_settings
  add column appointment_reminders boolean not null default true;

grant insert (appointment_reminders), update (appointment_reminders)
  on public.kapper_salon_settings to authenticated;

create or replace view public.salon_preferences with (security_invoker = true) as
select s.id as salon_id,
  coalesce(p.address, '') as address,
  coalesce(p.intro, '') as intro,
  coalesce(p.booking_enabled, true) as booking_enabled,
  coalesce(p.cancellation_hours, 24) as cancellation_hours,
  jsonb_build_object('evening', '', 'lead', 0, 'cancel', coalesce(p.cancellation_hours,24)*60,
    'move', 1440, 'fee', 0) || coalesce(p.rules, '{}'::jsonb) as rules,
  coalesce(p.opening_hours, (
    select jsonb_agg(jsonb_build_object('open', true, 'slots', jsonb_build_array(
      jsonb_build_object('start', opens, 'end', closes))) order by weekday)
    from (values (1, '09:00', '18:00'), (2, '09:00', '18:00'), (3, '09:00', '18:00'),
      (4, '09:00', '20:00'), (5, '09:00', '20:00'), (6, '09:00', '17:00'),
      (7, '10:00', '16:00')) as hours(weekday,opens,closes)
  )) as opening_hours,
  coalesce(p.closures, '[]'::jsonb) as closures,
  '{"new":true,"cancel":true,"moved":true}'::jsonb || coalesce(p.email,'{}'::jsonb) as email,
  '{"sound":"1","destination":"dashboard"}'::jsonb || coalesce(p.sound,'{}'::jsonb) as sound,
  coalesce(p.google_connected,false) as google_connected,
  p.updated_at,
  coalesce(p.appointment_reminders, true) as appointment_reminders
from public.salons s
left join public.kapper_salon_settings p on p.salon_id=s.id
where current_user='service_role' or s.id in (select salon_id from public.salon_managers);

create table public.appointment_reminder_deliveries (
  booking_id bigint not null references public.bookings (id) on delete cascade,
  booking_time timestamptz not null,
  lease_id uuid not null,
  lease_until timestamptz not null,
  sent_at timestamptz,
  primary key (booking_id, booking_time)
);

alter table public.appointment_reminder_deliveries enable row level security;
revoke all on public.appointment_reminder_deliveries from public, anon, authenticated, service_role;
grant select, insert, update on public.appointment_reminder_deliveries to service_role;

create index bookings_reminder_time on public.bookings (booking_time)
  where status = 'confirmed' and customer_email is not null;

create view public.due_appointment_reminders with (security_invoker = true) as
select b.id as booking_id, b.booking_time, b.customer_name, b.customer_email,
  b.service_names, b.cancellation_hash, s.name as salon_name, p.address,
  (p.rules->>'cancel')::integer as cancellation_minutes
from public.bookings b
join public.salons s on s.id = b.salon_id
join public.salon_preferences p on p.salon_id = b.salon_id
where b.status = 'confirmed'
  and b.customer_email is not null
  and btrim(b.customer_email) <> ''
  and p.appointment_reminders
  -- Leave time to cancel under the default 24-hour policy. Allow short outages
  -- and avoid sending a reminder immediately after the booking confirmation.
  and b.booking_time between now() + interval '23 hours' and now() + interval '25 hours'
  and b.created_at <= now() - interval '1 hour';

revoke all on public.due_appointment_reminders from public, anon, authenticated, service_role;
grant select on public.due_appointment_reminders to service_role;

create function public.barbr_claim_appointment_reminders()
returns table (booking_id text, booking_time timestamptz, lease_id uuid)
language sql
security invoker
set search_path = ''
as $$
  with due as (
    select b.id, r.booking_time
    from public.due_appointment_reminders r
    join public.bookings b on b.id = r.booking_id
    left join public.appointment_reminder_deliveries d
      on d.booking_id = b.id and d.booking_time = r.booking_time
    where d.sent_at is null and (d.lease_until is null or d.lease_until <= now())
    order by r.booking_time, b.id
    limit 20
    for update of b skip locked
  )
  insert into public.appointment_reminder_deliveries as d (booking_id, booking_time, lease_id, lease_until)
  select id, due.booking_time, gen_random_uuid(), now() + interval '2 minutes' from due
  on conflict on constraint appointment_reminder_deliveries_pkey do update
    set lease_id = excluded.lease_id, lease_until = excluded.lease_until
    where d.sent_at is null and d.lease_until <= now()
  returning d.booking_id::text, d.booking_time, d.lease_id
$$;

revoke all on function public.barbr_claim_appointment_reminders() from public, anon, authenticated, service_role;
grant execute on function public.barbr_claim_appointment_reminders() to service_role;

notify pgrst, 'reload schema';
commit;
