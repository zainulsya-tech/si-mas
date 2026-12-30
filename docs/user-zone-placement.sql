-- Penempatan zona untuk pengguna (Manager Zona membawahi satu zona berisi beberapa gedung).
-- Jalankan di Lovable: More -> Database -> Manage -> SQL editor. Jangan pakai BEGIN/COMMIT.

ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS zone_code text;
