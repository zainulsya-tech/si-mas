ALTER TABLE public.daily_cleaning_tasks ADD COLUMN checklist jsonb NOT NULL DEFAULT '{}'::jsonb, ADD COLUMN photo_paths text[] NOT NULL DEFAULT '{}'::text[];
ALTER POLICY "read public areas" ON public.public_areas USING ((SELECT public.has_permission('master.view')) OR (SELECT public.has_permission('hk.view')) OR (SELECT public.has_permission('hk.clean')));
ALTER POLICY "read daily cleaning tasks" ON public.daily_cleaning_tasks USING ((SELECT public.has_permission('hk.view')) OR (SELECT public.has_permission('hk.clean')) OR (SELECT public.has_permission('report.ops')));
CREATE OR REPLACE FUNCTION public.guard_daily_cleaning_task() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $fn$
DECLARE expected text[]; step text;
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
  expected := ARRAY['Rapikan tempat tidur','Buang sampah & ganti kantong','Bersihkan kamar mandi & toilet','Sapu & pel lantai','Isi ulang air minum / amenities'];
  FOREACH step IN ARRAY expected LOOP IF NEW.checklist->step IS DISTINCT FROM 'true'::jsonb THEN RAISE EXCEPTION 'Checklist kamar terisi harus lengkap'; END IF; END LOOP;
 END IF;
 IF NEW.status <> 'BELUM' THEN NEW.completed_by := auth.uid(); NEW.completed_at := now();
 ELSE NEW.completed_by := NULL; NEW.completed_at := NULL; END IF;
 RETURN NEW;
END $fn$;
CREATE TRIGGER guard_daily_cleaning_task BEFORE INSERT OR UPDATE ON public.daily_cleaning_tasks FOR EACH ROW EXECUTE FUNCTION public.guard_daily_cleaning_task();
CREATE FUNCTION public.prepare_daily_cleaning() RETURNS integer LANGUAGE plpgsql SECURITY INVOKER SET search_path=public AS $fn$
DECLARE d date := (now() AT TIME ZONE 'Asia/Jakarta')::date; added integer;
BEGIN
 IF NOT public.has_permission('hk.clean') THEN RAISE EXCEPTION 'Tidak memiliki izin pembersihan'; END IF;
 WITH sources AS (
 SELECT r.id AS source_id, r.code AS unit_code, b.code AS building_code, CASE WHEN r.status='OCCUPIED' THEN 'TERISI' ELSE 'KOSONG' END AS task_type FROM public.rooms r JOIN public.buildings b ON b.id=r.building_id WHERE r.status NOT IN ('MAINTENANCE','CLOSED')
 UNION ALL SELECT f.id, f.code, b.code, 'FASILITAS' FROM public.facilities f LEFT JOIN public.buildings b ON b.id=f.building_id WHERE f.active
 UNION ALL SELECT a.id, b.code || ' · ' || a.name, b.code, 'AREA' FROM public.public_areas a CROSS JOIN public.buildings b WHERE a.active
 ), ins AS (
 INSERT INTO public.daily_cleaning_tasks(task_date,task_type,source_id,unit_code,building_code) SELECT d,s.task_type,s.source_id,s.unit_code,s.building_code FROM sources s WHERE NOT EXISTS (SELECT 1 FROM public.daily_cleaning_tasks t WHERE t.task_date=d AND t.source_id=s.source_id AND t.building_code IS NOT DISTINCT FROM s.building_code) ON CONFLICT DO NOTHING RETURNING id
 ) SELECT count(*) INTO added FROM ins;
 RETURN added;
END $fn$;
REVOKE EXECUTE ON FUNCTION public.prepare_daily_cleaning() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.prepare_daily_cleaning() TO authenticated;
COMMENT ON FUNCTION public.prepare_daily_cleaning() IS 'Creates today tasks only when an authorized cleaner requests it; never overwrites completion history';