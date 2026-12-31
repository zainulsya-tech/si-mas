create policy "role list insert needs rbac" on public.app_settings as restrictive for insert to authenticated
  with check (key not like 'ref.roles%' or (select public.has_permission('rbac.manage')));
create policy "role list update needs rbac" on public.app_settings as restrictive for update to authenticated
  using (key not like 'ref.roles%' or (select public.has_permission('rbac.manage')))
  with check (key not like 'ref.roles%' or (select public.has_permission('rbac.manage')));
create policy "role list delete needs rbac" on public.app_settings as restrictive for delete to authenticated
  using (key not like 'ref.roles%' or (select public.has_permission('rbac.manage')));