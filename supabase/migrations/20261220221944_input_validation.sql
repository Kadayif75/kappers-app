begin;

create schema if not exists barbr_private;
revoke all on schema barbr_private from public, anon, authenticated;

create table if not exists barbr_private.request_limits (
  bucket text primary key,
  resets_at timestamptz not null,
  hits integer not null
);
alter table barbr_private.request_limits enable row level security;
create index if not exists request_limits_expiry on barbr_private.request_limits (resets_at);

create or replace function public.barbr_take_request(p_bucket text, p_limit integer, p_window integer)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  request_time timestamptz := statement_timestamp();
  accepted boolean;
begin
  if p_bucket is null or p_bucket !~ '^[0-9a-f]{64}$' or p_limit is null or p_limit not between 1 and 2000
    or p_window is null or p_window not between 1 and 3600 then
    return false;
  end if;

  insert into barbr_private.request_limits as counters (bucket, resets_at, hits)
  values (p_bucket, request_time + make_interval(secs => p_window), 1)
  on conflict (bucket) do update set
    hits = case when counters.resets_at <= request_time then 1 else counters.hits + 1 end,
    resets_at = case when counters.resets_at <= request_time then excluded.resets_at else counters.resets_at end
  where counters.resets_at <= request_time or counters.hits < p_limit
  returning true into accepted;

  if random() < 0.02 then
    delete from barbr_private.request_limits
    where bucket in (
      select bucket from barbr_private.request_limits
      where resets_at < request_time - interval '1 hour'
      order by resets_at
      limit 100 for update skip locked
    );
  end if;

  return coalesce(accepted, false);
end;
$$;

revoke all on function public.barbr_take_request(text, integer, integer) from public, anon, authenticated;
grant execute on function public.barbr_take_request(text, integer, integer) to service_role;

create or replace function barbr_private.validate_salon_settings()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  day jsonb;
  slot jsonb;
  closure jsonb;
  setting record;
  previous_end text;
  begins text;
  finishes text;
  time_pattern constant text := '^([01][0-9]|2[0-3]):[0-5][0-9]$';
  closure_pattern constant text := '^[0-9]{4}-[0-9]{2}-[0-9]{2}(T([01][0-9]|2[0-3]):[0-5][0-9])?$';
begin
  if length(new.address) > 180 or length(new.intro) > 2000 or new.cancellation_hours not between 0 and 720 then
    raise exception 'Controleer adres, introductie en annuleertermijn.' using errcode = '23514';
  end if;

  if tg_op = 'INSERT' or new.rules is distinct from old.rules then
    if jsonb_typeof(new.rules) is distinct from 'object' then
      raise exception 'Ongeldige bedrijfsregels.' using errcode = '23514';
    end if;
    for setting in select key, value from jsonb_each(new.rules) loop
      if not coalesce(case setting.key
        when 'evening' then jsonb_typeof(setting.value) = 'string' and (setting.value #>> '{}' = '' or setting.value #>> '{}' ~ time_pattern)
        when 'fee' then jsonb_typeof(setting.value) = 'number' and setting.value #>> '{}' in ('0','25','50','75','100')
        when 'lead' then jsonb_typeof(setting.value) = 'number' and setting.value #>> '{}' in ('0','30','60','120','1440','2880')
        when 'cancel' then jsonb_typeof(setting.value) = 'number' and setting.value #>> '{}' in ('0','120','720','1440','2880')
        when 'move' then jsonb_typeof(setting.value) = 'number' and setting.value #>> '{}' in ('0','120','720','1440','2880')
        else false end, false) then
        raise exception 'Ongeldige bedrijfsregel.' using errcode = '23514';
      end if;
    end loop;
  end if;

  if new.opening_hours is not null and (tg_op = 'INSERT' or new.opening_hours is distinct from old.opening_hours) then
    if jsonb_typeof(new.opening_hours) is distinct from 'array' or jsonb_array_length(new.opening_hours) <> 7 then
      raise exception 'Vul de openingstijden voor zeven dagen in.' using errcode = '23514';
    end if;
    for day in select value from jsonb_array_elements(new.opening_hours) loop
      if jsonb_typeof(day->'open') is distinct from 'boolean' or jsonb_typeof(day->'slots') is distinct from 'array' then
        raise exception 'Ongeldige openingstijden.' using errcode = '23514';
      end if;
      if jsonb_array_length(day->'slots') > 24 or (day->'open' = 'true'::jsonb and jsonb_array_length(day->'slots') = 0) then
        raise exception 'Ongeldig aantal tijdvakken.' using errcode = '23514';
      end if;
      previous_end := '';
      if day->'open' = 'true'::jsonb then
        for slot in select value from jsonb_array_elements(day->'slots') loop
          begins := slot->>'start';
          finishes := slot->>'end';
          if not coalesce(begins ~ time_pattern and finishes ~ time_pattern and begins < finishes and begins >= previous_end, false) then
            raise exception 'Tijdvakken moeten geldig, op volgorde en zonder overlap zijn.' using errcode = '23514';
          end if;
          previous_end := finishes;
        end loop;
      end if;
    end loop;
  end if;

  if tg_op = 'INSERT' or new.closures is distinct from old.closures then
    if jsonb_typeof(new.closures) is distinct from 'array' or jsonb_array_length(new.closures) > 500 then
      raise exception 'Ongeldige sluitingsperiodes.' using errcode = '23514';
    end if;
    for closure in select value from jsonb_array_elements(new.closures) loop
      begins := closure->>'start';
      finishes := closure->>'end';
      if not coalesce(begins ~ closure_pattern and finishes ~ closure_pattern and length(begins) = length(finishes) and
        (begins < finishes or (length(begins) = 10 and begins = finishes)) and
        length(closure->>'id') between 1 and 100 and length(closure->>'name') <= 100 and length(closure->>'message') <= 1000, false) then
        raise exception 'Controleer de begin- en einddatum en tekst van de sluitingsperiode.' using errcode = '23514';
      end if;
      perform left(begins, 10)::date, left(finishes, 10)::date;
    end loop;
  end if;

  if tg_op = 'INSERT' or new.email is distinct from old.email then
    if jsonb_typeof(new.email) is distinct from 'object' or exists (
      select 1 from jsonb_each(new.email) where key not in ('new','cancel','moved') or jsonb_typeof(value) <> 'boolean'
    ) then
      raise exception 'Ongeldige e-mailvoorkeuren.' using errcode = '23514';
    end if;
  end if;

  if tg_op = 'INSERT' or new.sound is distinct from old.sound then
    if jsonb_typeof(new.sound) is distinct from 'object' or exists (
      select 1 from jsonb_each(new.sound)
      where not coalesce((key = 'sound' and value in ('"1"','"2"','"3"')) or
        (key = 'destination' and value in ('"dashboard"','"off"')), false)
    ) then
      raise exception 'Ongeldige geluidsinstellingen.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists barbr_validate_salon_settings on public.kapper_salon_settings;
create trigger barbr_validate_salon_settings before insert or update on public.kapper_salon_settings
for each row execute function barbr_private.validate_salon_settings();

alter table public.dashboard_preferences
  drop constraint if exists barbr_dashboard_input_limits,
  add constraint barbr_dashboard_input_limits check (
    coalesce(length(note), 0) <= 4000 and
    (widgets is null or (jsonb_typeof(widgets) = 'array' and octet_length(widgets::text) <= 12000))
  ) not valid;

alter table public.services
  drop constraint if exists barbr_service_input_limits,
  add constraint barbr_service_input_limits check (
    length(btrim(name)) between 1 and 100 and length(description) <= 2000 and
    price between 0 and 99999.99 and duration between 1 and 1440 and
    reminder_days between 0 and 365 and cardinality(employee_ids) <= 100
  ) not valid;

alter table public.employees
  drop constraint if exists barbr_employee_input_limits,
  add constraint barbr_employee_input_limits check (
    length(btrim(name)) between 1 and 150 and start_time < end_time and
    slot_duration between 1 and 1440 and cardinality(working_days) <= 7 and
    working_days <@ array[0,1,2,3,4,5,6] and array_position(working_days, null) is null
  ) not valid;

alter table public.bookings
  drop constraint if exists barbr_booking_input_limits,
  add constraint barbr_booking_input_limits check (
    length(btrim(customer_name)) between 1 and 150 and length(customer_email) <= 254 and
    length(notes) <= 2000 and total_price between 0 and 99999.99 and
    total_duration between 1 and 1440 and tip between 0 and 99999.99
  ) not valid;

notify pgrst, 'reload schema';
commit;
