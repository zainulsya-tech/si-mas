-- Daftar periksa kebersihan kini dapat diubah di Master Data (menu "Daftar Periksa Kebersihan").
-- Sebelumnya fungsi guard_daily_cleaning_task mewajibkan 5 langkah tetap untuk tugas "Kamar terisi".
-- Ganti fungsi itu agar cukup mewajibkan daftar periksa terisi (tidak kosong) saat tugas selesai.
-- Jalankan di Lovable: More -> Database -> Manage -> SQL editor. Jangan pakai BEGIN/COMMIT.

CREATE OR REPLACE FUNCTION public.guard_daily_cleaning_task() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $fn$
DECLARE step text;
BEGIN
 IF auth.uid() IS NULL THEN RETURN NEW; END IF;
 IF NEW.task_date <> (now() AT TIME ZONE 'Asia/Jakarta')::date THEN RAISE EXCEPTION 'Riwayat pembersihan hanya dapat dilihat'; END IF;
 IF TG_OP = 'UPDATE' AND ROW(NEW.task_date,NEW.task_type,NEW.source_id,NEW.unit_code,NEW.building_code) IS DISTINCT FROM ROW(OLD.task_date,OLD.task_type,OLD.source_id,OLD.unit_code,OLD.building_code) THEN RAISE EXCEPTION 'Identitas tugas tidak dapat diubah'; END IF;
 IF NEW.status = 'DILEWATI' AND (NEW.skip_reason IS NULL OR NEW.skip_reason NOT IN ('DND','TOLAK','AKSES','RUSAK','LAINNYA') OR (NEW.skip_reason='LAINNYA' AND COALESCE(trim(NEW.notes),'')='')) THEN RAISE EXCEPTION 'Alasan melewati wajib diisi'; END IF;
 IF cardinality(NEW.photo_paths)>4 THEN RAISE EXCEPTION 'Maksimal empat foto'; END IF;
 FOREACH step IN ARRAY NEW.photo_paths LOOP
  IF step NOT LIKE auth.uid()::text || '/%' AND (TG_OP = 'INSERT' OR NOT step = ANY(OLD.photo_paths)) THEN RAISE EXCEPTION 'Foto harus milik petugas'; END IF;
 END LOOP;
 IF NEW.status='SELESAI' AND NEW.task_type='TERISI' THEN
  IF NEW.checklist IS NULL OR NEW.checklist = '{}'::jsonb THEN RAISE EXCEPTION 'Checklist kamar terisi harus diisi'; END IF;
 END IF;
 IF NEW.status <> 'BELUM' THEN NEW.completed_by := auth.uid(); NEW.completed_at := now();
 ELSE NEW.completed_by := NULL; NEW.completed_at := NULL; END IF;
 RETURN NEW;
END $fn$;
