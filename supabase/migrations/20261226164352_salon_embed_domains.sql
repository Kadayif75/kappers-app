begin;

lock table public.salons in share row exclusive mode;

create table public.salon_embed_policies (
  salon_id uuid primary key references public.salons(id) on delete cascade,
  origins text[] check (cardinality(origins) <= 10 and octet_length(array_to_string(origins, ',')) <= 3000)
);
alter table public.salon_embed_policies enable row level security;
revoke all on public.salon_embed_policies from public, anon, authenticated, service_role;
grant select, insert, update on public.salon_embed_policies to authenticated;
grant select on public.salon_embed_policies to service_role;

-- Preserve previously shared widgets until their owners save a website list.
insert into public.salon_embed_policies (salon_id) select id from public.salons;

create policy barbr_embed_policy_owner_read on public.salon_embed_policies for select to authenticated
  using (salon_id in (select salon_id from public.salon_managers where user_id = (select auth.uid()) and role = 'owner'));
create policy barbr_embed_policy_owner_insert on public.salon_embed_policies for insert to authenticated
  with check (origins is not null and salon_id in (select salon_id from public.salon_managers where user_id = (select auth.uid()) and role = 'owner'));
create policy barbr_embed_policy_owner_update on public.salon_embed_policies for update to authenticated
  using (salon_id in (select salon_id from public.salon_managers where user_id = (select auth.uid()) and role = 'owner'))
  with check (origins is not null and salon_id in (select salon_id from public.salon_managers where user_id = (select auth.uid()) and role = 'owner'));

create function public.barbr_embed_origins(p_slug text)
returns table (origins text[]) language sql stable security invoker set search_path = ''
as $$
  select case when policy.salon_id is null then array[]::text[] else policy.origins end
  from public.salon_urls as url
  left join public.salon_embed_policies as policy on policy.salon_id = url.salon_id
  where url.slug = p_slug;
$$;
revoke all on function public.barbr_embed_origins(text) from public, anon, authenticated;
grant execute on function public.barbr_embed_origins(text) to service_role;

notify pgrst, 'reload schema';
commit;
