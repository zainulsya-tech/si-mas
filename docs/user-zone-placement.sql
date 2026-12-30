-- Penempatan zona untuk pengguna (Manager Zona membawahi satu zona berisi beberapa gedung).
-- Jalankan di Lovable: More -> Database -> Manage -> SQL editor. Jangan pakai BEGIN/COMMIT.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS zone_code text;

-- Kunci zona dan gedung di profil mandiri. Hanya pengelolaan pengguna yang boleh mengubahnya.
CREATE OR REPLACE FUNCTION public.guard_own_profile() RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $fn$
BEGIN
 IF auth.role() = 'authenticated' AND (
   NEW.id IS DISTINCT FROM OLD.id
   OR NEW.username IS DISTINCT FROM OLD.username
   OR NEW.active IS DISTINCT FROM OLD.active
   OR NEW.building_code IS DISTINCT FROM OLD.building_code
   OR NEW.zone_code IS DISTINCT FROM OLD.zone_code
 ) THEN RAISE EXCEPTION 'Identitas dan penempatan akun hanya dapat diubah melalui pengelolaan pengguna.'; END IF;
 RETURN NEW;
END $fn$;
