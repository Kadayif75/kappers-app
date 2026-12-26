begin;

alter table public.kapper_billing
  add column extra_barbers integer not null default 0 check (extra_barbers between 0 and 2147483644),
  add column extra_locations integer not null default 0 check (extra_locations between 0 and 2147483645);
grant select (extra_barbers, extra_locations) on public.kapper_billing to authenticated;

create function private.barbr_team_identity(p_user uuid, p_email text, p_row uuid)
returns text language sql stable security definer set search_path = '' as $$
  select coalesce('email:' || nullif(lower(btrim((select email from auth.users where id = p_user))), ''),
    'email:' || nullif(lower(btrim(p_email)), ''), 'user:' || p_user::text, 'record:' || p_row::text);
$$;
revoke all on function private.barbr_team_identity(uuid,text,uuid) from public, anon, authenticated;

create function private.barbr_flex_team(p_owner uuid, p_skip_employee uuid, p_skip_invitation uuid)
returns table (identity text) language sql stable security definer set search_path = '' as $$
  with locations as (
    select salon_id from public.salon_managers where user_id = p_owner and role = 'owner'
  )
  select private.barbr_team_identity(p_owner, null, p_owner)
  union
  select private.barbr_team_identity(e.user_id, e.email, e.id)
    from public.employees e join locations using (salon_id)
    where e.is_active and e.id is distinct from p_skip_employee
  union
  select private.barbr_team_identity(null, i.email, i.id)
    from public.salon_invitations i join locations using (salon_id)
    where i.status = 'pending' and i.id is distinct from p_skip_invitation;
$$;
revoke all on function private.barbr_flex_team(uuid,uuid,uuid) from public, anon, authenticated;
grant execute on function private.barbr_flex_team(uuid,uuid,uuid) to service_role;

create function public.barbr_flex_usage(p_owner uuid)
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'barbers', (select count(*) from private.barbr_flex_team(p_owner, null, null)),
    'locations', (select count(*) from public.salon_managers where user_id = p_owner and role = 'owner')
  );
$$;
revoke all on function public.barbr_flex_usage(uuid) from public, anon, authenticated;
grant execute on function public.barbr_flex_usage(uuid) to service_role;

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

drop trigger barbr_employee_capacity on public.employees;
create trigger barbr_employee_capacity before insert or update of is_active, salon_id, email, user_id on public.employees
for each row execute function barbr_private.check_team_capacity();
drop trigger barbr_invitation_capacity on public.salon_invitations;
create trigger barbr_invitation_capacity before insert or update of status, salon_id, email on public.salon_invitations
for each row execute function barbr_private.check_team_capacity();

alter function public.kapper_add_location(uuid,text,text,text,text,text) rename to barbr_legacy_add_location;
revoke all on function public.barbr_legacy_add_location(uuid,text,text,text,text,text) from public, anon, authenticated;

create function public.kapper_add_location(p_owner uuid,p_name text,p_slug text,p_phone text,p_country text,p_address text)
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
revoke all on function public.kapper_add_location(uuid,text,text,text,text,text) from public, anon, authenticated;
grant execute on function public.kapper_add_location(uuid,text,text,text,text,text) to service_role;

notify pgrst, 'reload schema';
commit;
