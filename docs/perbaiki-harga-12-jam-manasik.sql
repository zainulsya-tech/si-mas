-- Perbaikan harga rincian reservasi agar sama dengan tarif resmi di aplikasi.
-- Masalah: trigger price_reservation_item memakai facilities.rate saja (tarif 8 jam / dewasa),
-- sehingga pilihan "12 jam" dan "Anak/Pelajar" pada layar reservasi tertimpa saat disimpan.
-- Perbaikan: trigger membaca rates.facility (pengaturan "Tarif Aula, Ruang Rapat & Manasik")
-- berdasarkan penanda pada service_name: "· 12 jam" atau "· Anak/Pelajar".
-- Jalankan di Lovable (SQL editor) / Supabase SQL editor. Jangan diedit di drizzle/ atau supabase/migrations/.

create or replace function public.price_reservation_item()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_rate numeric; v_code text; v_mult numeric := 1; v_period numeric; v_price numeric; v_days integer;
  v_fac numeric; v_kind text;
begin
  -- Applies to every app request (signed-in officers and the app server); direct maintenance SQL is left alone.
  if coalesce(auth.role(), '') not in ('authenticated', 'service_role', 'anon') then return NEW; end if;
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
    select f.rate, f.code, f.kind into v_rate, v_code, v_kind from public.facilities f where f.id = NEW.facility_id;
    if NEW.tab = 'MANASIK' then
      select greatest(1, r.pax_count) into v_mult from public.reservations r where r.id = NEW.reservation_id;
    end if;
  end if;
  if v_code is null then
    raise exception 'Unit reservasi tidak dikenal.';
  end if;
  -- Tarif fasilitas dari Pengaturan Sistem (8/12 jam untuk ruang pertemuan, dewasa/anak untuk manasik).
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
  if v_period is null and NEW.facility_id is not null then
    begin
      select case
               when v_kind in ('SERBAGUNA', 'AULA', 'RUANG_RAPAT') and NEW.service_name like '%· 12 jam%' then nullif(e ->> 'rate_12', '')::numeric
               when v_kind in ('SERBAGUNA', 'AULA', 'RUANG_RAPAT') then nullif(e ->> 'rate_8', '')::numeric
               when v_kind = 'MANASIK' and NEW.service_name like '%Anak/Pelajar%' then nullif(e ->> 'rate_child', '')::numeric
               when v_kind = 'MANASIK' then nullif(e ->> 'rate_adult', '')::numeric
             end into v_fac
        from public.app_settings s
       where s.key = 'rates.facility'
         and s.value::jsonb ? v_code
       limit 1;
      if v_fac is not null then v_rate := v_fac; end if;
    exception when others then
      v_fac := null;
    end;
  end if;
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
