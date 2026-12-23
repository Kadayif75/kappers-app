begin;

-- Keep the existing account/session filter while minimizing privileges in the API schema.
alter function public.barbr_account_sessions() set schema barbr_private;

create function public.barbr_account_sessions()
returns table (current_session boolean, device text, signed_in_at timestamptz, refreshed_at timestamptz)
language sql stable security invoker set search_path = '' as $$
  select sessions.* from barbr_private.barbr_account_sessions() sessions;
$$;
revoke all on function public.barbr_account_sessions() from public, anon, service_role;
grant execute on function public.barbr_account_sessions() to authenticated;

create function barbr_private.forget_login_devices_after_identity_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.barbr_login_devices where user_id = new.id;
  delete from public.kapper_email_codes
    where left(email, 6) = 'login:' and right(email, 37) = ':' || new.id::text;
  return new;
end;
$$;
revoke all on function barbr_private.forget_login_devices_after_identity_change() from public, anon, authenticated;

create trigger barbr_forget_devices_after_identity_change
  after update of encrypted_password, email on auth.users
  for each row when (old.encrypted_password is distinct from new.encrypted_password or old.email is distinct from new.email)
  execute function barbr_private.forget_login_devices_after_identity_change();

notify pgrst, 'reload schema';
commit;
