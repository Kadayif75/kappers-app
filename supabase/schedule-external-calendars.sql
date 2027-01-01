-- Run on the hosted BARBR database after the new Vercel release is live.
-- The scheduled command reads its credential at runtime.
select cron.schedule('barbr-external-calendars', '*/5 * * * *', $job$
  do $run$
  declare result_status integer;
  begin
    if not exists (select 1 from public.barbr_external_calendars c
      join public.employees e on e.id = c.employee_id
      join public.salons s on s.id = e.salon_id
      where c.next_sync_at <= now() and e.is_active and s.platform_archived_at is null) then return; end if;

    perform set_config('http.curlopt_timeout_msec', '35000', true);
    select response.status into result_status
    from barbr_private.external_calendar_cron config
    cross join lateral extensions.http(row(
      'POST', 'https://barbr.pw/api/cron/external-calendars',
      array[extensions.http_header('Authorization', 'Bearer ' || config.secret)],
      'application/json', '{}'
    )::extensions.http_request) response;
    if result_status is distinct from 200 then
      raise exception 'BARBR externe agenda HTTP %', coalesce(result_status::text, 'geen respons');
    end if;
  end;
  $run$;
$job$);
