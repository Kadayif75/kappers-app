begin;

create table public.barbr_device_login_policy (
  id boolean primary key default true check (id),
  enforced_at timestamptz
);
insert into public.barbr_device_login_policy default values;

create table public.barbr_login_devices (
  user_id uuid not null references auth.users(id) on delete cascade,
  device_hash text not null,
  expires_at timestamptz not null,
  primary key (user_id, device_hash)
);
create index barbr_login_devices_expiry on public.barbr_login_devices (expires_at);

create table public.barbr_verified_login_sessions (
  session_id uuid primary key references auth.sessions(id) on delete cascade
);

alter table public.barbr_device_login_policy enable row level security;
alter table public.barbr_login_devices enable row level security;
alter table public.barbr_verified_login_sessions enable row level security;
revoke all on public.barbr_device_login_policy, public.barbr_login_devices,
  public.barbr_verified_login_sessions from public, anon, authenticated;
grant select on public.barbr_device_login_policy to service_role;
grant select, insert, update, delete on public.barbr_login_devices to service_role;
grant select, insert on public.barbr_verified_login_sessions to service_role;

-- The helper checks the caller's signed session claims. Existing sessions keep
-- working on first activation while new ones must have passed BARBR's login.
create function barbr_private.current_device_session_allowed() returns boolean
language sql stable security definer set search_path = '' as $$
  select case when policy.enforced_at is null then true else exists (
    select 1 from auth.sessions s
    where s.id = (auth.jwt()->>'session_id')::uuid and s.user_id = auth.uid()
      and (s.created_at < policy.enforced_at or exists (
        select 1 from public.barbr_verified_login_sessions approved where approved.session_id = s.id
      ))
  ) end
  from public.barbr_device_login_policy policy where policy.id;
$$;

revoke all on function barbr_private.current_device_session_allowed() from public, anon;
revoke all on function barbr_private.validate_salon_settings() from public, anon, authenticated;
grant usage on schema barbr_private to authenticated;
grant execute on function barbr_private.current_device_session_allowed() to authenticated;

create function public.barbr_current_login_allowed() returns boolean
language sql stable security invoker set search_path = '' as $$
  select coalesce(barbr_private.current_device_session_allowed(), false);
$$;
revoke all on function public.barbr_current_login_allowed() from public, anon;
grant execute on function public.barbr_current_login_allowed() to authenticated;

-- PostgREST rejects unverified sessions before reading tables or executing RPCs.
create function public.barbr_auth_device_guard() returns void
language plpgsql security invoker set search_path = '' as $$
begin
  if current_user = 'authenticated' then
    if not public.barbr_current_login_allowed() then
      raise sqlstate 'PT401' using message = 'Bevestig je apparaat via BARBR.';
    end if;
  end if;
end;
$$;
revoke all on function public.barbr_auth_device_guard() from public;
grant execute on function public.barbr_auth_device_guard() to anon, authenticated, service_role;

do $$
begin
  if exists (
    select 1 from pg_catalog.pg_db_role_setting s
    cross join lateral unnest(s.setconfig) as config(value)
    where s.setrole = 'authenticator'::regrole and config.value like 'pgrst.db_pre_request=%'
  ) then
    raise exception 'Combine the BARBR login check with the existing PostgREST request hook';
  end if;
end;
$$;
alter role authenticator set pgrst.db_pre_request = 'public.barbr_auth_device_guard';
notify pgrst, 'reload schema';
notify pgrst, 'reload config';

-- Realtime Changes connects directly to Postgres, so it checks approval in RLS.
create policy barbr_verified_device on public.bookings as restrictive for select to authenticated
  using ((select barbr_private.current_device_session_allowed()));
create policy barbr_verified_device on public.employees as restrictive for select to authenticated
  using ((select barbr_private.current_device_session_allowed()));
create policy barbr_verified_device on public.services as restrictive for select to authenticated
  using ((select barbr_private.current_device_session_allowed()));
create policy barbr_verified_device on public.salon_invitations as restrictive for select to authenticated
  using ((select barbr_private.current_device_session_allowed()));

commit;
