# Usulan Status Fasilitas

Dokumen ini adalah usulan, belum diterapkan. Semua perubahan skema harus diminta lewat Lovable.

## 1. Daftar status

Kode status sama dengan kamar, supaya label dan tampilan bisa dipakai bersama. Bedanya: fasilitas tidak punya status `WAITING_QC` karena tidak ada alur QC kamar.

| Kode | Label | Arti |
| --- | --- | --- |
| `READY` | Siap Pakai | Boleh dipesan. Nilai awal untuk semua fasilitas. |
| `DIRTY` | Menunggu Dibersihkan | Baru selesai dipakai, perlu dibersihkan. |
| `CLEANING` | Sedang Dibersihkan | Petugas sedang membersihkan. |
| `MAINTENANCE` | Perbaikan | Ada kerusakan, belum boleh dipesan. |
| `CLOSED` | Ditutup | Tidak dipakai untuk sementara. Tidak boleh dipesan. |

Status `active` yang sudah ada tetap dipakai sebagai tanda tampil/tidak tampil di master data. `active = false` berarti fasilitas tidak muncul di pemilih reservasi dan tidak dibuatkan tugas pembersihan harian.

Unit boleh dipesan hanya jika status `READY` dan tanggalnya tidak bentrok dengan reservasi lain.

## 2. Perubahan skema (minta ke Lovable)

```sql
-- 1. Kolom status
ALTER TABLE public.facilities
  ADD COLUMN status text NOT NULL DEFAULT 'READY'
  CHECK (status IN ('READY','DIRTY','CLEANING','MAINTENANCE','CLOSED'));

CREATE INDEX facilities_status_idx ON public.facilities (status);

-- 2. Izin ubah: admin (master.edit) plus petugas yang mengubah status
DROP POLICY IF EXISTS "admin update" ON public.facilities;
CREATE POLICY "admin update" ON public.facilities FOR UPDATE TO authenticated
  USING (
    public.has_permission('master.edit')
    OR public.has_permission('hk.clean')
    OR public.has_permission('maint.work')
  )
  WITH CHECK (
    public.has_permission('master.edit')
    OR public.has_permission('hk.clean')
    OR public.has_permission('maint.work')
  );

-- 3. Penjaga: selain master.edit hanya boleh mengubah kolom status
CREATE OR REPLACE FUNCTION public.guard_facility_status() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $fn$
BEGIN
  IF auth.role() = 'authenticated' AND NOT public.has_permission('master.edit') THEN
    IF (NEW.code, NEW.name, NEW.kind, NEW.building_id, NEW.capacity, NEW.rate, NEW.active)
       IS DISTINCT FROM
       (OLD.code, OLD.name, OLD.kind, OLD.building_id, OLD.capacity, OLD.rate, OLD.active) THEN
      RAISE EXCEPTION 'Hanya status fasilitas yang dapat diubah.';
    END IF;
    IF public.has_permission('hk.clean') AND NEW.status NOT IN ('READY','DIRTY','CLEANING') THEN
      RAISE EXCEPTION 'Petugas kebersihan hanya dapat mengubah status siap, menunggu dibersihkan, atau sedang dibersihkan.';
    END IF;
    IF public.has_permission('maint.work')
       AND NOT public.has_permission('hk.clean')
       AND NEW.status NOT IN ('MAINTENANCE','READY') THEN
      RAISE EXCEPTION 'Teknisi hanya dapat mengubah status perbaikan atau siap.';
    END IF;
  END IF;
  RETURN NEW;
END $fn$;

CREATE TRIGGER guard_facility_status
  BEFORE UPDATE ON public.facilities
  FOR EACH ROW EXECUTE FUNCTION public.guard_facility_status();

-- 4. Tugas pembersihan harian: lewati fasilitas yang ditutup atau diperbaiki
CREATE OR REPLACE FUNCTION public.prepare_daily_cleaning() RETURNS integer
LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $fn$
DECLARE d date := (now() AT TIME ZONE 'Asia/Jakarta')::date; added integer;
BEGIN
  IF NOT public.has_permission('hk.clean') THEN
    RAISE EXCEPTION 'Tidak memiliki izin pembersihan';
  END IF;
  WITH sources AS (
    SELECT r.id AS source_id, r.code AS unit_code, b.code AS building_code,
           CASE WHEN r.status='OCCUPIED' THEN 'TERISI' ELSE 'KOSONG' END AS task_type
      FROM public.rooms r JOIN public.buildings b ON b.id=r.building_id
     WHERE r.status NOT IN ('MAINTENANCE','CLOSED')
    UNION ALL
    SELECT f.id, f.code, b.code, 'FASILITAS'
      FROM public.facilities f LEFT JOIN public.buildings b ON b.id=f.building_id
     WHERE f.active AND f.status NOT IN ('MAINTENANCE','CLOSED')
    UNION ALL
    SELECT a.id, b.code || ' · ' || a.name, b.code, 'AREA'
      FROM public.public_areas a CROSS JOIN public.buildings b WHERE a.active
  ), ins AS (
    INSERT INTO public.daily_cleaning_tasks(task_date,task_type,source_id,unit_code,building_code)
    SELECT d,s.task_type,s.source_id,s.unit_code,s.building_code FROM sources s
     WHERE NOT EXISTS (
       SELECT 1 FROM public.daily_cleaning_tasks t
        WHERE t.task_date=d AND t.source_id=s.source_id
          AND t.building_code IS NOT DISTINCT FROM s.building_code)
    ON CONFLICT DO NOTHING RETURNING id
  )
  SELECT count(*) INTO added FROM ins;
  RETURN added;
END $fn$;
REVOKE EXECUTE ON FUNCTION public.prepare_daily_cleaning() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prepare_daily_cleaning() TO authenticated;
```

## 3. Isi pesan untuk Lovable

> Tambahkan kolom `status` (text, default `READY`, pilihan `READY`, `DIRTY`, `CLEANING`, `MAINTENANCE`, `CLOSED`) ke tabel `facilities`, beserta indeksnya. Perbarui policy update `facilities` agar `master.edit`, `hk.clean`, dan `maint.work` boleh mengubah data. Tambahkan trigger `guard_facility_status` supaya selain `master.edit` hanya kolom `status` yang bisa diubah, dengan batas status per izin (`hk.clean`: `READY`/`DIRTY`/`CLEANING`; `maint.work`: `MAINTENANCE`/`READY`). Perbarui `prepare_daily_cleaning` agar fasilitas berstatus `MAINTENANCE` atau `CLOSED` tidak dibuatkan tugas, sama seperti kamar.` Pakai SQL di bagian 2 dokumen ini.

## 4. Perubahan aplikasi setelah migrasi terpasang

1. `src/lib/sim.ts`: tambah `FACILITY_STATUS` (kode dan label di bagian 1) dan status awal `READY`.
2. `src/components/sim/master-data.tsx`: tabel fasilitas menampilkan kolom Status, form tambah/ubah punya pilihan Status, dan filter Status.
3. `src/components/sim/reservations.tsx`: fasilitas berstatus `MAINTENANCE` atau `CLOSED` tidak dianggap tersedia, tidak bisa dicentang, dan ditandai di kartu unit. Label kartu memakai `FACILITY_STATUS`, misalnya "Siap Pakai".
4. `src/components/sim/unit-picker.tsx`: tanggal terpakai atau status tidak siap ditampilkan untuk fasilitas.
5. `src/components/sim/operations.tsx`: tiket pemeliharaan untuk unit fasilitas (kode unit cocok dengan kode fasilitas) mengubah status fasilitas menjadi `DIRTY` saat tiket selesai atau QC lolos, sama seperti kamar. Saat tiket dibuat, status menjadi `MAINTENANCE`.
6. `src/components/sim/kebersihan.tsx`: tugas pembersihan fasilitas yang selesai mengubah status fasilitas menjadi `READY`.
7. `src/components/sim/operations.tsx` dan `reports.tsx`: status fasilitas dipakai di laporan operasional.

## 5. Catatan

- Fasilitas tidak punya status `WAITING_QC`. Jika QC untuk fasilitas dibutuhkan, tambahkan nanti.
- Data lama otomatis berstatus `READY`.
- Semua perubahan skema tetap lewat Lovable. Repo ini tidak menambah file migrasi.
- **Addendum izin:** `docs/facility-status-addendum.sql` memperluas izin ubah status fasilitas ke `qc.inspect` (MAINTENANCE, DIRTY) dan `maint.report` (MAINTENANCE). Pasang lewat Lovable supaya Lolos QC dan tiket baru dari pelapor bisa mengubah status fasilitas.
  Pesan untuk Lovable: *Perbarui policy update `facilities` dan fungsi `guard_facility_status` sesuai `docs/facility-status-addendum.sql` agar `qc.inspect` dan `maint.report` boleh mengubah status fasilitas.*
