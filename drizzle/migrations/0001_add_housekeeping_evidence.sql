ALTER TABLE public.rooms ADD COLUMN cleaning_checklist TEXT, ADD COLUMN cleaning_photo_path TEXT;

CREATE POLICY "staff read housekeeping photos" ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'housekeeping-photos');
CREATE POLICY "staff upload housekeeping photos" ON storage.objects FOR INSERT TO authenticated WITH CHECK (bucket_id = 'housekeeping-photos');