begin;

alter table public.kapper_salon_settings
  add column appointment_reminder_minutes_before smallint not null default 1500
    check (appointment_reminder_minutes_before between 30 and 10080 and appointment_reminder_minutes_before % 30 = 0),
  add column appointment_reminder_time time without time zone
    check (appointment_reminder_time < time '24:00' and extract(second from appointment_reminder_time) = 0),
  add column appointment_reminder_days_before smallint not null default 1
    check (appointment_reminder_days_before between 0 and 7);

grant insert (appointment_reminder_minutes_before, appointment_reminder_time, appointment_reminder_days_before),
  update (appointment_reminder_minutes_before, appointment_reminder_time, appointment_reminder_days_before)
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
  coalesce(p.appointment_reminders, true) as appointment_reminders,
  coalesce(p.appointment_reminder_minutes_before, 1500::smallint) as appointment_reminder_minutes_before,
  p.appointment_reminder_time,
  coalesce(p.appointment_reminder_days_before, 1::smallint) as appointment_reminder_days_before
from public.salons s
left join public.kapper_salon_settings p on p.salon_id=s.id
where current_user='service_role' or s.id in (select salon_id from public.salon_managers);

create or replace view public.due_appointment_reminders with (security_invoker = true) as
select b.id as booking_id, b.booking_time, b.customer_name, b.customer_email,
  b.service_names, b.cancellation_hash, s.name as salon_name, p.address,
  (p.rules->>'cancel')::integer as cancellation_minutes
from public.bookings b
join public.salons s on s.id = b.salon_id
join public.salon_preferences p on p.salon_id = b.salon_id
cross join lateral (
  select case when p.appointment_reminder_time is null then
    b.booking_time - make_interval(mins => p.appointment_reminder_minutes_before)
  else
    (((b.booking_time at time zone 'Europe/Amsterdam')::date - p.appointment_reminder_days_before)
      + p.appointment_reminder_time) at time zone 'Europe/Amsterdam'
  end as send_at
) timing
where b.status = 'confirmed'
  and b.customer_email is not null
  and btrim(b.customer_email) <> ''
  and p.appointment_reminders
  -- Bound the indexed scan to eight calendar days, including the fall-back hour.
  and b.booking_time > now()
  and b.booking_time <= now() + interval '193 hours'
  and timing.send_at between now() - interval '2 hours' and now()
  and b.created_at <= timing.send_at
  and b.created_at <= now() - interval '1 hour';

notify pgrst, 'reload schema';
commit;
