begin;

alter table public.kapper_billing
  add column base_tax_inclusive boolean not null default false;

grant select (base_tax_inclusive) on public.kapper_billing to authenticated;

notify pgrst, 'reload schema';
commit;
