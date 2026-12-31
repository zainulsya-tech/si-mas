-- Perbarui label kamar (kode tarif dan nama) pada baris reservasi lama
-- agar sama dengan master kamar terbaru (Zona A, PMA No. 13 Tahun 2023).
-- Jalankan di SQL Editor Lovable. Skrip ini aman dijalankan ulang.
-- Harga, jumlah malam, dan total reservasi tidak diubah.

begin;

-- 1. Lihat baris yang labelnya masih berbeda dari master kamar.
select r.code as reservasi, i.unit_code as kamar, i.service_code as kode_lama,
       i.service_name as label_lama, rr.code as kode_baru,
       m.room_type || ' · ' || m.bed_type as label_baru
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
        or i.service_code is distinct from rr.code)
 order by r.code, i.unit_code;

-- 2. Samakan label dengan master kamar. Kode tarif diambil dari room_rates
--    kategori UMUM dengan tipe kamar dan tipe tempat tidur yang sama.
update public.reservation_items i
   set service_name = m.room_type || ' · ' || m.bed_type,
       service_code = coalesce((
         select rr.code from public.room_rates rr
          where rr.room_type = m.room_type and rr.bed_type = m.bed_type
            and rr.category = 'UMUM'
          order by rr.code limit 1
       ), i.service_code)
  from public.rooms m
 where i.room_id = m.id
   and i.tab = 'KAMAR'
   and (i.service_name is distinct from m.room_type || ' · ' || m.bed_type
        or i.service_code is distinct from (
          select rr.code from public.room_rates rr
           where rr.room_type = m.room_type and rr.bed_type = m.bed_type
             and rr.category = 'UMUM'
           order by rr.code limit 1
        ));

commit;
