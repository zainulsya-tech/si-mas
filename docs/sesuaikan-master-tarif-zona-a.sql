-- Sesuaikan nama dan tarif master data dengan Lampiran PMA No. 13 Tahun 2023
-- Unit Pelaksana Teknis Asrama Haji Embarkasi Jakarta - Zona A.
-- Jalankan di SQL Editor Lovable. Skrip ini aman dijalankan ulang.
-- Setelah dijalankan, semua tarif tetap dapat diubah dari menu Master Data
-- oleh akun yang memiliki hak akses master data (master.edit).

begin;

-- Penjaga status fasilitas dan penjaga kolom kamar dimatikan sementara agar perubahan data master lolos.
-- Penjaga dinyalakan lagi di akhir skrip.
alter table public.facilities disable trigger guard_facility_status;
alter table public.rooms disable trigger guard_room_fields;

-- 1. Nama gedung.
update public.buildings b
   set name = v.name
  from (values
    ('GU', 'Gedung Utama'),
    ('SG1', 'Gedung SG1'),
    ('SG2', 'Gedung SG2'),
    ('SG3', 'Gedung SG3')
  ) as v(code, name)
 where b.code = v.code;

insert into public.buildings (code, name, zone_id, kind, floors)
values ('SEK', 'Gedung Sekretariat', (select id from public.zones where code = 'Z4' limit 1), 'KANTOR', 5)
on conflict (code) do update
set name = excluded.name,
    kind = excluded.kind,
    zone_id = coalesce(public.buildings.zone_id, excluded.zone_id),
    floors = greatest(public.buildings.floors, excluded.floors);

insert into public.buildings (code, name, zone_id, kind, floors)
values ('UT', 'Gedung Utara', (select id from public.zones where code = 'Z4' limit 1), 'PERTEMUAN', 1)
on conflict (code) do update
set name = excluded.name,
    kind = excluded.kind,
    zone_id = coalesce(public.buildings.zone_id, excluded.zone_id),
    floors = greatest(public.buildings.floors, excluded.floors);

-- 2. Fasilitas resmi: Gedung Serbaguna, Ruang Pertemuan, dan Lapangan Manasik.
insert into public.facilities (code, name, kind, building_id, capacity, rate, active)
select v.code, v.name, v.kind, b.id, v.capacity, v.rate, true
from (values
  ('SG-1', 'Gedung SG1', 'SERBAGUNA', 'SG1', 1000, 10000000),
  ('SG-2', 'Gedung SG2', 'SERBAGUNA', 'SG2', 2000, 15000000),
  ('SG-3', 'Gedung SG3', 'SERBAGUNA', 'SG3', 500, 5000000),
  ('RR-SEK-L3', 'Ruang Pertemuan Gd. Sekretariat Lantai 3', 'RUANG_RAPAT', 'SEK', 150, 1500000),
  ('RR-SEK-L4', 'Ruang Pertemuan Gd. Sekretariat Lantai 4', 'RUANG_RAPAT', 'SEK', 60, 600000),
  ('RR-SEK-L5', 'Ruang Pertemuan Gd. Sekretariat Lantai 5', 'RUANG_RAPAT', 'SEK', 60, 600000),
  ('RR-SG2-L1-101', 'Ruang Pertemuan Gd. SG. 2 Lantai 1 R (101)', 'RUANG_RAPAT', 'SG2', 100, 1000000),
  ('RR-SG2-L1-102', 'Ruang Pertemuan Gd. SG. 2 Lantai 1 R (102)', 'RUANG_RAPAT', 'SG2', 40, 400000),
  ('RR-SG2-L2', 'Ruang Pertemuan Gd. SG2 Lantai 2', 'RUANG_RAPAT', 'SG2', 100, 1000000),
  ('RR-D3-L3', 'Ruang Pertemuan Gd. D3 Lantai 3', 'RUANG_RAPAT', 'D3', 50, 500000),
  ('RR-D1-L1', 'Ruang Pertemuan Gd. D1 Lantai 1', 'RUANG_RAPAT', 'D1', 60, 600000),
  ('RR-D4-L3', 'Ruang Pertemuan Gd. D4 Lantai 3', 'RUANG_RAPAT', 'D4', 60, 600000),
  ('RR-C', 'Ruang Pertemuan Gd. C', 'RUANG_RAPAT', 'C', 50, 500000),
  ('RR-E-L3', 'Ruang Pertemuan Gd. E Lantai 3', 'RUANG_RAPAT', 'E', 50, 500000),
  ('RR-E-L2', 'Ruang Pertemuan Gd. E Lantai 2', 'RUANG_RAPAT', 'E', 50, 500000),
  ('RR-UT-L1', 'Ruang Pertemuan Gd. Utara Lantai 1', 'RUANG_RAPAT', 'UT', 50, 500000),
  ('MNS-1', 'Lapangan Manasik', 'MANASIK', 'MNS', 1000, 10000),
  ('MSJ-1', 'Masjid Asrama Haji', 'MASJID', 'MSJ', 800, 0)
) as v(code, name, kind, building_code, capacity, rate)
join public.buildings b on b.code = v.building_code
on conflict (code) do update
set name = excluded.name,
    kind = excluded.kind,
    building_id = excluded.building_id,
    capacity = excluded.capacity,
    rate = excluded.rate,
    active = true;

-- Hapus fasilitas lama yang tidak ada di daftar resmi dan tidak dipakai reservasi.
delete from public.facilities f
 where f.kind in ('AULA', 'RUANG_RAPAT', 'SERBAGUNA')
   and f.code not in (
     'SG-1', 'SG-2', 'SG-3',
     'RR-SEK-L3', 'RR-SEK-L4', 'RR-SEK-L5', 'RR-SG2-L1-101', 'RR-SG2-L1-102', 'RR-SG2-L2',
     'RR-D3-L3', 'RR-D1-L1', 'RR-D4-L3', 'RR-C', 'RR-E-L3', 'RR-E-L2', 'RR-UT-L1'
   )
   and not exists (select 1 from public.reservation_items i where i.facility_id = f.id);

-- Sisa fasilitas lama yang masih dipakai reservasi dinonaktifkan agar tidak muncul di pilihan baru.
update public.facilities
   set active = false
 where kind in ('AULA', 'RUANG_RAPAT', 'SERBAGUNA')
   and code not in (
     'SG-1', 'SG-2', 'SG-3',
     'RR-SEK-L3', 'RR-SEK-L4', 'RR-SEK-L5', 'RR-SG2-L1-101', 'RR-SG2-L1-102', 'RR-SG2-L2',
     'RR-D3-L3', 'RR-D1-L1', 'RR-D4-L3', 'RR-C', 'RR-E-L3', 'RR-E-L2', 'RR-UT-L1'
   );

-- 3. Tarif resmi 8/12 jam ruang pertemuan dan dewasa/anak lapangan manasik.
insert into public.app_settings (key, value)
values ('rates.facility', $json${
  "SG-1": {"rate_8": 10000000, "rate_12": 16875000, "rate_adult": null, "rate_child": null},
  "SG-2": {"rate_8": 15000000, "rate_12": 18750000, "rate_adult": null, "rate_child": null},
  "SG-3": {"rate_8": 5000000, "rate_12": 9000000, "rate_adult": null, "rate_child": null},
  "RR-SEK-L3": {"rate_8": 1500000, "rate_12": 1950000, "rate_adult": null, "rate_child": null},
  "RR-SEK-L4": {"rate_8": 600000, "rate_12": 780000, "rate_adult": null, "rate_child": null},
  "RR-SEK-L5": {"rate_8": 600000, "rate_12": 780000, "rate_adult": null, "rate_child": null},
  "RR-SG2-L1-101": {"rate_8": 1000000, "rate_12": 1300000, "rate_adult": null, "rate_child": null},
  "RR-SG2-L1-102": {"rate_8": 400000, "rate_12": 520000, "rate_adult": null, "rate_child": null},
  "RR-SG2-L2": {"rate_8": 1000000, "rate_12": 1300000, "rate_adult": null, "rate_child": null},
  "RR-D3-L3": {"rate_8": 500000, "rate_12": 650000, "rate_adult": null, "rate_child": null},
  "RR-D1-L1": {"rate_8": 600000, "rate_12": 780000, "rate_adult": null, "rate_child": null},
  "RR-D4-L3": {"rate_8": 600000, "rate_12": 780000, "rate_adult": null, "rate_child": null},
  "RR-C": {"rate_8": 500000, "rate_12": 650000, "rate_adult": null, "rate_child": null},
  "RR-E-L3": {"rate_8": 500000, "rate_12": 650000, "rate_adult": null, "rate_child": null},
  "RR-E-L2": {"rate_8": 500000, "rate_12": 650000, "rate_adult": null, "rate_child": null},
  "RR-UT-L1": {"rate_8": 500000, "rate_12": 650000, "rate_adult": null, "rate_child": null},
  "MNS-1": {"rate_8": null, "rate_12": null, "rate_adult": 10000, "rate_child": 5000}
}$json$::jsonb::text)
on conflict (key) do update set value = excluded.value;

-- 3b. Trigger harga memakai tarif resmi 8/12 jam dan dewasa/anak, bukan tarif tunggal.
create or replace function public.price_reservation_item()
 returns trigger language plpgsql security definer set search_path to 'public'
as $function$
declare
  v_rate numeric; v_code text; v_mult numeric := 1; v_period numeric; v_price numeric; v_days integer; v_extra numeric;
begin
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
    select f.rate, f.code into v_rate, v_code from public.facilities f where f.id = NEW.facility_id;
    if NEW.tab = 'MANASIK' then
      select greatest(1, r.pax_count) into v_mult from public.reservations r where r.id = NEW.reservation_id;
    end if;
  end if;
  if v_code is null then
    raise exception 'Unit reservasi tidak dikenal.';
  end if;
  v_extra := null;
  begin
    select case
      when NEW.tab = 'MANASIK' and coalesce(NEW.service_name, '') ilike '%anak%' then nullif(t.val ->> 'rate_child', '')::numeric
      when NEW.tab = 'MANASIK' then nullif(t.val ->> 'rate_adult', '')::numeric
      when NEW.tab in ('SERBAGUNA', 'AULA', 'RUANG_RAPAT') and coalesce(NEW.service_name, '') ilike '%12 jam%' then nullif(t.val ->> 'rate_12', '')::numeric
      when NEW.tab in ('SERBAGUNA', 'AULA', 'RUANG_RAPAT') then nullif(t.val ->> 'rate_8', '')::numeric
      else null
    end into v_extra
    from public.app_settings s, jsonb_each(s.value::jsonb) as t(code, val)
    where s.key = 'rates.facility' and t.code = v_code
    limit 1;
  exception when others then
    v_extra := null;
  end;
  if v_extra is not null then v_rate := v_extra; end if;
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

-- 4. Kamar: tipe, tempat tidur, kapasitas, dan tarif per kamar/bed sesuai lampiran.
with r as (
  select id, building_id, row_number() over (partition by building_id order by code) as rn
  from public.rooms
),
spec(building_code, rn, room_type, bed_type, capacity, rate, rate_unit) as (
  values
    ('GU', 1, 'Superior', '3 Single Bed', 3, 325000, 'kmr'),
    ('GU', 2, 'Superior', '2 Single Bed', 2, 300000, 'kmr'),
    ('GU', 3, 'Superior', 'Double Bed', 2, 300000, 'kmr'),
    ('A', 1, 'Standar', '4 Single Bed', 4, 300000, 'kmr'),
    ('A', 2, 'Standar', '4 Single Bed', 4, 300000, 'kmr'),
    ('A', 3, 'Standar', '4 Single Bed', 4, 300000, 'kmr'),
    ('A', 4, 'Standar', '3 Single Bed', 3, 275000, 'kmr'),
    ('A', 5, 'Standar', '3 Single Bed', 3, 275000, 'kmr'),
    ('A', 6, 'Standar', '3 Single Bed', 3, 275000, 'kmr'),
    ('B', 1, 'Standar', '4 Single Bed', 4, 300000, 'kmr'),
    ('B', 2, 'Standar', '4 Single Bed', 4, 300000, 'kmr'),
    ('B', 3, 'Standar', '4 Single Bed', 4, 300000, 'kmr'),
    ('B', 4, 'Standar', '4 Single Bed', 4, 300000, 'kmr'),
    ('B', 5, 'Standar', '4 Single Bed', 4, 300000, 'kmr'),
    ('B', 6, 'Standar', '4 Single Bed', 4, 300000, 'kmr'),
    ('B', 7, 'Standar', '4 Single Bed', 4, 300000, 'kmr'),
    ('B', 8, 'Standar', '4 Single Bed', 4, 300000, 'kmr'),
    ('C', 1, 'Standar', '6 Single Bed', 6, 350000, 'kmr'),
    ('C', 2, 'Standar', '6 Single Bed', 6, 350000, 'kmr'),
    ('C', 3, 'Standar', '6 Single Bed', 6, 350000, 'kmr'),
    ('C', 4, 'Standar', '6 Single Bed', 6, 350000, 'kmr'),
    ('C', 5, 'Standar', '6 Single Bed', 6, 350000, 'kmr'),
    ('C', 6, 'Standar', '6 Single Bed', 6, 350000, 'kmr'),
    ('D1', 1, 'Superior', '4 Single Bed', 4, 400000, 'kmr'),
    ('D1', 2, 'Superior', '4 Single Bed', 4, 400000, 'kmr'),
    ('D1', 3, 'Superior', 'Double Bed', 2, 300000, 'kmr'),
    ('D2', 1, 'Superior', 'Double Bed', 2, 300000, 'kmr'),
    ('D2', 2, 'Superior', 'Double Bed', 2, 300000, 'kmr'),
    ('D2', 3, 'Standar', '4 Single Bed', 4, 300000, 'kmr'),
    ('D3', 1, 'Superior', '4 Single Bed', 4, 400000, 'kmr'),
    ('D3', 2, 'Superior', '4 Single Bed', 4, 400000, 'kmr'),
    ('D3', 3, 'Superior', '3 Single Bed', 3, 325000, 'kmr'),
    ('D4', 1, 'Superior', '4 Single Bed', 4, 400000, 'kmr'),
    ('D4', 2, 'Superior', '4 Single Bed', 4, 400000, 'kmr'),
    ('D4', 3, 'Superior', 'Double Bed', 2, 300000, 'kmr'),
    ('D5', 1, 'Ekonomi', '8 Single Bed', 8, 55000, 'org'),
    ('D5', 2, 'Ekonomi', '8 Single Bed', 8, 55000, 'org'),
    ('D5', 3, 'Ekonomi', '8 Single Bed', 8, 55000, 'org'),
    ('E', 1, 'Superior', 'Double Bed', 2, 300000, 'kmr'),
    ('E', 2, 'Superior', 'Double Bed', 2, 300000, 'kmr'),
    ('E', 3, 'Standar', '4 Single Bed', 4, 300000, 'kmr'),
    ('E', 4, 'Standar', '4 Single Bed', 4, 300000, 'kmr'),
    ('G', 1, 'Ekonomi', '2 Single Bed', 2, 55000, 'org'),
    ('G', 2, 'Ekonomi', '3 Single Bed', 3, 55000, 'org'),
    ('G', 3, 'Ekonomi', '3 Single Bed', 3, 55000, 'org'),
    ('H', 1, 'Standar', '2 Single Bed', 2, 250000, 'kmr'),
    ('H', 2, 'Standar', '2 Single Bed', 2, 250000, 'kmr')
)
update public.rooms t
   set room_type = s.room_type,
       bed_type = s.bed_type,
       capacity = s.capacity,
       rate = s.rate,
       rate_unit = s.rate_unit
  from r
  join public.buildings b on b.id = r.building_id
  join spec s on s.building_code = b.code and s.rn = r.rn
 where t.id = r.id;

-- 5. Daftar tarif kamar mengikuti tipe kamar resmi.
delete from public.room_rates;
insert into public.room_rates (code, room_type, bed_type, category, rate, unit) values
  ('TK-01', 'Superior', '3 Single Bed', 'UMUM', 325000, 'kmr'),
  ('TK-02', 'Superior', '2 Single Bed', 'UMUM', 300000, 'kmr'),
  ('TK-03', 'Superior', 'Double Bed', 'UMUM', 300000, 'kmr'),
  ('TK-04', 'Superior', '4 Single Bed', 'UMUM', 400000, 'kmr'),
  ('TK-05', 'Standar', '4 Single Bed', 'UMUM', 300000, 'kmr'),
  ('TK-06', 'Standar', '3 Single Bed', 'UMUM', 275000, 'kmr'),
  ('TK-07', 'Standar', '2 Single Bed', 'UMUM', 250000, 'kmr'),
  ('TK-08', 'Standar', '6 Single Bed', 'UMUM', 350000, 'kmr'),
  ('TK-09', 'Ekonomi', '2 Single Bed', 'UMUM', 55000, 'org'),
  ('TK-10', 'Ekonomi', '3 Single Bed', 'UMUM', 55000, 'org'),
  ('TK-11', 'Ekonomi', '8 Single Bed', 'UMUM', 55000, 'org');

alter table public.facilities enable trigger guard_facility_status;
alter table public.rooms enable trigger guard_room_fields;

commit;
