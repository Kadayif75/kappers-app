begin;

alter table public.salons add column platform_archived_at timestamptz;

alter table public.barbr_platform_activity
  drop constraint barbr_platform_activity_action_check,
  add constraint barbr_platform_activity_action_check check (action in (
    'account_invited', 'account_recovery', 'account_blocked', 'account_unblocked', 'account_sessions_revoked',
    'salon_updated', 'booking_paused', 'booking_resumed', 'salon_deleted', 'salon_archived', 'salon_restored',
    'salon_booking_setting', 'salon_opening_hours', 'salon_owner_transferred',
    'salon_employee_saved', 'salon_service_saved',
    'salon_widget_origins', 'support_note_added', 'support_booking_canceled', 'support_booking_moved',
    'stripe_checkout_created', 'stripe_plan_changed', 'stripe_cancel_scheduled', 'stripe_cancel_removed',
    'stripe_canceled_now', 'stripe_subscription_linked', 'stripe_subscription_unlinked', 'stripe_subscription_resynced',
    'stripe_dispute', 'stripe_refund', 'stripe_credit_refund', 'stripe_fraud_warning', 'free_access_set', 'free_access_removed',
    'salon_exported', 'salon_created', 'reminders_run'
  ));

create table public.barbr_platform_support_notes (
  id uuid primary key default gen_random_uuid(),
  salon_id uuid references public.salons on delete cascade,
  account_id uuid references auth.users on delete cascade,
  actor_id uuid references auth.users on delete set null,
  body text not null check (char_length(btrim(body)) between 1 and 2000),
  created_at timestamptz not null default now(),
  check (num_nonnulls(salon_id, account_id) = 1)
);
create index barbr_support_notes_salon on public.barbr_platform_support_notes(salon_id, created_at desc) where salon_id is not null;
create index barbr_support_notes_account on public.barbr_platform_support_notes(account_id, created_at desc) where account_id is not null;

create table public.barbr_platform_health (
  operation text primary key check (operation in ('mail', 'stripe', 'reminders')),
  last_run_at timestamptz not null default now(),
  last_success_at timestamptz,
  last_error_at timestamptz,
  success_count bigint not null default 0,
  failure_count bigint not null default 0
);
alter table public.barbr_platform_support_notes enable row level security;
alter table public.barbr_platform_health enable row level security;
revoke all on public.barbr_platform_support_notes, public.barbr_platform_health from public, anon, authenticated, service_role;
grant select, insert on public.barbr_platform_support_notes to service_role;
grant select, insert, update on public.barbr_platform_health to service_role;
grant insert, update on public.salon_embed_policies to service_role;

create or replace function public.kapper_booking_allowed(p_salon uuid) returns boolean
language sql stable security invoker set search_path = '' as $$
  select exists(select 1 from public.salons where id = p_salon and platform_archived_at is null)
    and (coalesce(public.barbr_paid_booking_allowed(p_salon), false) or exists (
      select 1 from public.kapper_salon_settings s
      join public.salon_managers m on m.salon_id = s.salon_id and m.role = 'owner'
      join public.barbr_account_access_grants g on g.owner_id = m.user_id
      where s.salon_id = p_salon and s.booking_enabled and not s.platform_booking_paused and g.expires_at > now()
    ));
$$;

create function public.barbr_platform_health_record(p_operation text, p_ok boolean) returns void
language sql security invoker set search_path = '' as $$
  insert into public.barbr_platform_health(operation, last_success_at, last_error_at, success_count, failure_count)
  values (p_operation, case when p_ok then now() end, case when not p_ok then now() end, p_ok::integer, (not p_ok)::integer)
  on conflict (operation) do update set
    last_run_at = now(),
    last_success_at = coalesce(excluded.last_success_at, barbr_platform_health.last_success_at),
    last_error_at = coalesce(excluded.last_error_at, barbr_platform_health.last_error_at),
    success_count = barbr_platform_health.success_count + excluded.success_count,
    failure_count = barbr_platform_health.failure_count + excluded.failure_count;
$$;

create function public.barbr_platform_add_note(p_actor uuid, p_kind text, p_target uuid, p_body text) returns void
language plpgsql security invoker set search_path = '' as $$
begin
  insert into public.barbr_platform_support_notes(salon_id, account_id, actor_id, body)
  values (case when p_kind = 'salon' then p_target end, case when p_kind = 'account' then p_target end, p_actor, btrim(p_body));
  insert into public.barbr_platform_activity(actor_id, target_kind, target_id, action, outcome)
  values (p_actor, p_kind, p_target, 'support_note_added', 'succeeded');
end;
$$;

create function public.barbr_platform_salon_setting(p_actor uuid, p_salon uuid, p_action text, p_item uuid, p_value jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare action_label text; changes integer; websites text[]; team uuid[]; work_days integer[]; affected_id uuid := p_item;
begin
  case p_action
    when 'archive', 'restore' then
      update public.salons set platform_archived_at = case when p_action = 'archive' then now() end
      where id = p_salon and (platform_archived_at is null) = (p_action = 'archive');
      action_label := case when p_action = 'archive' then 'salon_archived' else 'salon_restored' end;
    when 'booking' then
      update public.kapper_salon_settings set booking_enabled = p_value::boolean where salon_id = p_salon;
      action_label := 'salon_booking_setting';
    when 'opening' then
      update public.kapper_salon_settings set
        opening_hours = jsonb_set(coalesce(opening_hours, (
          select p.opening_hours from public.salon_preferences p where p.salon_id = p_salon
        )), array[p_value->>'day'], p_value->'hours')
      where salon_id = p_salon and p_value->>'day' in ('0','1','2','3','4','5','6');
      action_label := 'salon_opening_hours';
    when 'employee_edit' then
      select coalesce(array_agg(value::integer), array[]::integer[]) into work_days from jsonb_array_elements_text(p_value->'days');
      if p_item is null then
        insert into public.employees(salon_id,name,start_time,end_time,working_days,shown_on_page)
        values (p_salon,p_value->>'name',(p_value->>'start')::time,(p_value->>'end')::time,work_days,(p_value->>'shown')::boolean)
        returning id into affected_id;
      else
        update public.employees set name = p_value->>'name', start_time = (p_value->>'start')::time,
          end_time = (p_value->>'end')::time, working_days = work_days, shown_on_page = (p_value->>'shown')::boolean
        where id = p_item and salon_id = p_salon;
      end if;
      action_label := 'salon_employee_saved';
    when 'service_edit' then
      select coalesce(array_agg(value::uuid), array[]::uuid[]) into team from jsonb_array_elements_text(p_value->'employees');
      if exists (select 1 from unnest(team) team_member where not exists (
        select 1 from public.employees e where e.id = team_member and e.salon_id = p_salon
      )) then return false; end if;
      if p_item is null then
        insert into public.services(salon_id,name,price,duration,active,employee_ids)
        values (p_salon,p_value->>'name',(p_value->>'price')::numeric,(p_value->>'duration')::integer,(p_value->>'active')::boolean,team)
        returning id into affected_id;
      else
        update public.services set name = p_value->>'name', price = (p_value->>'price')::numeric,
          duration = (p_value->>'duration')::integer, active = (p_value->>'active')::boolean, employee_ids = team
        where id = p_item and salon_id = p_salon;
      end if;
      action_label := 'salon_service_saved';
    when 'widget' then
      if jsonb_typeof(p_value) = 'array' then
        select coalesce(array_agg(value), array[]::text[]) into websites from jsonb_array_elements_text(p_value);
      end if;
      insert into public.salon_embed_policies(salon_id, origins) values (p_salon, websites)
      on conflict (salon_id) do update set origins = excluded.origins;
      action_label := 'salon_widget_origins';
    else return false;
  end case;
  get diagnostics changes = row_count;
  if changes = 0 then return false; end if;
  insert into public.barbr_platform_activity(actor_id, target_kind, target_id, action, outcome, details)
  values (p_actor, 'salon', p_salon, action_label, 'succeeded',
    jsonb_strip_nulls(jsonb_build_object('item_id', affected_id,
      'value', case when p_action in ('booking','opening') then p_value end)));
  return true;
end;
$$;

create function public.barbr_platform_change_booking(
  p_actor uuid, p_salon uuid, p_booking bigint, p_expected timestamptz, p_new_time timestamptz, p_reason text
) returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  if char_length(btrim(coalesce(p_reason, ''))) not between 1 and 200 then return false; end if;
  update public.bookings set
    booking_time = coalesce(p_new_time, booking_time),
    status = case when p_new_time is null then 'cancelled' else status end,
    cancellation_hash = case when p_new_time is not null then cancellation_hash end
  where id = p_booking and salon_id = p_salon and status = 'confirmed'
    and booking_time = p_expected and booking_time > now()
    and (p_new_time is null or (p_new_time > now() and p_new_time <> p_expected));
  if not found then return false; end if;
  insert into public.barbr_platform_activity(actor_id, target_kind, target_id, action, outcome, details)
  values (p_actor, 'salon', p_salon, case when p_new_time is null then 'support_booking_canceled' else 'support_booking_moved' end,
    'succeeded', jsonb_build_object('booking_id', p_booking, 'previous', p_expected, 'new_time', p_new_time, 'reason', btrim(p_reason)));
  return true;
end;
$$;

create function barbr_private.revoke_platform_account_sessions(p_actor uuid, p_account uuid)
returns integer language plpgsql security definer set search_path = '' as $$
declare changes integer;
begin
  if p_actor = p_account or not exists (
    select 1 from auth.users where id = p_account and raw_app_meta_data->'barbr_platform_admin' is distinct from 'true'::jsonb
  ) then return null; end if;
  delete from auth.sessions where user_id = p_account;
  get diagnostics changes = row_count;
  delete from public.barbr_login_devices where user_id = p_account;
  return changes;
end;
$$;
grant usage on schema barbr_private to service_role;
revoke all on function barbr_private.revoke_platform_account_sessions(uuid,uuid) from public, anon, authenticated;
grant execute on function barbr_private.revoke_platform_account_sessions(uuid,uuid) to service_role;

create function public.barbr_platform_revoke_sessions(p_actor uuid, p_account uuid)
returns integer language plpgsql security invoker set search_path = '' as $$
declare changes integer;
begin
  changes := barbr_private.revoke_platform_account_sessions(p_actor, p_account);
  if changes is null then return null; end if;
  insert into public.barbr_platform_activity(actor_id, target_kind, target_id, action, outcome, details)
  values (p_actor, 'account', p_account, 'account_sessions_revoked', 'succeeded', jsonb_build_object('sessions', changes));
  return changes;
end;
$$;

create function public.barbr_platform_transfer_salon(p_actor uuid, p_salon uuid, p_previous uuid, p_owner uuid)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare
  plan_key text; paid_barbers integer; paid_locations integer; max_team integer; max_shops integer;
  current_usage jsonb; required boolean;
begin
  if p_previous = p_owner then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('kapper-owner:' || least(p_previous,p_owner)::text, 0));
  perform pg_advisory_xact_lock(hashtextextended('kapper-owner:' || greatest(p_previous,p_owner)::text, 0));
  perform 1 from public.salons where id = p_salon for update;
  if not found then return false; end if;
  if (p_previous is not null and not exists (
    select 1 from public.salon_managers where salon_id = p_salon and role = 'owner' and user_id = p_previous
  )) or exists (
    select 1 from public.salon_managers where salon_id = p_salon and role = 'owner' and user_id is distinct from p_previous
  )
  then return false; end if;

  insert into public.salon_managers(salon_id, user_id, role) values (p_salon, p_owner, 'owner')
    on conflict (user_id,salon_id) do update set role = excluded.role;
  delete from public.salon_managers where salon_id = p_salon and user_id = p_previous and role = 'owner';
  update public.salons set owner_id = p_owner where id = p_salon;

  select requires_subscription into required from public.kapper_salon_settings where salon_id = p_salon;
  select plan, extra_barbers, extra_locations into plan_key, paid_barbers, paid_locations
    from public.kapper_billing where owner_id = p_owner and status in ('active','trialing') for share;
  if plan_key = 'flex' then
    max_team := 3 + paid_barbers;
    max_shops := 2 + paid_locations;
  elsif plan_key is null then
    select barbers, locations into max_team, max_shops from public.barbr_account_access_grants
      where owner_id = p_owner and expires_at > now();
    if found then plan_key := 'flex'; end if;
  else
    select max_barbers, max_locations into max_team, max_shops from public.barbr_subscription_plans where id = plan_key;
  end if;
  if required and max_shops is null then
    raise exception 'De nieuwe eigenaar heeft actieve toegang nodig.' using errcode = 'PZ001';
  end if;
  if max_shops is not null then
    current_usage := case when plan_key = 'flex' then public.barbr_flex_usage(p_owner) else public.barbr_plan_usage(p_owner) end;
    if (current_usage->>'locations')::integer > max_shops or (current_usage->>'barbers')::integer > max_team then
      raise exception 'Het pakket van de nieuwe eigenaar heeft onvoldoende capaciteit.' using errcode = 'PZ001';
    end if;
  end if;
  insert into public.barbr_platform_activity(actor_id, target_kind, target_id, action, outcome, details)
  values (p_actor, 'salon', p_salon, 'salon_owner_transferred', 'succeeded', jsonb_build_object('previous_owner',p_previous,'owner',p_owner));
  return true;
end;
$$;

create function public.barbr_platform_create_salon(
  p_actor uuid, p_owner uuid, p_name text, p_slug text, p_phone text, p_country text, p_address text
) returns uuid language plpgsql security invoker set search_path = '' as $$
declare location_id uuid;
begin
  perform pg_advisory_xact_lock(hashtextextended('kapper-owner:' || p_owner::text, 0));
  if exists (select 1 from public.salon_managers m where m.user_id = p_owner and m.role = 'owner') then
    location_id := public.kapper_add_location(p_owner, p_name, p_slug, p_phone, p_country, p_address);
  else
    location_id := public.register_salon(p_owner, p_name, p_slug, p_phone, p_country, null, p_address, '[]'::jsonb);
  end if;
  insert into public.barbr_platform_activity(actor_id, target_kind, target_id, action, outcome)
  values (p_actor, 'salon', location_id, 'salon_created', 'succeeded');
  return location_id;
end;
$$;

revoke all on function public.barbr_platform_health_record(text,boolean),
  public.barbr_platform_add_note(uuid,text,uuid,text),
  public.barbr_platform_salon_setting(uuid,uuid,text,uuid,jsonb),
  public.barbr_platform_change_booking(uuid,uuid,bigint,timestamptz,timestamptz,text),
  public.barbr_platform_revoke_sessions(uuid,uuid), public.barbr_platform_transfer_salon(uuid,uuid,uuid,uuid),
  public.barbr_platform_create_salon(uuid,uuid,text,text,text,text,text)
from public, anon, authenticated;
grant execute on function public.barbr_platform_health_record(text,boolean),
  public.barbr_platform_add_note(uuid,text,uuid,text),
  public.barbr_platform_salon_setting(uuid,uuid,text,uuid,jsonb),
  public.barbr_platform_change_booking(uuid,uuid,bigint,timestamptz,timestamptz,text),
  public.barbr_platform_revoke_sessions(uuid,uuid), public.barbr_platform_transfer_salon(uuid,uuid,uuid,uuid),
  public.barbr_platform_create_salon(uuid,uuid,text,text,text,text,text)
to service_role;

notify pgrst, 'reload schema';
commit;
