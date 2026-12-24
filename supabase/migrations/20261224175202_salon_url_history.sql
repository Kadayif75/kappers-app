begin;

lock table public.salons in share row exclusive mode;

create table public.salon_urls (
  slug text primary key,
  salon_id uuid not null references public.salons(id) on delete cascade deferrable initially deferred
);
create index salon_urls_salon_id_idx on public.salon_urls(salon_id);
alter table public.salon_urls enable row level security;
revoke all on public.salon_urls from public, anon, authenticated, service_role;
grant select on public.salon_urls to service_role;

insert into public.salon_urls (slug, salon_id)
select slug, id from public.salons;

create function barbr_private.reserve_salon_url()
returns trigger language plpgsql security definer set search_path = ''
as $$
declare
  renamed boolean := false;
  base text;
  candidate text;
  suffix integer := 1;
begin
  if tg_op = 'UPDATE' then
    renamed := new.name is distinct from old.name;
    if not renamed and new.slug is not distinct from old.slug then
      return new;
    end if;
  end if;

  base := new.slug;
  if renamed then
    base := regexp_replace(normalize(new.name, NFKD), U&'[\0300-\036F]', '', 'g');
    base := trim(both '-' from regexp_replace(lower(base collate pg_catalog."C"), '[^a-z0-9]+', '-', 'g'));
    base := coalesce(nullif(rtrim(left(base, 100), '-'), ''), 'salon');
    if base in ('login', 'register', 'admin', 'api', 'employee', 'invite', 'cancel-booking', 'account-bevestigen', 'embed')
        or right(base, 8) = '-preview' then
      base := rtrim(left(base, 94), '-') || '-salon';
    end if;
  end if;

  candidate := base;
  loop
    insert into public.salon_urls (slug, salon_id) values (candidate, new.id)
    on conflict (slug) do nothing;

    if found or exists (select 1 from public.salon_urls where slug = candidate and salon_id = new.id) then
      new.slug := candidate;
      return new;
    end if;

    if not renamed then
      raise exception 'Deze boekingslink is al in gebruik.' using errcode = '23505';
    end if;

    suffix := suffix + 1;
    candidate := rtrim(left(base, 99 - length(suffix::text)), '-') || '-' || suffix;
  end loop;
end;
$$;

revoke all on function barbr_private.reserve_salon_url() from public, anon, authenticated;

create trigger barbr_z_reserve_salon_url
  before insert or update of name, slug on public.salons
  for each row execute function barbr_private.reserve_salon_url();

notify pgrst, 'reload schema';
commit;
