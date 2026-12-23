begin;

grant update (name) on public.salons to authenticated;

create policy barbr_salon_owner_rename on public.salons for update to authenticated
  using (id in (
    select salon_id from public.salon_managers
    where user_id = (select auth.uid()) and role = 'owner'
  ));

notify pgrst, 'reload schema';
commit;
