-- Resolve the same defaults in the booking flow and in management, even for
-- a legacy salon with no settings row. Saved preferences always take priority.
create view public.salon_preferences with (security_invoker = true) as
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
  p.updated_at
from public.salons s
left join public.kapper_salon_settings p on p.salon_id=s.id
where current_user='service_role' or s.id in (select salon_id from public.salon_managers);

revoke all on public.salon_preferences from public, anon, authenticated;
grant select on public.salon_preferences to authenticated, service_role;
notify pgrst,'reload schema';
