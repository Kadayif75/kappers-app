begin;

create table barbr_private.external_calendar_cron (
  singleton boolean primary key default true check (singleton),
  secret text not null default encode(extensions.gen_random_bytes(32), 'hex')
);
revoke all on barbr_private.external_calendar_cron from public, anon, authenticated, service_role;
insert into barbr_private.external_calendar_cron default values;

create function barbr_private.external_calendar_cron_allowed(p_digest text)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from barbr_private.external_calendar_cron c
    where encode(extensions.digest(c.secret, 'sha256'), 'hex') = p_digest);
$$;
create function public.barbr_external_calendar_cron_allowed(p_digest text)
returns boolean language sql stable security invoker set search_path = '' as $$
  select barbr_private.external_calendar_cron_allowed(p_digest);
$$;
revoke all on function barbr_private.external_calendar_cron_allowed(text), public.barbr_external_calendar_cron_allowed(text)
  from public, anon, authenticated;
grant execute on function barbr_private.external_calendar_cron_allowed(text), public.barbr_external_calendar_cron_allowed(text) to service_role;

alter table public.bookings add column calendar_import_key text, add column reminders_enabled boolean not null default true;
create unique index barbr_booking_import_identity on public.bookings (salon_id, calendar_import_key)
  where calendar_import_key is not null;

create table public.barbr_staff_calendar_links (
  employee_id uuid primary key references public.employees on delete cascade,
  token_hash text not null unique check (length(token_hash) = 64),
  created_at timestamptz not null default now()
);

create table public.barbr_external_calendars (
  employee_id uuid primary key references public.employees on delete cascade,
  feed_url text not null check (length(feed_url) between 10 and 2048),
  revision uuid not null default gen_random_uuid(),
  next_sync_at timestamptz not null default now(),
  synced_at timestamptz,
  failed_at timestamptz
);
create index barbr_external_calendar_due on public.barbr_external_calendars(next_sync_at);

create table public.barbr_external_busy (
  employee_id uuid not null references public.barbr_external_calendars on delete cascade,
  starts_at timestamptz not null,
  ends_at timestamptz not null check (ends_at > starts_at),
  primary key (employee_id, starts_at, ends_at)
);

alter table public.barbr_staff_calendar_links enable row level security;
alter table public.barbr_external_calendars enable row level security;
alter table public.barbr_external_busy enable row level security;
revoke all on public.barbr_staff_calendar_links, public.barbr_external_calendars, public.barbr_external_busy from public, anon, authenticated;
grant select, insert, update, delete on public.barbr_staff_calendar_links, public.barbr_external_calendars to service_role;
grant select, insert, delete on public.barbr_external_busy to service_role;

-- Bookings and feed updates take the same employee lock before changing availability.
create function barbr_private.guard_external_busy() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.employee_id is null or new.status is null or new.status not in ('confirmed', 'completed') then return new; end if;
  if tg_op = 'UPDATE' then
    if old.status in ('confirmed', 'completed') and new.employee_id is not distinct from old.employee_id
      and new.booking_time = old.booking_time and new.total_duration is not distinct from old.total_duration then return new; end if;
  end if;
  perform pg_advisory_xact_lock(hashtextextended('barbr-calendar:' || new.employee_id::text, 0));
  if exists (select 1 from public.barbr_external_busy b where b.employee_id = new.employee_id
    and b.starts_at < new.booking_time + make_interval(mins => coalesce(nullif(new.total_duration, 0), 30))
    and b.ends_at > new.booking_time) then
    raise exception 'External calendar time conflict' using errcode = '23P01';
  end if;
  return new;
end;
$$;
revoke all on function barbr_private.guard_external_busy() from public, anon, authenticated;

create trigger barbr_bookings_external_busy before insert or update of employee_id, booking_time, total_duration, status on public.bookings
for each row execute function barbr_private.guard_external_busy();

create function public.barbr_calendar_busy(p_salon uuid, p_employee uuid, p_from timestamptz, p_until timestamptz)
returns table (employee_id uuid, starts_at timestamptz, ends_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select b.employee_id, b.starts_at, b.ends_at from public.barbr_external_busy b
  join public.employees e on e.id = b.employee_id
  where e.salon_id = p_salon and (p_employee is null or e.id = p_employee)
    and b.starts_at < p_until and b.ends_at > p_from
  order by b.starts_at, b.employee_id, b.ends_at;
$$;

create function public.barbr_claim_external_calendars(p_employee uuid default null)
returns table (employee_id uuid, revision uuid, feed_url text)
language sql volatile security invoker set search_path = '' as $$
  with due as (
    select c.employee_id from public.barbr_external_calendars c
    join public.employees e on e.id = c.employee_id join public.salons s on s.id = e.salon_id
    where c.next_sync_at <= now() and (p_employee is null or c.employee_id = p_employee)
      and e.is_active and s.platform_archived_at is null
    order by c.next_sync_at, c.employee_id limit 16 for update of c skip locked
  )
  update public.barbr_external_calendars c set next_sync_at = now() + interval '5 minutes', revision = gen_random_uuid()
  from due where c.employee_id = due.employee_id
  returning c.employee_id, c.revision, c.feed_url;
$$;

create function public.barbr_save_external_blocks(p_employee uuid, p_revision uuid, p_blocks jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(hashtextextended('barbr-calendar:' || p_employee::text, 0));
  perform 1 from public.barbr_external_calendars c where c.employee_id = p_employee and c.revision = p_revision for update;
  if not found then return false; end if;
  if p_blocks is null then
    update public.barbr_external_calendars set failed_at = now(), next_sync_at = now() + interval '10 minutes' where employee_id = p_employee;
    return false;
  end if;
  if jsonb_typeof(p_blocks) <> 'array' or jsonb_array_length(p_blocks) > 4000 then
    raise exception 'Invalid external calendar blocks' using errcode = '22023';
  end if;
  delete from public.barbr_external_busy where employee_id = p_employee;
  insert into public.barbr_external_busy(employee_id, starts_at, ends_at)
  select distinct p_employee, x.starts_at, x.ends_at
  from jsonb_to_recordset(p_blocks) as x(starts_at timestamptz, ends_at timestamptz);
  update public.barbr_external_calendars set synced_at = now(), failed_at = null, next_sync_at = now() + interval '4 minutes 30 seconds' where employee_id = p_employee;
  return true;
end;
$$;

-- An unsuccessful initial fetch or an outdated concurrent refresh never clears existing blocks.
create function public.barbr_connect_external_calendar(p_employee uuid, p_salon uuid, p_owner uuid, p_url text, p_blocks jsonb)
returns boolean language plpgsql security invoker set search_path = '' as $$
declare current_revision uuid;
begin
  perform 1 from public.employees e join public.salon_managers m on m.salon_id = e.salon_id
    where e.id = p_employee and e.salon_id = p_salon and m.user_id = p_owner and m.role = 'owner' for key share of e, m;
  if not found then return false; end if;
  perform pg_advisory_xact_lock(hashtextextended('barbr-calendar:' || p_employee::text, 0));
  if p_url is null then
    delete from public.barbr_external_calendars where employee_id = p_employee;
    return true;
  end if;
  insert into public.barbr_external_calendars(employee_id, feed_url)
  values (p_employee, p_url)
  on conflict (employee_id) do update set feed_url = excluded.feed_url, revision = gen_random_uuid()
  returning revision into current_revision;
  return public.barbr_save_external_blocks(p_employee, current_revision, p_blocks);
end;
$$;

create function public.barbr_calendar_import(p_salon uuid, p_owner uuid, p_rows jsonb, p_commit boolean, p_reminders boolean)
returns table (row_no integer, result text)
language plpgsql security invoker set search_path = '' as $$
declare row_item record;
declare employee_key uuid;
declare slot_end timestamptz;
begin
  perform 1 from public.salon_managers m join public.salons s on s.id = m.salon_id
    where m.salon_id = p_salon and m.user_id = p_owner and m.role = 'owner' and s.platform_archived_at is null for key share of m, s;
  if not found then raise exception 'Salon access required' using errcode = '42501'; end if;
  if coalesce(jsonb_typeof(p_rows), '') <> 'array' or jsonb_array_length(p_rows) > 1000 then
    raise exception 'Invalid calendar import' using errcode = '22023';
  end if;
  if p_commit then
    for employee_key in select distinct x.employee_id from jsonb_to_recordset(p_rows) as x(employee_id uuid) order by x.employee_id loop
      perform pg_advisory_xact_lock(hashtextextended('barbr-calendar:' || employee_key::text, 0));
    end loop;
  end if;
  for row_item in select * from jsonb_to_recordset(p_rows) as x(
    row_no integer, employee_id uuid, booking_time timestamptz, total_duration integer, customer_name text,
    customer_email text, service_name text, service_id uuid, price numeric, status text, notes text, import_key text, cancellation_hash text
  ) order by x.row_no loop
    row_no := row_item.row_no;
    slot_end := row_item.booking_time + make_interval(mins => row_item.total_duration);
    if not exists (select 1 from public.employees e where e.id = row_item.employee_id and e.salon_id = p_salon)
      or (row_item.service_id is not null and not exists (select 1 from public.services s where s.id = row_item.service_id and s.salon_id = p_salon)) then
      result := 'mapping';
    elsif exists (select 1 from public.bookings b where b.salon_id = p_salon and b.calendar_import_key = row_item.import_key)
      or exists (select 1 from public.bookings b where b.salon_id = p_salon and b.employee_id = row_item.employee_id
        and b.booking_time = row_item.booking_time and b.status in ('confirmed','completed')
        and (lower(btrim(b.customer_name)) = lower(row_item.customer_name)
          or (row_item.customer_email is not null and lower(b.customer_email) = lower(row_item.customer_email)))) then
      result := 'duplicate';
    elsif exists (select 1 from public.bookings b where b.salon_id = p_salon and b.employee_id = row_item.employee_id
      and b.status in ('confirmed','completed') and b.booking_time < slot_end
      and b.booking_time > row_item.booking_time - interval '24 hours'
      and b.booking_time + make_interval(mins => coalesce(nullif(b.total_duration,0),30)) > row_item.booking_time)
      or exists (select 1 from public.barbr_external_busy b where b.employee_id = row_item.employee_id
        and b.starts_at < slot_end and b.ends_at > row_item.booking_time) then
      result := 'conflict';
    elsif not p_commit then
      result := 'ready';
    else
      begin
        insert into public.bookings (salon_id, employee_id, booking_time, total_duration, customer_name, customer_email,
          service_names, service_ids, total_price, status, notes, calendar_import_key, reminders_enabled, cancellation_hash)
        values (p_salon, row_item.employee_id, row_item.booking_time, row_item.total_duration, row_item.customer_name,
          row_item.customer_email, row_item.service_name,
          case when row_item.service_id is null then '{}'::uuid[] else array[row_item.service_id] end,
          row_item.price, row_item.status, row_item.notes, row_item.import_key, coalesce(p_reminders, false) and row_item.status = 'confirmed', row_item.cancellation_hash);
        result := 'imported';
      exception when exclusion_violation then
        result := 'conflict';
      when unique_violation then
        result := 'duplicate';
      end;
    end if;
    return next;
  end loop;
end;
$$;

revoke all on function public.barbr_calendar_busy(uuid, uuid, timestamptz, timestamptz),
  public.barbr_claim_external_calendars(uuid), public.barbr_save_external_blocks(uuid, uuid, jsonb),
  public.barbr_connect_external_calendar(uuid, uuid, uuid, text, jsonb),
  public.barbr_calendar_import(uuid, uuid, jsonb, boolean, boolean) from public, anon, authenticated;
grant execute on function public.barbr_calendar_busy(uuid, uuid, timestamptz, timestamptz),
  public.barbr_claim_external_calendars(uuid), public.barbr_save_external_blocks(uuid, uuid, jsonb),
  public.barbr_connect_external_calendar(uuid, uuid, uuid, text, jsonb),
  public.barbr_calendar_import(uuid, uuid, jsonb, boolean, boolean) to service_role;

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
  and b.reminders_enabled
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
