begin;

create or replace function barbr_private.reserve_salon_url()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if new.slug is not distinct from old.slug then
      return new;
    end if;
  end if;

  insert into public.salon_urls (slug, salon_id) values (new.slug, new.id)
  on conflict (slug) do nothing;

  if found or exists (select 1 from public.salon_urls where slug = new.slug and salon_id = new.id) then
    return new;
  end if;

  raise exception 'Deze boekingslink is al in gebruik.' using errcode = '23505';
end;
$$;

create or replace trigger barbr_z_reserve_salon_url
  before insert or update of slug on public.salons
  for each row execute function barbr_private.reserve_salon_url();

commit;
