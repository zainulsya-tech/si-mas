-- Peran aktif disimpan di server. Kebijakan RLS hanya memakai peran aktif,
-- bukan gabungan semua peran akun. Jalankan lewat Lovable (migrasi database).

create table if not exists public.user_active_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role public.app_role not null,
  updated_at timestamptz not null default now()
);

alter table public.user_active_roles enable row level security;
revoke all on table public.user_active_roles from public, anon;
grant select on table public.user_active_roles to authenticated;
grant all on table public.user_active_roles to service_role;

drop policy if exists "own active role read" on public.user_active_roles;
create policy "own active role read" on public.user_active_roles
  for select to authenticated using (user_id = (select auth.uid()));

-- Peran aktif pengguna. Jika belum tersimpan (atau perannya sudah dicabut),
-- pakai peran pertama sesuai urutan enum, sama dengan pilihan bawaan di aplikasi.
create or replace function public.active_role_of(_user_id uuid)
returns public.app_role
language sql stable security definer set search_path = public
as $$
  select ur.role
  from public.user_roles ur
  where ur.user_id = _user_id
  order by
    (ur.role = (select ar.role from public.user_active_roles ar where ar.user_id = _user_id)) desc nulls last,
    array_position(enum_range(null::public.app_role), ur.role)
  limit 1
$$;
revoke execute on function public.active_role_of(uuid) from public, anon;
grant execute on function public.active_role_of(uuid) to authenticated, service_role;

-- Satu-satunya cara mengubah peran aktif. Peran harus dimiliki akun yang aktif.
create or replace function public.set_active_role(_role public.app_role)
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
revoke execute on function public.set_active_role(public.app_role) from public, anon;
grant execute on function public.set_active_role(public.app_role) to authenticated, service_role;

-- Peran aktif awal untuk akun yang sudah ada.
insert into public.user_active_roles (user_id, role)
select distinct ur.user_id, public.active_role_of(ur.user_id)
from public.user_roles ur
where not exists (select 1 from public.user_active_roles ar where ar.user_id = ur.user_id);

-- Izin hanya dari peran aktif, dan hanya jika profil aktif.
create or replace function public.has_permission(_perm text) returns boolean language sql stable security definer set search_path = public as $fn$
 SELECT EXISTS (SELECT 1 FROM public.user_roles r JOIN public.profiles p ON p.id=r.user_id WHERE r.user_id=auth.uid() AND p.active=true AND r.role=public.active_role_of(auth.uid()) AND (r.role='SUPER_ADMIN' OR (_perm <> ALL(ARRAY['reservation.delete','rbac.manage']) AND COALESCE((SELECT o.allowed FROM public.role_permissions o WHERE o.role=r.role AND o.perm=_perm), ('{"SUPER_ADMIN":["dashboard.view","reservation.view","reservation.create","reservation.update","reservation.cancel","reservation.delete","reservation.export","reservation.checkin","reservation.checkout","checkout.override","clearance.request","clearance.inspect","clearance.fine","payment.create","payment.void","payment.export","ledger.view","report.finance","master.view","master.edit","master.delete","hk.view","hk.clean","qc.inspect","maint.view","maint.report","maint.assign","maint.work","inventory.view","inventory.edit","inventory.delete","news.manage","report.ops","report.export","users.view","users.manage","settings.manage","audit.view","sessions.manage","rbac.manage","chat.use"],"ADMIN":["dashboard.view","reservation.view","reservation.create","reservation.update","reservation.cancel","reservation.export","reservation.checkin","reservation.checkout","checkout.override","clearance.request","clearance.inspect","clearance.fine","payment.create","payment.void","payment.export","ledger.view","report.finance","master.view","master.edit","master.delete","hk.view","hk.clean","qc.inspect","maint.view","maint.report","maint.assign","maint.work","inventory.view","inventory.edit","inventory.delete","news.manage","report.ops","report.export","users.view","users.manage","settings.manage","audit.view","sessions.manage","chat.use"],"MANAGER_ZONA":["dashboard.view","chat.use","reservation.view","master.view","clearance.request","clearance.inspect","clearance.fine","report.finance","hk.view","hk.clean","qc.inspect","maint.view","maint.report","maint.assign","maint.work","inventory.view","report.ops","report.export","reservation.export","news.manage"],"ASISTEN_MANAGER":["dashboard.view","chat.use","reservation.view","master.view","clearance.request","clearance.inspect","clearance.fine","hk.view","hk.clean","maint.view","maint.report","maint.assign","maint.work","inventory.view","report.ops"],"KOORD_RESEPSIONIS":["dashboard.view","chat.use","reservation.view","master.view","reservation.create","reservation.update","reservation.cancel","reservation.export","reservation.checkin","reservation.checkout","clearance.request","maint.report","report.ops","news.manage"],"KOORD_KEUANGAN":["dashboard.view","chat.use","reservation.view","master.view","payment.create","payment.void","payment.export","ledger.view","report.finance","report.ops","report.export","checkout.override"],"KOORD_QC":["dashboard.view","chat.use","reservation.view","master.view","clearance.request","clearance.inspect","clearance.fine","hk.view","qc.inspect","maint.view","report.ops"],"KOORD_TEKNISI":["dashboard.view","chat.use","reservation.view","master.view","maint.view","maint.report","maint.assign","maint.work","inventory.view","inventory.edit","inventory.delete","report.ops"],"RESEPSIONIS":["dashboard.view","chat.use","reservation.view","master.view","reservation.create","reservation.update","reservation.cancel","reservation.checkin","reservation.checkout","clearance.request","maint.report"],"BENDAHARA":["dashboard.view","chat.use","reservation.view","master.view","payment.create","payment.export","ledger.view","report.finance"],"STAFF_KEUANGAN":["dashboard.view","chat.use","reservation.view","master.view","payment.export","ledger.view","report.finance"],"QC":["dashboard.view","chat.use","reservation.view","master.view","qc.inspect","hk.view","clearance.inspect","maint.view"],"TEKNISI":["dashboard.view","chat.use","reservation.view","master.view","maint.view","maint.work","maint.report","inventory.view"],"PETUGAS_GEDUNG":["dashboard.view","chat.use","reservation.view","master.view","hk.view","hk.clean","maint.view","maint.report"]}'::jsonb -> r.role::text) ? _perm))))
$fn$;
revoke execute on function public.has_permission(text) from public, anon;
grant execute on function public.has_permission(text) to authenticated, service_role;

-- has_role dan is_admin kini juga memakai peran aktif dan memeriksa profil aktif.
create or replace function public.has_role(_user_id uuid, _role public.app_role)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = _user_id
      and ur.role = _role
      and p.active = true
      and ur.role = public.active_role_of(_user_id)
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
      and ur.role = public.active_role_of(_user_id)
  )
$$;
revoke execute on function public.is_admin(uuid) from public, anon;
grant execute on function public.is_admin(uuid) to authenticated, service_role;

-- Matriks hak akses hanya memperlihatkan izin peran aktif.
alter policy "read perms" on public.role_permissions
  using ((role = public.active_role_of((select auth.uid()))) or (select public.has_permission('rbac.manage')));
