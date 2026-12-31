-- 1. created_at is always set by the database for app callers
create or replace function public.pin_created_at()
returns trigger language plpgsql set search_path = public as $$
begin
  if coalesce(auth.role(), '') not in ('authenticated', 'anon') then return NEW; end if;
  if TG_OP = 'INSERT' then NEW.created_at := now(); else NEW.created_at := OLD.created_at; end if;
  return NEW;
end $$;
revoke execute on function public.pin_created_at() from public, anon, authenticated;

create trigger pin_created_at before insert or update on public.account_requests for each row execute function public.pin_created_at();
create trigger pin_created_at before insert or update on public.audit_logs for each row execute function public.pin_created_at();
create trigger pin_created_at before insert or update on public.notes for each row execute function public.pin_created_at();
create trigger pin_created_at before insert or update on public.chat_messages for each row execute function public.pin_created_at();

-- 2. Bill reductions (discount, fewer manasik participants) need checkout.override
create or replace function public.guard_reservation_bill()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(auth.role(), '') <> 'authenticated' then return NEW; end if;
  if public.has_permission('checkout.override') then return NEW; end if;
  if TG_OP = 'INSERT' then
    if coalesce(NEW.discount, 0) > 0 then
      raise exception 'Potongan hanya dapat diberikan oleh petugas yang berwenang.';
    end if;
  else
    if coalesce(NEW.discount, 0) > coalesce(OLD.discount, 0) then
      raise exception 'Potongan hanya dapat diberikan oleh petugas yang berwenang.';
    end if;
    if NEW.pax_count < OLD.pax_count and exists (
      select 1 from public.reservation_items i where i.reservation_id = NEW.id and i.tab = 'MANASIK'
    ) then
      raise exception 'Jumlah peserta manasik hanya dapat dikurangi oleh petugas yang berwenang.';
    end if;
  end if;
  return NEW;
end $$;
revoke execute on function public.guard_reservation_bill() from public, anon, authenticated;
create trigger guard_reservation_bill before insert or update on public.reservations for each row execute function public.guard_reservation_bill();

-- 3. Photos: read scoped by team, current reference and current permission
drop policy "staff read housekeeping photos" on storage.objects;
create policy "staff read housekeeping photos" on storage.objects for select to authenticated using (
  bucket_id = 'housekeeping-photos' and (
    (
      (storage.foldername(objects.name))[1] = 'maintenance'
      and (select public.has_permission('maint.view') or public.has_permission('maint.report') or public.has_permission('maint.assign') or public.has_permission('maint.work') or public.has_permission('qc.inspect'))
    )
    or (
      (storage.foldername(objects.name))[1] is distinct from 'maintenance'
      and (select public.has_permission('hk.view') or public.has_permission('hk.clean') or public.has_permission('qc.inspect') or public.has_permission('clearance.inspect') or public.has_permission('report.ops'))
      and (
        exists (select 1 from public.rooms r where r.cleaning_photo_path = objects.name)
        or exists (select 1 from public.daily_cleaning_tasks t where t.photo_paths @> array[objects.name])
      )
    )
    or (
      objects.owner_id = (select auth.uid()::text)
      and (select public.has_permission('hk.clean') or public.has_permission('maint.report') or public.has_permission('maint.assign') or public.has_permission('maint.work'))
    )
  )
);
create index if not exists rooms_cleaning_photo_path_idx on public.rooms (cleaning_photo_path) where cleaning_photo_path is not null;
create index if not exists daily_cleaning_tasks_photo_paths_idx on public.daily_cleaning_tasks using gin (photo_paths);

-- 4. Profiles: full rows (with phone) only for the owner and user managers
drop policy "staff read profiles" on public.profiles;
create policy "staff read profiles" on public.profiles for select to authenticated using (
  id = (select auth.uid()) or (select public.has_permission('users.manage'))
);

create or replace function public.staff_directory()
returns table (id uuid, username text, full_name text, nip text, building_code text, zone_code text, active boolean, created_at timestamptz)
language sql stable security definer set search_path = public as $$
  select p.id, p.username, p.full_name, p.nip, p.building_code, p.zone_code, p.active, p.created_at
    from public.profiles p
   where public.has_permission('users.view')
   order by p.username
$$;
revoke execute on function public.staff_directory() from public, anon;
grant execute on function public.staff_directory() to authenticated, service_role;