-- Perbaiki nama ruang pertemuan sesuai Lampiran PMA No. 13 Tahun 2023 (Zona A):
-- baris 16 berbunyi "Ruang Pertemuan Gd. Utara Lantai 1", bukan "Gd. Utama".
-- Jalankan di SQL Editor Lovable. Aman dijalankan ulang.

begin;

alter table public.facilities disable trigger guard_facility_status;

-- 1. Gedung Utara.
insert into public.buildings (code, name, zone_id, kind, floors)
values ('UT', 'Gedung Utara', (select id from public.zones where code = 'Z4' limit 1), 'PERTEMUAN', 1)
on conflict (code) do update
set name = excluded.name,
    kind = excluded.kind,
    zone_id = coalesce(public.buildings.zone_id, excluded.zone_id),
    floors = greatest(public.buildings.floors, excluded.floors);

-- 2. Pindahkan ruang pertemuan dari Gedung Utama ke Gedung Utara.
update public.facilities f
   set code = 'RR-UT-L1',
       name = 'Ruang Pertemuan Gd. Utara Lantai 1',
       building_id = (select id from public.buildings where code = 'UT' limit 1),
       capacity = 50,
       rate = 500000,
       active = true
 where f.code in ('RR-GU-L1', 'RR-UT-L1');

-- 3. Ganti kunci kode tarif di pengaturan.
update public.app_settings
   set value = ((value::jsonb - 'RR-GU-L1') || jsonb_build_object('RR-UT-L1', value::jsonb -> 'RR-GU-L1'))::text
 where key = 'rates.facility'
   and value::jsonb ? 'RR-GU-L1';

-- 4. Samakan kode di baris reservasi lama bila ada.
update public.reservation_items
   set service_code = 'RR-UT-L1',
       service_name = replace(service_name, 'Gd. Utama', 'Gd. Utara')
 where service_code = 'RR-GU-L1';

alter table public.facilities enable trigger guard_facility_status;

commit;
