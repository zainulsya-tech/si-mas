ALTER TABLE public.reservations
  ADD COLUMN verify_code text NOT NULL
  DEFAULT upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));

COMMENT ON COLUMN public.reservations.verify_code IS
  'Kode acak yang dicetak pada invoice; wajib untuk pemeriksaan keaslian publik. Diisi oleh trigger.';

CREATE OR REPLACE FUNCTION public.stamp_reservation_verify_code()
RETURNS trigger LANGUAGE plpgsql SET search_path TO 'public'
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.verify_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 12));
  ELSE
    NEW.verify_code := OLD.verify_code;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS stamp_reservation_verify_code ON public.reservations;
CREATE TRIGGER stamp_reservation_verify_code BEFORE INSERT OR UPDATE ON public.reservations
  FOR EACH ROW EXECUTE FUNCTION public.stamp_reservation_verify_code();

CREATE OR REPLACE FUNCTION public.verify_document_with_code(_number text, _code text)
RETURNS TABLE(doc_kind text, doc_code text, guest_name text, amount numeric, doc_status text, doc_date date)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO 'public'
AS $$
  WITH k AS (
    SELECT upper(trim(coalesce(_number, ''))) AS num,
           upper(regexp_replace(coalesce(_code, ''), '[^A-Za-z0-9]', '', 'g')) AS code
  )
  SELECT 'INVOICE', r.code, r.guest_name, r.total, r.status, r.reserved_at
    FROM public.reservations r, k
   WHERE length(k.code) = 12 AND r.code = k.num AND r.verify_code = k.code
  UNION ALL
  SELECT 'KWITANSI', p.receipt_no, r.guest_name, p.amount, 'LUNAS', p.paid_at
    FROM public.payments p JOIN public.reservations r ON r.id = p.reservation_id, k
   WHERE length(k.code) = 12 AND p.receipt_no = k.num AND r.verify_code = k.code
$$;

REVOKE ALL ON FUNCTION public.verify_document_with_code(text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.verify_document_with_code(text, text) TO anon, authenticated, service_role;

-- Pemeriksaan lama (hanya nomor dokumen) dimatikan.
CREATE OR REPLACE FUNCTION public.verify_document(_code text)
RETURNS TABLE(doc_kind text, doc_code text, guest_name text, amount numeric, doc_status text, doc_date date)
LANGUAGE sql STABLE SET search_path TO 'public'
AS $$
  SELECT NULL::text, NULL::text, NULL::text, NULL::numeric, NULL::text, NULL::date WHERE false
$$;
REVOKE ALL ON FUNCTION public.verify_document(text) FROM PUBLIC, anon, authenticated;
COMMENT ON FUNCTION public.verify_document(text) IS 'DEPRECATED: replaced by verify_document_with_code';