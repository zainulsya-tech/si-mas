DO $migration$
DECLARE target_table text;
BEGIN
  FOR target_table IN SELECT tablename FROM pg_policies WHERE schemaname = 'public' AND policyname = 'require aal2 for administrators'
  LOOP
    EXECUTE format('DROP POLICY "require aal2 for administrators" ON public.%I', target_table);
  END LOOP;
END
$migration$;
COMMENT ON FUNCTION public.admin_session_has_aal2() IS 'DEPRECATED: mandatory administrator MFA disabled by owner; operational permission policies remain enforced';