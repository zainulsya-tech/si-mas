CREATE TABLE public.public_areas (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.public_areas TO authenticated;
GRANT ALL ON public.public_areas TO service_role;
ALTER TABLE public.public_areas ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read public areas" ON public.public_areas FOR SELECT TO authenticated USING (public.has_permission('master.view'));
CREATE POLICY "create public areas" ON public.public_areas FOR INSERT TO authenticated WITH CHECK (public.has_permission('master.edit'));
CREATE POLICY "edit public areas" ON public.public_areas FOR UPDATE TO authenticated USING (public.has_permission('master.edit')) WITH CHECK (public.has_permission('master.edit'));
CREATE POLICY "delete public areas" ON public.public_areas FOR DELETE TO authenticated USING (public.has_permission('master.delete'));

CREATE TABLE public.daily_cleaning_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  task_date date NOT NULL,
  task_type text NOT NULL CHECK (task_type IN ('TERISI','KOSONG','FASILITAS','AREA')),
  source_id uuid,
  unit_code text NOT NULL,
  building_code text,
  status text NOT NULL DEFAULT 'BELUM' CHECK (status IN ('BELUM','SELESAI','DILEWATI')),
  skip_reason text,
  notes text,
  completed_by uuid,
  completed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (task_date, task_type, unit_code)
);
CREATE INDEX daily_cleaning_tasks_date_building_idx ON public.daily_cleaning_tasks (task_date, building_code);
CREATE INDEX daily_cleaning_tasks_completed_by_idx ON public.daily_cleaning_tasks (completed_by, task_date DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.daily_cleaning_tasks TO authenticated;
GRANT ALL ON public.daily_cleaning_tasks TO service_role;
ALTER TABLE public.daily_cleaning_tasks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read daily cleaning tasks" ON public.daily_cleaning_tasks FOR SELECT TO authenticated USING (public.has_permission('hk.view'));
CREATE POLICY "create daily cleaning tasks" ON public.daily_cleaning_tasks FOR INSERT TO authenticated WITH CHECK (public.has_permission('hk.clean'));
CREATE POLICY "edit daily cleaning tasks" ON public.daily_cleaning_tasks FOR UPDATE TO authenticated USING (public.has_permission('hk.clean')) WITH CHECK (public.has_permission('hk.clean'));
CREATE POLICY "delete daily cleaning tasks" ON public.daily_cleaning_tasks FOR DELETE TO authenticated USING (public.has_permission('hk.clean'));

CREATE OR REPLACE FUNCTION public.admin_session_has_aal2()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $fn$
  SELECT NOT EXISTS (
    SELECT 1
    FROM public.user_roles r
    WHERE r.user_id = (SELECT auth.uid())
      AND r.role IN ('SUPER_ADMIN'::public.app_role, 'ADMIN'::public.app_role)
  ) OR (SELECT auth.jwt() ->> 'aal') = 'aal2'
$fn$;
REVOKE EXECUTE ON FUNCTION public.admin_session_has_aal2() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_session_has_aal2() TO authenticated, service_role;

DO $fn$
DECLARE
  target_table text;
BEGIN
  FOREACH target_table IN ARRAY ARRAY[
    'profiles','user_roles','role_permissions','zones','buildings','rooms','facilities',
    'room_rates','service_packages','period_rates','item_units','reservations',
    'reservation_items','payments','clearances','maintenance_tickets','inventory_items',
    'notes','chat_messages','audit_logs','app_settings','user_sessions','account_requests',
    'public_areas','daily_cleaning_tasks'
  ] LOOP
    EXECUTE format('CREATE POLICY "require aal2 for administrators" ON public.%I AS RESTRICTIVE FOR ALL TO authenticated USING ((SELECT public.admin_session_has_aal2())) WITH CHECK ((SELECT public.admin_session_has_aal2()))', target_table);
  END LOOP;
END
$fn$;