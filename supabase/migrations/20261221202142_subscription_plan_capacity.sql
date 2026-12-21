begin;

create table public.barbr_subscription_plans (
  id text primary key,
  name text not null,
  max_barbers integer not null check (max_barbers > 0),
  max_locations integer not null check (max_locations > 0),
  sort_order smallint not null unique
);

alter table public.barbr_subscription_plans enable row level security;
revoke all on public.barbr_subscription_plans from public, anon, authenticated, service_role;
grant select on public.barbr_subscription_plans to authenticated, service_role;
create policy subscription_plan_read on public.barbr_subscription_plans for select to authenticated using (true);

-- Capacity and tier order verified against the BARBR Stripe product catalog.
insert into public.barbr_subscription_plans (id, name, max_barbers, max_locations, sort_order) values
  ('basic', 'Basic', 1, 1, 1),
  ('starter', 'Starter', 3, 1, 2),
  ('professional', 'Professional', 6, 1, 3),
  ('business', 'Business', 20, 3, 4);

create function public.barbr_plan_usage(p_owner uuid)
returns jsonb language sql stable security invoker set search_path = ''
as $$
  with locations as (
    select salon_id from public.salon_managers
    where user_id = p_owner and role = 'owner'
  )
  select jsonb_build_object(
    'locations', (select count(*) from locations),
    'barbers',
      (select count(*) from public.employees e join locations using (salon_id) where e.is_active)
      + (select count(*) from public.salon_invitations i join locations using (salon_id) where i.status = 'pending')
  );
$$;
revoke all on function public.barbr_plan_usage(uuid) from public, anon, authenticated, service_role;
grant execute on function public.barbr_plan_usage(uuid) to service_role;

create function barbr_private.check_team_capacity()
returns trigger language plpgsql security invoker set search_path = ''
as $$
declare
  owner uuid;
  capacity integer;
begin
  if tg_table_name = 'employees' then
    if not new.is_active or
        (tg_op = 'UPDATE' and old.is_active and old.salon_id = new.salon_id) then return new; end if;
  elsif new.status <> 'pending' or
      (tg_op = 'UPDATE' and old.status = 'pending' and old.salon_id = new.salon_id) then
    return new;
  end if;

  if exists (select 1 from public.kapper_salon_settings
    where salon_id = new.salon_id and not requires_subscription) then return new; end if;

  select user_id into owner from public.salon_managers
  where salon_id = new.salon_id and role = 'owner' order by created_at, user_id limit 1;
  perform pg_advisory_xact_lock(hashtextextended('kapper-owner:' || owner::text, 0));
  select p.max_barbers into capacity
  from public.kapper_billing b join public.barbr_subscription_plans p on p.id = lower(b.plan)
  where b.owner_id = owner and b.status in ('active', 'trialing')
  for share of b;

  if capacity is null then
    raise exception 'Je hebt een actief abonnement nodig om je team uit te breiden.' using errcode = 'PZ001';
  end if;
  if (public.barbr_plan_usage(owner)->>'barbers')::integer >= capacity then
    raise exception 'Je hebt de teamlimiet van je abonnement bereikt.' using errcode = 'PZ001';
  end if;
  return new;
end;
$$;
revoke all on function barbr_private.check_team_capacity() from public, anon, authenticated;
grant execute on function barbr_private.check_team_capacity() to service_role;

create trigger barbr_employee_capacity before insert or update of is_active, salon_id on public.employees
for each row execute function barbr_private.check_team_capacity();
create trigger barbr_invitation_capacity before insert or update of status, salon_id on public.salon_invitations
for each row execute function barbr_private.check_team_capacity();

notify pgrst, 'reload schema';
commit;
