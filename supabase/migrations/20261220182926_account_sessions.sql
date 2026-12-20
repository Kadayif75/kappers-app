begin;

create or replace function public.barbr_account_sessions()
returns table (current_session boolean, device text, signed_in_at timestamptz, refreshed_at timestamptz)
language sql
stable
security definer
set search_path = ''
as $$
  select s.id::text = auth.jwt() ->> 'session_id',
    left(s.user_agent, 240), s.created_at, s.refreshed_at
  from auth.sessions s
  where s.user_id = (select auth.uid())
    and (s.not_after is null or s.not_after > now())
    and exists (
      select 1 from auth.sessions current
      where current.user_id = s.user_id
        and current.id::text = auth.jwt() ->> 'session_id'
        and (current.not_after is null or current.not_after > now())
    )
  order by 1 desc, coalesce(s.refreshed_at, s.created_at) desc
  limit 25;
$$;

revoke all on function public.barbr_account_sessions() from public, anon, service_role;
grant execute on function public.barbr_account_sessions() to authenticated;

commit;
