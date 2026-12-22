alter table public.kapper_salon_settings
  add column if not exists platform_booking_paused boolean not null default false;

-- This column is excluded from the column-level grants for salon managers.
revoke insert (platform_booking_paused), update (platform_booking_paused)
  on public.kapper_salon_settings from anon, authenticated;

notify pgrst, 'reload schema';
