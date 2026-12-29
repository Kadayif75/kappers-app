begin;

create table public.salon_widget_appearance (
  salon_id uuid primary key references public.salons(id) on delete cascade,
  mode text not null check (mode in ('website', 'system', 'light', 'dark')),
  background text check (background ~ '^#[0-9a-fA-F]{6}$'),
  accent text check (accent ~ '^#[0-9a-fA-F]{6}$'),
  transparent boolean not null default false,
  radius smallint not null default 10 check (radius between 0 and 24)
);

alter table public.salon_widget_appearance enable row level security;
revoke all on public.salon_widget_appearance from public, anon, authenticated, service_role;
grant select, insert, update on public.salon_widget_appearance to authenticated;
grant select on public.salon_widget_appearance to service_role;

create policy barbr_widget_appearance_owner on public.salon_widget_appearance
  for all to authenticated
  using (salon_id in (select salon_id from public.salon_managers where user_id = (select auth.uid()) and role = 'owner'))
  with check (salon_id in (select salon_id from public.salon_managers where user_id = (select auth.uid()) and role = 'owner'));

notify pgrst, 'reload schema';
commit;
