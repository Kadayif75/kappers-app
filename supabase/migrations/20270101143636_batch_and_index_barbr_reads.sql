begin;

create index bookings_created_at_idx on public.bookings (created_at);
create index barbr_activity_action_recent_idx on public.barbr_platform_activity (action, created_at desc, id desc);
create index barbr_activity_outcome_recent_idx on public.barbr_platform_activity (outcome, created_at desc, id desc);

-- A small marker lets lists describe a portrait without reading its contents.
alter table public.employees add column photo_version text
  generated always as (md5(nullif(photo, ''))) stored;

create function barbr_private.platform_actor_emails(p_ids uuid[])
returns table (id uuid, email text)
language sql stable security definer set search_path = ''
as $$
  select u.id, u.email::text from auth.users u
  where cardinality(p_ids) <= 50 and u.id = any(p_ids);
$$;

create function public.barbr_platform_actor_emails(p_ids uuid[])
returns table (id uuid, email text)
language sql stable security invoker set search_path = ''
as $$ select * from barbr_private.platform_actor_emails(p_ids); $$;

create function barbr_private.salon_manager_emails(p_salon uuid)
returns table (email text)
language sql stable security definer set search_path = ''
as $$
  select distinct u.email::text
  from public.salon_managers m join auth.users u on u.id = m.user_id
  where m.salon_id = p_salon and u.email_confirmed_at is not null and u.email is not null;
$$;

create function public.barbr_salon_manager_emails(p_salon uuid)
returns table (email text)
language sql stable security invoker set search_path = ''
as $$ select * from barbr_private.salon_manager_emails(p_salon); $$;

revoke all on function barbr_private.platform_actor_emails(uuid[]), public.barbr_platform_actor_emails(uuid[]),
  barbr_private.salon_manager_emails(uuid), public.barbr_salon_manager_emails(uuid) from public, anon, authenticated;
grant execute on function barbr_private.platform_actor_emails(uuid[]), public.barbr_platform_actor_emails(uuid[]),
  barbr_private.salon_manager_emails(uuid), public.barbr_salon_manager_emails(uuid) to service_role;

notify pgrst, 'reload schema';
commit;
