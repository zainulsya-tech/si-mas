CREATE OR REPLACE FUNCTION public.login_identity(_identifier TEXT)
RETURNS TEXT
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT lower(p.username) || '@sim-asrama-haji.local'
  FROM public.profiles p
  WHERE p.active = TRUE
    AND (lower(p.username) = lower(trim(_identifier)) OR p.nip = trim(_identifier))
  LIMIT 1;
$$;
REVOKE EXECUTE ON FUNCTION public.login_identity(TEXT) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.login_identity(TEXT) TO anon, authenticated, service_role;