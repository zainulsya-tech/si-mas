-- Peran kustom: jenis peran tidak lagi terbatas pada daftar enum.
-- Jalankan di Lovable: More -> Database -> Manage -> SQL editor. Jangan pakai BEGIN/COMMIT.
-- Data peran dan izin yang sudah ada tidak diubah.

-- 1) Kolom peran menjadi teks bebas.
alter table public.user_roles alter column role type text using role::text;
alter table public.role_permissions alter column role type text using role::text;
alter table public.user_active_roles alter column role type text using role::text;

-- 2) Peran aktif berbasis teks.
create or replace function public.active_role_key(_user_id uuid)
returns text
language sql stable security definer set search_path = public
as $$
  select ur.role
  from public.user_roles ur
  join public.profiles p on p.id = ur.user_id and p.active = true
  where ur.user_id = _user_id
  order by
    (ur.role = (select ar.role from public.user_active_roles ar where ar.user_id = _user_id)) desc nulls last,
    (ur.role = 'SUPER_ADMIN') desc,
    ur.role
  limit 1
$$;
revoke execute on function public.active_role_key(uuid) from public, anon;
grant execute on function public.active_role_key(uuid) to authenticated, service_role;

-- Fungsi lama dipertahankan agar tidak merusak pemanggil lama. Hanya mengenal peran bawaan.
create or replace function public.active_role_of(_user_id uuid)
returns public.app_role
language sql stable security definer set search_path = public
as $$
  select ur.role::text::public.app_role
  from public.user_roles ur
  where ur.user_id = _user_id
    and ur.role in (select unnest(enum_range(null::public.app_role))::text)
  order by
    (ur.role = (select ar.role from public.user_active_roles ar where ar.user_id = _user_id)) desc nulls last,
    ur.role
  limit 1
$$;
revoke execute on function public.active_role_of(uuid) from public, anon;
grant execute on function public.active_role_of(uuid) to authenticated, service_role;

-- 3) Peran aktif boleh berupa nama peran kustom.
drop function if exists public.set_active_role(public.app_role);
create or replace function public.set_active_role(_role text)
returns boolean
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := (select auth.uid());
begin
  if uid is null then
    raise exception 'Sesi tidak valid.';
  end if;
  if not exists (select 1 from public.profiles p where p.id = uid and p.active = true) then
    raise exception 'Akun tidak aktif.';
  end if;
  if not exists (select 1 from public.user_roles ur where ur.user_id = uid and ur.role = _role) then
    raise exception 'Peran tidak dimiliki akun ini.';
  end if;
  insert into public.user_active_roles (user_id, role)
  values (uid, _role)
  on conflict (user_id) do update set role = excluded.role, updated_at = now();
  return true;
end
$$;
revoke execute on function public.set_active_role(text) from public, anon;
grant execute on function public.set_active_role(text) to authenticated, service_role;

-- 4) Izin dan peran aktif membaca nama peran kustom.
create or replace function public.has_permission(_perm text) returns boolean language sql stable security definer set search_path = public as $fn$
 SELECT EXISTS (SELECT 1 FROM public.user_roles r JOIN public.profiles p ON p.id=r.user_id WHERE r.user_id=auth.uid() AND p.active=true AND r.role=public.active_role_key(auth.uid()) AND (r.role='SUPER_ADMIN' OR (_perm <> ALL(ARRAY['reservation.delete','rbac.manage']) AND COALESCE((SELECT o.allowed FROM public.role_permissions o WHERE o.role=r.role AND o.perm=_perm), ('{"SUPER_ADMIN":["dashboard.view","reservation.view","reservation.create","reservation.update","reservation.cancel","reservation.delete","reservation.export","reservation.checkin","reservation.checkout","checkout.override","clearance.request","clearance.inspect","clearance.fine","payment.create","payment.void","payment.export","ledger.view","report.finance","master.view","master.edit","master.delete","hk.view","hk.clean","qc.inspect","maint.view","maint.report","maint.assign","maint.work","inventory.view","inventory.edit","inventory.delete","news.manage","report.ops","report.export","users.view","users.manage","settings.manage","audit.view","sessions.manage","rbac.manage","chat.use"],"ADMIN":["dashboard.view","reservation.view","reservation.create","reservation.update","reservation.cancel","reservation.export","reservation.checkin","reservation.checkout","checkout.override","clearance.request","clearance.inspect","clearance.fine","payment.create","payment.void","payment.export","ledger.view","report.finance","master.view","master.edit","master.delete","hk.view","hk.clean","qc.inspect","maint.view","maint.report","maint.assign","maint.work","inventory.view","inventory.edit","inventory.delete","news.manage","report.ops","report.export","users.view","users.manage","settings.manage","audit.view","sessions.manage","chat.use"],"MANAGER_ZONA":["dashboard.view","chat.use","reservation.view","master.view","clearance.request","clearance.inspect","clearance.fine","report.finance","hk.view","hk.clean","qc.inspect","maint.view","maint.report","maint.assign","maint.work","inventory.view","report.ops","report.export","reservation.export","news.manage"],"ASISTEN_MANAGER":["dashboard.view","chat.use","reservation.view","master.view","clearance.request","clearance.inspect","clearance.fine","hk.view","hk.clean","maint.view","maint.report","maint.assign","maint.work","inventory.view","report.ops"],"KOORD_RESEPSIONIS":["dashboard.view","chat.use","reservation.view","master.view","reservation.create","reservation.update","reservation.cancel","reservation.export","reservation.checkin","reservation.checkout","clearance.request","maint.report","report.ops","news.manage"],"KOORD_KEUANGAN":["dashboard.view","chat.use","reservation.view","master.view","payment.create","payment.void","payment.export","ledger.view","report.finance","report.ops","report.export","checkout.override"],"KOORD_QC":["dashboard.view","chat.use","reservation.view","master.view","clearance.request","clearance.inspect","clearance.fine","hk.view","qc.inspect","maint.view","report.ops"],"KOORD_TEKNISI":["dashboard.view","chat.use","reservation.view","master.view","maint.view","maint.report","maint.assign","maint.work","inventory.view","inventory.edit","inventory.delete","report.ops"],"RESEPSIONIS":["dashboard.view","chat.use","reservation.view","master.view","reservation.create","reservation.update","reservation.cancel","reservation.checkin","reservation.checkout","clearance.request","maint.report"],"BENDAHARA":["dashboard.view","chat.use","reservation.view","master.view","payment.create","payment.export","ledger.view","report.finance"],"STAFF_KEUANGAN":["dashboard.view","chat.use","reservation.view","master.view","payment.export","ledger.view","report.finance"],"QC":["dashboard.view","chat.use","reservation.view","master.view","qc.inspect","hk.view","clearance.inspect","maint.view"],"TEKNISI":["dashboard.view","chat.use","reservation.view","master.view","maint.view","maint.work","maint.report","inventory.view"],"PETUGAS_GEDUNG":["dashboard.view","chat.use","reservation.view","master.view","hk.view","hk.clean","maint.view","maint.report"]}'::jsonb -> r.role::text) ? _perm))))
$fn$;
revoke execute on function public.has_permission(text) from public, anon;
grant execute on function public.has_permission(text) to authenticated, service_role;

create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = _user_id
      and ur.role = _role::text
      and p.active = true
      and ur.role = public.active_role_key(_user_id)
  )
$$;
revoke execute on function public.has_role(uuid, public.app_role) from public, anon;
grant execute on function public.has_role(uuid, public.app_role) to authenticated, service_role;

create or replace function public.is_admin(_user_id uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = _user_id
      and ur.role in ('SUPER_ADMIN', 'ADMIN')
      and p.active = true
      and ur.role = public.active_role_key(_user_id)
  )
$$;
revoke execute on function public.is_admin(uuid) from public, anon;
grant execute on function public.is_admin(uuid) to authenticated, service_role;

create or replace function public.admin_session_has_aal2()
returns boolean language sql stable security definer set search_path = public
as $$
  select not exists (
    select 1 from public.user_roles r
    where r.user_id = (select auth.uid())
      and r.role in ('SUPER_ADMIN', 'ADMIN')
  ) or (select auth.jwt() ->> 'aal') = 'aal2'
$$;
revoke execute on function public.admin_session_has_aal2() from public, anon;
grant execute on function public.admin_session_has_aal2() to authenticated, service_role;

-- Matriks hak akses hanya memperlihatkan izin peran aktif.
alter policy "read perms" on public.role_permissions
  using ((role = public.active_role_key((select auth.uid()))) or (select public.has_permission('rbac.manage')));

notify pgrst, 'reload schema';
