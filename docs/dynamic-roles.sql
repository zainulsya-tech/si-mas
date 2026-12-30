-- Peran kustom: jenis peran tidak lagi terbatas pada daftar enum.
-- Jalankan di Lovable: More -> Database -> Manage -> SQL editor. Jangan pakai BEGIN/COMMIT.
-- Data peran dan izin yang sudah ada tidak diubah. SQL ini aman dijalankan ulang.

-- 1) Lepas dulu kebijakan yang memakai kolom peran, agar tipe kolom bisa diubah.
drop policy if exists "read perms" on public.role_permissions;

-- 2) Kolom peran menjadi teks bebas. Hanya diubah jika masih bertipe enum.
do $do$
begin
  if exists (
    select 1 from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'user_roles'
      and a.attname = 'role' and a.atttypid <> 'text'::regtype and not a.attisdropped
  ) then
    execute 'alter table public.user_roles alter column role type text using role::text';
  end if;

  if exists (
    select 1 from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'role_permissions'
      and a.attname = 'role' and a.atttypid <> 'text'::regtype and not a.attisdropped
  ) then
    execute 'alter table public.role_permissions alter column role type text using role::text';
  end if;

  if exists (
    select 1 from pg_attribute a
    join pg_class c on c.oid = a.attrelid
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public' and c.relname = 'user_active_roles'
      and a.attname = 'role' and a.atttypid <> 'text'::regtype and not a.attisdropped
  ) then
    execute 'alter table public.user_active_roles alter column role type text using role::text';
  end if;
end $do$;

-- 3) Peran aktif berbasis teks.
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

-- 4) Peran aktif boleh berupa nama peran kustom.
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

-- 5) Sesuaikan fungsi izin yang sudah ada tanpa menulis ulang daftar izin bawaan.
do $do$
declare def text;
begin
  def := pg_get_functiondef('public.has_permission(text)'::regprocedure);
  def := replace(def, 'active_role_of(', 'active_role_key(');
  execute def;

  def := pg_get_functiondef('public.has_role(uuid, public.app_role)'::regprocedure);
  def := replace(def, 'ur.role = _role', 'ur.role = _role::text');
  def := replace(def, 'active_role_of(', 'active_role_key(');
  execute def;

  def := pg_get_functiondef('public.is_admin(uuid)'::regprocedure);
  def := replace(def, 'active_role_of(', 'active_role_key(');
  execute def;

  def := pg_get_functiondef('public.admin_session_has_aal2()'::regprocedure);
  def := replace(def, '''SUPER_ADMIN''::public.app_role', '''SUPER_ADMIN''::text');
  def := replace(def, '''ADMIN''::public.app_role', '''ADMIN''::text');
  execute def;
end $do$;

-- 6) Matriks hak akses hanya memperlihatkan izin peran aktif.
create policy "read perms" on public.role_permissions
  for select to authenticated
  using ((role = public.active_role_key((select auth.uid()))) or (select public.has_permission('rbac.manage')));

notify pgrst, 'reload schema';
