-- Addendum izin status fasilitas.
-- Jalankan lewat Lovable setelah migrasi status fasilitas terpasang.
-- Tujuan: petugas QC (qc.inspect) dan pelapor tiket (maint.report) juga bisa mengubah status fasilitas.
-- Tanpa ini, "Lolos QC" dan tiket baru dari pelapor gagal memperbarui status fasilitas.

-- 1. Izin ubah: tambah qc.inspect dan maint.report.
DROP POLICY IF EXISTS "admin update" ON public.facilities;
CREATE POLICY "admin update" ON public.facilities FOR UPDATE TO authenticated
  USING (
    public.has_permission('master.edit')
    OR public.has_permission('hk.clean')
    OR public.has_permission('maint.work')
    OR public.has_permission('qc.inspect')
    OR public.has_permission('maint.report')
  )
  WITH CHECK (
    public.has_permission('master.edit')
    OR public.has_permission('hk.clean')
    OR public.has_permission('maint.work')
    OR public.has_permission('qc.inspect')
    OR public.has_permission('maint.report')
  );

-- 2. Penjaga: selain master.edit hanya boleh mengubah kolom status,
--    dan status tujuan harus sesuai izin yang dimiliki.
CREATE OR REPLACE FUNCTION public.guard_facility_status() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $fn$
BEGIN
  IF auth.role() <> 'authenticated' OR public.has_permission('master.edit') THEN
    RETURN NEW;
  END IF;

  IF (NEW.code, NEW.name, NEW.kind, NEW.building_id, NEW.capacity, NEW.rate, NEW.active)
     IS DISTINCT FROM
     (OLD.code, OLD.name, OLD.kind, OLD.building_id, OLD.capacity, OLD.rate, OLD.active) THEN
    RAISE EXCEPTION 'Hanya status fasilitas yang dapat diubah.';
  END IF;

  IF NEW.status IS NOT DISTINCT FROM OLD.status THEN
    RETURN NEW;
  END IF;

  IF NOT (
    (public.has_permission('hk.clean') AND NEW.status IN ('READY', 'DIRTY', 'CLEANING'))
    OR (public.has_permission('maint.work') AND NEW.status IN ('MAINTENANCE', 'READY'))
    OR (public.has_permission('qc.inspect') AND NEW.status IN ('MAINTENANCE', 'DIRTY'))
    OR (public.has_permission('maint.report') AND NEW.status = 'MAINTENANCE')
  ) THEN
    RAISE EXCEPTION 'Anda tidak berhak mengubah status fasilitas menjadi %.', NEW.status;
  END IF;

  RETURN NEW;
END $fn$;

-- Trigger sudah dibuat di migrasi status fasilitas; fungsi baru otomatis dipakai.
