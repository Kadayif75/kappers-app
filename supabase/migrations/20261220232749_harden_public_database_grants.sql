begin;

-- Some hosted projects still have the legacy profiles table.
do $$
declare
  profile_columns text;
begin
  if to_regclass('public.profiles') is not null then
    revoke all privileges on table public.profiles from public, anon;
    select string_agg(quote_ident(attname), ', ' order by attnum)
    into profile_columns
    from pg_attribute
    where attrelid = 'public.profiles'::regclass and attnum > 0 and not attisdropped;

    if profile_columns is not null then
      execute format(
        'revoke select (%1$s), insert (%1$s), update (%1$s), references (%1$s) on table public.profiles from public, anon',
        profile_columns
      );
    end if;
  end if;
end;
$$;

-- The rate limiter is only called by the server's service role.
grant usage on schema barbr_private to service_role;
grant select, insert, update, delete on barbr_private.request_limits to service_role;
alter function public.barbr_take_request(text, integer, integer) security invoker;

commit;
