-- Perbarui label dan harga kamar pada baris reservasi lama
-- agar sama dengan master kamar terbaru (Zona A, PMA No. 13 Tahun 2023).
-- Jalankan di SQL Editor Lovable. Skrip ini aman dijalankan ulang.
-- Jumlah malam tidak diubah. Subtotal dan total reservasi dihitung ulang oleh trigger database.

begin;

-- 1. Lihat baris yang label atau harganya masih berbeda dari master kamar.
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

commit;
