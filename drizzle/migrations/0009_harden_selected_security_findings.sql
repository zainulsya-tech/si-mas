-- 1. Role helpers: only answer for the caller's own account (server-side callers have no uid).
create or replace function public.active_role_key(_user_id uuid)
 returns text language sql stable security definer set search_path to 'public'
as $function$
  select ur.role
  from public.user_roles ur
  join public.profiles p on p.id = ur.user_id and p.active = true
  where ur.user_id = _user_id
    and ((select auth.uid()) is null or _user_id = (select auth.uid()))
  order by
    (ur.role = (select ar.role from public.user_active_roles ar where ar.user_id = _user_id)) desc nulls last,
    (ur.role = 'SUPER_ADMIN') desc,
    ur.role
  limit 1
$function$;

create or replace function public.active_role_of(_user_id uuid)
 returns app_role language sql stable security definer set search_path to 'public'
as $function$
  select ur.role::text::public.app_role
  from public.user_roles ur
  where ur.user_id = _user_id
    and ((select auth.uid()) is null or _user_id = (select auth.uid()))
    and ur.role in (select unnest(enum_range(null::public.app_role))::text)
  order by
    (ur.role = (select ar.role from public.user_active_roles ar where ar.user_id = _user_id)) desc nulls last,
    ur.role
  limit 1
$function$;

create or replace function public.has_role(_user_id uuid, _role app_role)
 returns boolean language sql stable security definer set search_path to 'public'
as $function$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = _user_id
      and ((select auth.uid()) is null or _user_id = (select auth.uid()))
      and ur.role = _role::text
      and p.active = true
      and ur.role = public.active_role_key(_user_id)
  )
$function$;

create or replace function public.is_admin(_user_id uuid)
 returns boolean language sql stable security definer set search_path to 'public'
as $function$
  select exists (
    select 1
    from public.user_roles ur
    join public.profiles p on p.id = ur.user_id
    where ur.user_id = _user_id
      and ((select auth.uid()) is null or _user_id = (select auth.uid()))
      and ur.role in ('SUPER_ADMIN', 'ADMIN')
      and p.active = true
      and ur.role = public.active_role_key(_user_id)
  )
$function$;

-- 2. Username lookup is now server-only.
revoke execute on function public.login_identity(text) from public, anon, authenticated;
grant execute on function public.login_identity(text) to service_role;

-- 3. Suspended accounts cannot edit their own profile.
alter policy "own profile update" on public.profiles
  using (id = (select auth.uid()) and active = true)
  with check (id = (select auth.uid()) and active = true);

-- 4. Display names on chat, notes and audit rows come from the signed-in account.
create or replace function public.stamp_actor_name()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare v text;
begin
  if auth.uid() is null then return NEW; end if;
  select case when TG_ARGV[1] = 'username' then coalesce(nullif(p.username, ''), p.full_name) else p.full_name end
    into v from public.profiles p where p.id = auth.uid();
  NEW := jsonb_populate_record(NEW, jsonb_build_object(TG_ARGV[0], coalesce(nullif(v, ''), 'Petugas')));
  return NEW;
end $function$;
revoke execute on function public.stamp_actor_name() from public, anon, authenticated;

drop trigger if exists stamp_sender_name on public.chat_messages;
create trigger stamp_sender_name before insert on public.chat_messages
  for each row execute function public.stamp_actor_name('sender_name', 'full_name');
drop trigger if exists stamp_author_name on public.notes;
create trigger stamp_author_name before insert or update on public.notes
  for each row execute function public.stamp_actor_name('author_name', 'full_name');
drop trigger if exists stamp_audit_actor on public.audit_logs;
create trigger stamp_audit_actor before insert on public.audit_logs
  for each row execute function public.stamp_actor_name('actor_name', 'username');

-- 5. Room tariff and identity need master.edit; other staff may only change status and cleaning notes.
create or replace function public.guard_room_fields()
 returns trigger language plpgsql set search_path to 'public'
as $function$
begin
  if auth.uid() is null or public.has_permission('master.edit') then return NEW; end if;
  if (NEW.code, NEW.building_id, NEW.floor, NEW.room_type, NEW.bed_type, NEW.capacity, NEW.rate, NEW.rate_unit)
     is distinct from
     (OLD.code, OLD.building_id, OLD.floor, OLD.room_type, OLD.bed_type, OLD.capacity, OLD.rate, OLD.rate_unit) then
    raise exception 'Hanya status kamar yang dapat diubah.';
  end if;
  return NEW;
end $function$;
revoke execute on function public.guard_room_fields() from public, anon, authenticated;
drop trigger if exists guard_room_fields on public.rooms;
create trigger guard_room_fields before update on public.rooms
  for each row execute function public.guard_room_fields();

-- 6. Maintenance ticket status follows the workflow; only QC closes a repair.
create or replace function public.guard_maintenance_status()
 returns trigger language plpgsql set search_path to 'public'
as $function$
begin
  if auth.uid() is null then return NEW; end if;
  if TG_OP = 'UPDATE' and NEW.status is not distinct from OLD.status then
    NEW.resolved_at := OLD.resolved_at;
    return NEW;
  end if;
  if TG_OP = 'INSERT' and NEW.status = 'PENDING' then
    NEW.resolved_at := null;
    return NEW;
  end if;
  if not (
    (NEW.status = 'RESOLVED' and public.has_permission('qc.inspect'))
    or (NEW.status = 'MENUNGGU_QC' and public.has_permission('maint.work'))
    or (NEW.status = 'IN_PROGRESS' and (public.has_permission('maint.assign') or public.has_permission('qc.inspect')))
    or (NEW.status in ('DITOLAK', 'PENDING') and public.has_permission('maint.assign'))
  ) then
    raise exception 'Anda tidak berhak mengubah status pemeliharaan menjadi %.', NEW.status;
  end if;
  NEW.resolved_at := case when NEW.status = 'RESOLVED' then now() else null end;
  return NEW;
end $function$;
revoke execute on function public.guard_maintenance_status() from public, anon, authenticated;
drop trigger if exists guard_maintenance_status on public.maintenance_tickets;
create trigger guard_maintenance_status before insert or update on public.maintenance_tickets
  for each row execute function public.guard_maintenance_status();

-- 7. Daily cleaning: new tasks must match a real unit, recorded tasks stay as recorded.
--    (Separate from guard_daily_cleaning_task, which is left untouched.)
create or replace function public.verify_daily_cleaning_task()
 returns trigger language plpgsql set search_path to 'public'
as $function$
begin
  if auth.uid() is null then return NEW; end if;
  if TG_OP = 'INSERT' then
    if NEW.status <> 'BELUM' then
      raise exception 'Tugas baru harus berstatus belum dikerjakan.';
    end if;
    if not (
      exists (
        select 1 from public.rooms r join public.buildings b on b.id = r.building_id
         where r.id = NEW.source_id and r.code = NEW.unit_code and b.code = NEW.building_code
           and r.status not in ('MAINTENANCE', 'CLOSED')
           and NEW.task_type = case when r.status = 'OCCUPIED' then 'TERISI' else 'KOSONG' end)
      or exists (
        select 1 from public.facilities f left join public.buildings b on b.id = f.building_id
         where f.id = NEW.source_id and f.code = NEW.unit_code and b.code is not distinct from NEW.building_code
           and f.active and f.status not in ('MAINTENANCE', 'CLOSED') and NEW.task_type = 'FASILITAS')
      or exists (
        select 1 from public.public_areas a cross join public.buildings b
         where a.id = NEW.source_id and a.active and b.code = NEW.building_code
           and NEW.unit_code = b.code || ' · ' || a.name and NEW.task_type = 'AREA')
    ) then
      raise exception 'Tugas pembersihan tidak cocok dengan unit yang terdaftar.';
    end if;
    return NEW;
  end if;
  if OLD.status <> 'BELUM' and not (public.has_permission('qc.inspect') or public.is_admin(auth.uid())) then
    raise exception 'Tugas yang sudah dicatat tidak dapat diubah.';
  end if;
  return NEW;
end $function$;
revoke execute on function public.verify_daily_cleaning_task() from public, anon, authenticated;
drop trigger if exists verify_daily_cleaning_task on public.daily_cleaning_tasks;
create trigger verify_daily_cleaning_task before insert or update on public.daily_cleaning_tasks
  for each row execute function public.verify_daily_cleaning_task();

-- 8. Reservation money: paid comes from receipts, subtotal/total from unit lines.
create or replace function public.sync_reservation_totals()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
begin
  NEW.discount := greatest(0, coalesce(NEW.discount, 0));
  NEW.subtotal := coalesce((select sum(i.total) from public.reservation_items i where i.reservation_id = NEW.id), 0);
  NEW.total := greatest(0, NEW.subtotal - NEW.discount);
  NEW.paid := coalesce((select sum(p.amount) from public.payments p where p.reservation_id = NEW.id), 0);
  return NEW;
end $function$;
revoke execute on function public.sync_reservation_totals() from public, anon, authenticated;
drop trigger if exists sync_reservation_totals on public.reservations;
create trigger sync_reservation_totals before insert or update on public.reservations
  for each row execute function public.sync_reservation_totals();

create or replace function public.touch_reservation_totals()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
begin
  if TG_OP in ('UPDATE', 'DELETE') then
    update public.reservations set id = id where id = OLD.reservation_id;
  end if;
  if TG_OP = 'INSERT' or (TG_OP = 'UPDATE' and NEW.reservation_id is distinct from OLD.reservation_id) then
    update public.reservations set id = id where id = NEW.reservation_id;
  end if;
  return null;
end $function$;
revoke execute on function public.touch_reservation_totals() from public, anon, authenticated;
drop trigger if exists touch_reservation_totals on public.reservation_items;
create trigger touch_reservation_totals after insert or update or delete on public.reservation_items
  for each row execute function public.touch_reservation_totals();
drop trigger if exists touch_reservation_totals on public.payments;
create trigger touch_reservation_totals after insert or update or delete on public.payments
  for each row execute function public.touch_reservation_totals();

create or replace function public.guard_payment()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
begin
  if NEW.amount is null or NEW.amount <= 0 then
    raise exception 'Jumlah pembayaran harus lebih dari nol.';
  end if;
  if exists (select 1 from public.reservations r where r.id = NEW.reservation_id and r.status = 'BATAL') then
    raise exception 'Reservasi sudah dibatalkan. Pembayaran ditolak.';
  end if;
  return NEW;
end $function$;
revoke execute on function public.guard_payment() from public, anon, authenticated;
drop trigger if exists guard_payment on public.payments;
create trigger guard_payment before insert or update on public.payments
  for each row execute function public.guard_payment();

-- 9. Reservation line prices come from the master tariff, not from the request.
create or replace function public.price_reservation_item()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_rate numeric; v_code text; v_mult numeric := 1; v_period numeric; v_price numeric; v_days integer;
begin
  if auth.uid() is null then return NEW; end if;
  if TG_OP = 'UPDATE'
     and (NEW.reservation_id, NEW.tab, NEW.start_date, NEW.end_date) is not distinct from (OLD.reservation_id, OLD.tab, OLD.start_date, OLD.end_date)
     and NEW.room_id is not distinct from OLD.room_id
     and NEW.facility_id is not distinct from OLD.facility_id then
    NEW.price := OLD.price; NEW.nights := OLD.nights; NEW.total := OLD.total;
    return NEW;
  end if;
  if NEW.end_date < NEW.start_date then
    raise exception 'Rentang tanggal tidak valid.';
  end if;
  v_days := NEW.end_date - NEW.start_date;
  NEW.nights := case when NEW.tab = 'KAMAR' then greatest(1, v_days) else greatest(1, v_days + 1) end;
  if NEW.room_id is not null then
    select r.rate, r.code, case when NEW.tab = 'KAMAR' and r.rate_unit = 'org' then r.capacity else 1 end
      into v_rate, v_code, v_mult from public.rooms r where r.id = NEW.room_id;
  elsif NEW.facility_id is not null then
    select f.rate, f.code into v_rate, v_code from public.facilities f where f.id = NEW.facility_id;
    if NEW.tab = 'MANASIK' then
      select greatest(1, r.pax_count) into v_mult from public.reservations r where r.id = NEW.reservation_id;
    end if;
  end if;
  if v_code is null then
    raise exception 'Unit reservasi tidak dikenal.';
  end if;
  begin
    select nullif(e ->> 'price', '')::numeric into v_period
      from public.app_settings s, jsonb_array_elements(s.value::jsonb) with ordinality t(e, ord)
     where s.key = 'rates.period'
       and e ->> 'service_code' = v_code
       and (coalesce(e ->> 'start_date', '') = '' or NEW.start_date::text >= e ->> 'start_date')
       and (coalesce(e ->> 'end_date', '') = '' or NEW.start_date::text <= e ->> 'end_date')
     order by ord limit 1;
  exception when others then
    v_period := null;
  end;
  v_price := coalesce(v_period, v_rate, 0) * coalesce(v_mult, 1);
  -- A price already recorded for the same unit in this reservation stays valid when the line is re-saved.
  if NEW.price is distinct from v_price and not exists (
    select 1 from public.reservation_items i
     where i.reservation_id = NEW.reservation_id and i.id <> NEW.id
       and i.room_id is not distinct from NEW.room_id
       and i.facility_id is not distinct from NEW.facility_id
       and i.price = NEW.price
  ) then
    NEW.price := v_price;
  end if;
  NEW.total := NEW.price * NEW.nights;
  return NEW;
end $function$;
revoke execute on function public.price_reservation_item() from public, anon, authenticated;
drop trigger if exists price_reservation_item on public.reservation_items;
create trigger price_reservation_item before insert or update on public.reservation_items
  for each row execute function public.price_reservation_item();

-- 10. Housekeeping / maintenance photos: uploads are tied to the uploader, reads to owner or duty.
drop policy if exists "staff upload housekeeping photos" on storage.objects;
create policy "staff upload housekeeping photos" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'housekeeping-photos'
    and owner_id = (select auth.uid()::text)
    and (
      (select public.has_permission('hk.clean'))
      or (select public.has_permission('maint.report'))
      or (select public.has_permission('maint.assign'))
      or (select public.has_permission('maint.work'))
    )
  );
drop policy if exists "staff read housekeeping photos" on storage.objects;
create policy "staff read housekeeping photos" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'housekeeping-photos'
    and (
      owner_id = (select auth.uid()::text)
      or (select public.has_permission('hk.view'))
      or (select public.has_permission('hk.clean'))
      or (select public.has_permission('qc.inspect'))
      or (select public.has_permission('clearance.inspect'))
      or (select public.has_permission('maint.view'))
      or (select public.has_permission('maint.report'))
      or (select public.has_permission('maint.assign'))
      or (select public.has_permission('maint.work'))
      or (select public.has_permission('report.ops'))
    )
  );