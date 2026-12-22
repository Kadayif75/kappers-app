begin;

create table public.barbr_platform_activity (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid,
  target_kind text not null check (target_kind in ('account', 'salon')),
  target_id uuid,
  action text not null check (action in (
    'account_invited', 'account_recovery', 'account_blocked', 'account_unblocked',
    'salon_updated', 'booking_paused', 'booking_resumed',
    'stripe_checkout_created', 'stripe_plan_changed', 'stripe_cancel_scheduled', 'stripe_cancel_removed',
    'stripe_dispute', 'stripe_refund', 'stripe_fraud_warning'
  )),
  outcome text not null check (outcome in ('started', 'succeeded', 'failed', 'unconfirmed')),
  provider_event_id text unique,
  created_at timestamptz not null default now()
);

alter table public.barbr_platform_activity enable row level security;
revoke all on public.barbr_platform_activity from public, anon, authenticated, service_role;
grant select, insert on public.barbr_platform_activity to service_role;
grant update (outcome, target_id) on public.barbr_platform_activity to service_role;
create index barbr_platform_activity_recent on public.barbr_platform_activity (created_at desc, id desc);

create function public.barbr_platform_update_salon(
  p_actor uuid, p_salon uuid, p_name text, p_address text, p_paused boolean
) returns text language plpgsql security invoker set search_path = ''
as $$
declare
  v_slug text;
  v_action text;
begin
  select slug into strict v_slug from public.salons where id = p_salon for update;
  if p_paused is not null then
    if p_name is not null or p_address is not null then
      raise exception 'Invalid salon action';
    end if;
    insert into public.kapper_salon_settings (salon_id, platform_booking_paused)
      values (p_salon, p_paused)
      on conflict (salon_id) do update set platform_booking_paused = excluded.platform_booking_paused;
    v_action := case when p_paused then 'booking_paused' else 'booking_resumed' end;
  else
    if p_name is null or char_length(trim(p_name)) not between 1 and 150
      or p_address is null or char_length(p_address) > 250 then
      raise exception 'Invalid salon details';
    end if;
    update public.salons set name = p_name where id = p_salon;
    insert into public.kapper_salon_settings (salon_id, address)
      values (p_salon, p_address)
      on conflict (salon_id) do update set address = excluded.address;
    v_action := 'salon_updated';
  end if;
  insert into public.barbr_platform_activity (actor_id, target_kind, target_id, action, outcome)
    values (p_actor, 'salon', p_salon, v_action, 'succeeded');
  return v_slug;
end;
$$;

revoke all on function public.barbr_platform_update_salon(uuid, uuid, text, text, boolean) from public, anon, authenticated;
grant execute on function public.barbr_platform_update_salon(uuid, uuid, text, text, boolean) to service_role;

notify pgrst, 'reload schema';
commit;
