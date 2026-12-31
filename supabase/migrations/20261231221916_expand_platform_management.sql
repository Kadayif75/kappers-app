begin;

create table public.barbr_account_access_grants (
  owner_id uuid primary key references auth.users(id) on delete cascade,
  expires_at timestamptz not null,
  barbers integer not null check (barbers >= 3),
  locations integer not null check (locations >= 2),
  reason text not null check (char_length(btrim(reason)) between 1 and 200)
);
alter table public.barbr_account_access_grants enable row level security;
revoke all on public.barbr_account_access_grants from public, anon, authenticated, service_role;
grant select (owner_id, expires_at, barbers, locations) on public.barbr_account_access_grants to authenticated;
grant select, insert, update, delete on public.barbr_account_access_grants to service_role;
create policy barbr_account_access_grant_own on public.barbr_account_access_grants
  for select to authenticated using (owner_id = (select auth.uid()));

alter table public.barbr_platform_activity
  add column details jsonb,
  drop constraint barbr_platform_activity_action_check,
  add constraint barbr_platform_activity_action_check check (action in (
    'account_invited', 'account_recovery', 'account_blocked', 'account_unblocked',
    'salon_updated', 'booking_paused', 'booking_resumed', 'salon_deleted',
    'stripe_checkout_created', 'stripe_plan_changed', 'stripe_cancel_scheduled', 'stripe_cancel_removed',
    'stripe_canceled_now', 'stripe_subscription_linked', 'stripe_subscription_unlinked',
    'free_access_set', 'free_access_removed',
    'stripe_dispute', 'stripe_refund', 'stripe_fraud_warning'
  ));

create function public.barbr_platform_set_access_grant(
  p_actor uuid, p_owner uuid, p_days integer, p_barbers integer, p_locations integer, p_reason text
) returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  expiry timestamptz;
  usage jsonb;
begin
  perform pg_advisory_xact_lock(hashtextextended('kapper-owner:' || p_owner::text, 0));
  if p_days is null then
    delete from public.barbr_account_access_grants where owner_id = p_owner;
    if not found then return false; end if;
    insert into public.barbr_platform_activity (actor_id, target_kind, target_id, action, outcome)
      values (p_actor, 'account', p_owner, 'free_access_removed', 'succeeded');
    return true;
  end if;
  if p_days not between 1 and 730 or p_barbers is null or p_barbers < 3 or p_locations is null or p_locations < 2
    or p_reason is null or char_length(btrim(p_reason)) not between 1 and 200 then
    raise exception 'Ongeldige instellingen voor tijdelijke toegang.' using errcode = '22023';
  end if;
  if exists (select 1 from public.kapper_billing where owner_id = p_owner
    and (status in ('active', 'trialing') or
      (stripe_subscription is not null and coalesce(status, '') not in ('canceled', 'incomplete_expired')))) then
    raise exception 'Dit account heeft een lopend abonnement. Rond dat eerst af in Stripe.' using errcode = 'PZ001';
  end if;
  usage := public.barbr_flex_usage(p_owner);
  if p_barbers < (usage->>'barbers')::integer or p_locations < (usage->>'locations')::integer then
    raise exception 'De gekozen limieten zijn lager dan het huidige gebruik.' using errcode = 'PZ001';
  end if;
  expiry := now() + make_interval(days => p_days);
  insert into public.barbr_account_access_grants (owner_id, expires_at, barbers, locations, reason)
    values (p_owner, expiry, p_barbers, p_locations, btrim(p_reason))
    on conflict (owner_id) do update set expires_at = excluded.expires_at, barbers = excluded.barbers,
      locations = excluded.locations, reason = excluded.reason;
  insert into public.barbr_platform_activity (actor_id, target_kind, target_id, action, outcome, details)
    values (p_actor, 'account', p_owner, 'free_access_set', 'succeeded',
      jsonb_build_object('expires_at', expiry, 'barbers', p_barbers, 'locations', p_locations, 'reason', btrim(p_reason)));
  return true;
end;
$$;
revoke all on function public.barbr_platform_set_access_grant(uuid,uuid,integer,integer,integer,text)
  from public, anon, authenticated;
grant execute on function public.barbr_platform_set_access_grant(uuid,uuid,integer,integer,integer,text) to service_role;

-- Keep previously issued slugs reserved when a salon is removed.
alter table public.salon_urls
  drop constraint salon_urls_salon_id_fkey,
  alter column salon_id drop not null,
  add constraint salon_urls_salon_id_fkey foreign key (salon_id) references public.salons(id)
    on delete set null deferrable initially deferred;

create function public.barbr_platform_delete_salon(p_actor uuid, p_salon uuid, p_name text)
returns text language plpgsql security invoker set search_path = '' as $$
declare
  v_slug text;
begin
  select slug into v_slug from public.salons where id = p_salon and name = p_name for update;
  if not found then return null; end if;
  delete from public.bookings where salon_id = p_salon;
  delete from public.services where salon_id = p_salon;
  delete from public.employees where salon_id = p_salon;
  delete from public.salons where id = p_salon;
  insert into public.barbr_platform_activity (actor_id, target_kind, target_id, action, outcome)
    values (p_actor, 'salon', p_salon, 'salon_deleted', 'succeeded');
  return v_slug;
end;
$$;
revoke all on function public.barbr_platform_delete_salon(uuid,uuid,text) from public, anon, authenticated;
grant execute on function public.barbr_platform_delete_salon(uuid,uuid,text) to service_role;

create function public.barbr_platform_update_salon_details(
  p_actor uuid, p_salon uuid, p_name text, p_address text, p_phone text, p_country text, p_kvk text
) returns text language plpgsql security invoker set search_path = '' as $$
declare
  v_slug text;
begin
  v_slug := public.barbr_platform_update_salon(p_actor, p_salon, p_name, p_address, null);
  update public.salons set phone_number = p_phone, country = p_country, kvk_number = p_kvk where id = p_salon;
  return v_slug;
end;
$$;
revoke all on function public.barbr_platform_update_salon_details(uuid,uuid,text,text,text,text,text)
  from public, anon, authenticated;
grant execute on function public.barbr_platform_update_salon_details(uuid,uuid,text,text,text,text,text) to service_role;

alter function public.kapper_booking_allowed(uuid) rename to barbr_paid_booking_allowed;
create function public.kapper_booking_allowed(p_salon uuid) returns boolean
  language sql stable security invoker set search_path = '' as $$
  select coalesce(public.barbr_paid_booking_allowed(p_salon), false) or exists (
    select 1 from public.kapper_salon_settings s
    join public.salon_managers m on m.salon_id = s.salon_id and m.role = 'owner'
    join public.barbr_account_access_grants g on g.owner_id = m.user_id
    where s.salon_id = p_salon and s.booking_enabled and not s.platform_booking_paused and g.expires_at > now()
  );
$$;
revoke all on function public.kapper_booking_allowed(uuid) from public, anon, authenticated;
grant execute on function public.kapper_booking_allowed(uuid) to service_role;

create or replace function barbr_private.check_team_capacity()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  owner uuid;
  current_plan text;
  purchased integer;
  capacity integer;
  assigned text;
  occupied integer;
begin
  if tg_table_name = 'employees' then
    if not new.is_active then return new; end if;
  elsif new.status <> 'pending' then return new;
  end if;

  if exists (select 1 from public.kapper_salon_settings where salon_id = new.salon_id and not requires_subscription) then
    return new;
  end if;
  select user_id into owner from public.salon_managers where salon_id = new.salon_id and role = 'owner' order by created_at, user_id limit 1;
  perform pg_advisory_xact_lock(hashtextextended('kapper-owner:' || owner::text, 0));
  select lower(plan), extra_barbers into current_plan, purchased
  from public.kapper_billing where owner_id = owner and status in ('active','trialing') for share;

  if current_plan is null then
    select barbers - 3 into purchased from public.barbr_account_access_grants
      where owner_id = owner and expires_at > now();
    if found then current_plan := 'flex'; end if;
  end if;

  if current_plan = 'flex' then
    if tg_table_name = 'employees' then
      assigned := private.barbr_team_identity(new.user_id, new.email, new.id);
      select count(*) into occupied from private.barbr_flex_team(owner, new.id, null) where identity <> assigned;
    else
      assigned := private.barbr_team_identity(null, new.email, new.id);
      select count(*) into occupied from private.barbr_flex_team(owner, null, new.id) where identity <> assigned;
    end if;
    capacity := 3 + purchased;
  else
    if tg_op = 'UPDATE' and old.salon_id = new.salon_id then
      if tg_table_name = 'employees' then
        if old.is_active then return new; end if;
      elsif old.status = 'pending' then return new;
      end if;
    end if;
    select max_barbers into capacity from public.barbr_subscription_plans where id = current_plan;
    occupied := (public.barbr_plan_usage(owner)->>'barbers')::integer;
  end if;

  if capacity is null then
    raise exception 'Je hebt een actief abonnement nodig om je team uit te breiden.' using errcode = 'PZ001';
  end if;
  if occupied >= capacity then
    if current_plan = 'flex' then
      raise exception 'Voeg eerst een extra medewerker toe bij je abonnement.' using errcode = 'PZ001';
    end if;
    raise exception 'Je hebt de teamlimiet van je abonnement bereikt.' using errcode = 'PZ001';
  end if;
  return new;
end;
$$;

create or replace function public.kapper_add_location(p_owner uuid,p_name text,p_slug text,p_phone text,p_country text,p_address text)
returns uuid language plpgsql security invoker set search_path = '' as $$
declare
  current_plan text;
  current_status text;
  purchased integer;
  location_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('kapper-owner:' || p_owner::text, 0));
  select lower(plan), status, extra_locations into current_plan, current_status, purchased
    from public.kapper_billing where owner_id = p_owner for share;
  if current_status is null or current_status not in ('active','trialing') then
    select locations - 2 into purchased from public.barbr_account_access_grants
      where owner_id = p_owner and expires_at > now();
    if found then
      current_plan := 'flex';
      current_status := 'active';
    end if;
  end if;
  if current_plan is distinct from 'flex' then
    return public.barbr_legacy_add_location(p_owner,p_name,p_slug,p_phone,p_country,p_address);
  end if;
  if current_status is null or current_status not in ('active','trialing') then
    raise exception 'Je hebt een actief abonnement nodig om een vestiging toe te voegen.';
  end if;
  if (select count(*) from public.salon_managers where user_id=p_owner and role='owner') >= 2 + purchased then
    raise exception 'Voeg eerst een extra vestiging toe bij je abonnement.';
  end if;
  insert into public.salons(name,slug,owner_id,phone_number,country)
    values(p_name,p_slug,p_owner,p_phone,p_country) returning id into location_id;
  insert into public.salon_managers(user_id,salon_id,role) values(p_owner,location_id,'owner');
  insert into public.kapper_salon_settings(salon_id,address,requires_subscription) values(location_id,p_address,true);
  return location_id;
end;
$$;
notify pgrst, 'reload schema';
commit;
