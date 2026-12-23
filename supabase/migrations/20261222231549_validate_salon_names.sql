begin;

create function barbr_private.validate_salon_name()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' and new.name is not distinct from old.name then
    return new;
  end if;

  if char_length(btrim(new.name)) not between 1 and 100
    or new.name collate pg_catalog."und-x-icu" !~ '[[:alpha:]]'
    or new.name collate pg_catalog."C" ~ '[[:cntrl:]<>{}|~=!?*@#🀀-🫿☀-➿ℹ]'
    or new.name collate pg_catalog."C" ~ U&'[\200B-\200F\202A-\202E\2060-\206F\FE00-\FE0F\20E3]' then
    raise exception 'Vul een salonnaam zonder emoji’s of ongebruikelijke tekens in.' using errcode = '23514';
  end if;
  return new;
end;
$$;

revoke all on function barbr_private.validate_salon_name() from public, anon, authenticated;

create trigger barbr_validate_salon_name
  before insert or update of name on public.salons
  for each row execute function barbr_private.validate_salon_name();

commit;
