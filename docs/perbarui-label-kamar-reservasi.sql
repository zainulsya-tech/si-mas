-- Perbarui data reservasi lama agar sama dengan master kamar dan fasilitas terbaru
-- (Zona A, PMA No. 13 Tahun 2023).
-- Jalankan di SQL Editor Lovable. Skrip ini aman dijalankan ulang.
-- Jumlah malam tidak diubah. Subtotal dan total reservasi dihitung ulang oleh trigger database.

begin;

-- 1. Pratinjau: baris KAMAR yang label atau harganya masih berbeda dari master kamar.
--    Harga master = rooms.rate, dikali rooms.capacity bila tarif satuan 'org'.
select r.code as reservasi, i.unit_code as kamar, i.service_code as kode_lama,
       i.service_name as label_lama, rr.code as kode_baru,
       m.room_type || ' · ' || m.bed_type as label_baru,
       i.price as harga_lama,
       m.rate * case when m.rate_unit = 'org' then m.capacity else 1 end as harga_baru
  from public.reservation_items i
  join public.reservations r on r.id = i.reservation_id
  join public.rooms m on m.id = i.room_id
  left join lateral (
    select x.code from public.room_rates x
     where x.room_type = m.room_type and x.bed_type = m.bed_type
       and x.category = 'UMUM'
     order by x.code limit 1
  ) rr on true
 where i.tab = 'KAMAR'
   and (i.service_name is distinct from m.room_type || ' · ' || m.bed_type
        or i.service_code is distinct from rr.code
        or i.price is distinct from m.rate * case when m.rate_unit = 'org' then m.capacity else 1 end)
 order by r.code, i.unit_code;

-- 2. Samakan label dengan master kamar. Kode tarif diambil dari room_rates
--    kategori UMUM dengan tipe kamar dan tipe tempat tidur yang sama.
--    Harga mengikuti tarif master kamar, lalu total baris = harga x jumlah malam.
update public.reservation_items i
   set service_name = m.room_type || ' · ' || m.bed_type,
       service_code = coalesce((
         select rr.code from public.room_rates rr
          where rr.room_type = m.room_type and rr.bed_type = m.bed_type
            and rr.category = 'UMUM'
          order by rr.code limit 1
       ), i.service_code),
       price = m.rate * case when m.rate_unit = 'org' then m.capacity else 1 end,
       total = m.rate * case when m.rate_unit = 'org' then m.capacity else 1 end * i.nights
  from public.rooms m
 where i.room_id = m.id
   and i.tab = 'KAMAR'
   and (i.service_name is distinct from m.room_type || ' · ' || m.bed_type
        or i.service_code is distinct from (
          select rr.code from public.room_rates rr
           where rr.room_type = m.room_type and rr.bed_type = m.bed_type
             and rr.category = 'UMUM'
           order by rr.code limit 1
        )
        or i.price is distinct from m.rate * case when m.rate_unit = 'org' then m.capacity else 1 end
        or i.total is distinct from m.rate * case when m.rate_unit = 'org' then m.capacity else 1 end * i.nights);

-- 3. Data contoh RSV-CONTOH-02: baris ruang rapat memakai fasilitas lama RR-BA1
--    yang sudah tidak resmi dan dinonaktifkan. Pindahkan ke ruang pertemuan resmi
--    terdekat yang cukup untuk 25 orang: RR-SG2-L1-102 (kapasitas 40, 8 jam Rp 400.000).
--    Label mengikuti format aplikasi: "<nama fasilitas> · 8 jam".
--    Tarif diambil dari app_settings 'rates.facility' (rate_8), lalu facilities.rate.
update public.reservation_items i
   set facility_id = f.id,
       building_code = b.code,
       unit_code = f.code,
       service_code = f.code,
       service_name = f.name || ' · 8 jam',
       price = coalesce((
         select nullif(s.value::jsonb -> f.code ->> 'rate_8', '')::numeric
           from public.app_settings s
          where s.key = 'rates.facility'
          limit 1
       ), f.rate),
       total = coalesce((
         select nullif(s.value::jsonb -> f.code ->> 'rate_8', '')::numeric
           from public.app_settings s
          where s.key = 'rates.facility'
          limit 1
       ), f.rate) * i.nights
  from public.reservations r, public.facilities f
  join public.buildings b on b.id = f.building_id
 where r.id = i.reservation_id
   and r.code = 'RSV-CONTOH-02'
   and i.tab = 'RUANG_RAPAT'
   and f.code = 'RR-SG2-L1-102'
   and (i.facility_id is distinct from f.id
        or i.service_name is distinct from f.name || ' · 8 jam'
        or i.price is distinct from coalesce((
             select nullif(s.value::jsonb -> f.code ->> 'rate_8', '')::numeric
               from public.app_settings s
              where s.key = 'rates.facility'
              limit 1
           ), f.rate)
        or i.total is distinct from coalesce((
             select nullif(s.value::jsonb -> f.code ->> 'rate_8', '')::numeric
               from public.app_settings s
              where s.key = 'rates.facility'
              limit 1
           ), f.rate) * i.nights);

-- 4. Tampilkan data contoh setelah perbaikan.
select r.code as reservasi, i.tab, i.unit_code, i.service_code, i.service_name,
       i.price, i.nights, i.total
  from public.reservation_items i
  join public.reservations r on r.id = i.reservation_id
 where r.code in ('RSV-CONTOH-01', 'RSV-CONTOH-02')
 order by r.code, i.tab, i.unit_code;

commit;
