begin;

alter table public.bookings
  add column customer_locale text not null default 'nl'
  check (customer_locale in ('nl', 'en', 'fr', 'de'));

create or replace view public.due_appointment_reminders with (security_invoker = true) as
select b.id as booking_id, b.booking_time, b.customer_name, b.customer_email,
  b.service_names, b.cancellation_hash, s.name as salon_name, p.address,
  (p.rules->>'cancel')::integer as cancellation_minutes, b.customer_locale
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
