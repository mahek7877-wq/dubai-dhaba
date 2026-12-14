-- Dubai Dhaba — PostgreSQL / Supabase schema
-- The app creates `app_state` automatically on first request, but you can run this file yourself
-- (Supabase: SQL Editor → paste → Run). The reporting views are optional and read-only.

CREATE TABLE IF NOT EXISTS app_state (
  id          SMALLINT PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  data        JSONB    NOT NULL,
  updated_at  BIGINT   NOT NULL
);

-- ---------- Optional reporting views (for Metabase / Supabase dashboards / SQL exports) ----------

CREATE OR REPLACE VIEW v_orders AS
SELECT
  o->>'id'                                         AS order_id,
  o->>'tableId'                                    AS table_id,
  o->>'sessionId'                                  AS session_id,
  o->>'status'                                     AS status,
  (o->>'etaMinutes')::int                          AS eta_minutes,
  to_timestamp((o->>'createdAt')::bigint / 1000.0) AS created_at,
  to_timestamp(NULLIF(o->>'readyAt','')::bigint / 1000.0)  AS ready_at,
  to_timestamp(NULLIF(o->>'servedAt','')::bigint / 1000.0) AS served_at
FROM app_state, jsonb_array_elements(data->'orders') AS o;

CREATE OR REPLACE VIEW v_order_lines AS
SELECT
  o->>'id'                                         AS order_id,
  o->>'tableId'                                    AS table_id,
  to_timestamp((o->>'createdAt')::bigint / 1000.0) AS created_at,
  l->>'itemId'                                     AS item_id,
  l->>'name'                                       AS item_name,
  l->>'variantName'                                AS variant,
  (l->>'qty')::int                                 AS qty,
  (l->>'unitPrice')::numeric                       AS unit_price,
  (l->>'qty')::int * (l->>'unitPrice')::numeric    AS line_total,
  l->>'spice'                                      AS spice,
  l->>'note'                                       AS note
FROM app_state,
     jsonb_array_elements(data->'orders') AS o,
     jsonb_array_elements(o->'lines') AS l;

CREATE OR REPLACE VIEW v_sessions AS
SELECT
  s->>'id'                                         AS session_id,
  s->>'tableId'                                    AS table_id,
  s->>'status'                                     AS status,
  s->>'paymentMode'                                AS payment_mode,
  s->>'paymentStatus'                              AS payment_status,
  s->>'paymentRef'                                 AS payment_ref,
  (s->>'amountPaid')::numeric                      AS amount_paid,
  to_timestamp((s->>'openedAt')::bigint / 1000.0)  AS opened_at,
  to_timestamp(NULLIF(s->>'paidAt','')::bigint / 1000.0) AS paid_at
FROM app_state, jsonb_array_elements(data->'sessions') AS s;

CREATE OR REPLACE VIEW v_daily_sales AS
SELECT
  (created_at AT TIME ZONE 'Asia/Kolkata')::date AS day,
  COUNT(DISTINCT order_id)                       AS orders,
  SUM(qty)                                       AS items,
  SUM(line_total)                                AS net_sales
FROM v_order_lines
GROUP BY 1
ORDER BY 1 DESC;

-- ---------- Supabase access functions (used by the app with the publishable/anon key) ----------
-- The table has RLS enabled and NO policies, so it can only be read/written through these functions.
ALTER TABLE public.app_state ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.dd_get_state()
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT data FROM public.app_state WHERE id = 1;
$$;

CREATE OR REPLACE FUNCTION public.dd_save_state(new_state jsonb, expected_updated_at bigint)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE n int;
BEGIN
  IF new_state IS NULL OR (new_state->>'updatedAt') IS NULL OR jsonb_typeof(new_state->'menu') <> 'array' THEN
    RAISE EXCEPTION 'invalid_state';
  END IF;
  IF expected_updated_at IS NULL THEN
    INSERT INTO public.app_state (id, data, updated_at) VALUES (1, new_state, (new_state->>'updatedAt')::bigint)
    ON CONFLICT (id) DO NOTHING;
  ELSE
    UPDATE public.app_state SET data = new_state, updated_at = (new_state->>'updatedAt')::bigint
     WHERE id = 1 AND updated_at = expected_updated_at;
  END IF;
  GET DIAGNOSTICS n = ROW_COUNT;
  IF n = 1 THEN RETURN jsonb_build_object('ok', true); END IF;
  RETURN jsonb_build_object('ok', false, 'state', (SELECT data FROM public.app_state WHERE id = 1));
END;
$$;

REVOKE ALL ON FUNCTION public.dd_get_state() FROM public;
REVOKE ALL ON FUNCTION public.dd_save_state(jsonb, bigint) FROM public;
GRANT EXECUTE ON FUNCTION public.dd_get_state() TO anon, authenticated;
GRANT EXECUTE ON FUNCTION public.dd_save_state(jsonb, bigint) TO anon, authenticated;

-- ---------- Dish photos (Supabase Storage) ----------
-- Public bucket: anyone can view photos; uploads are limited to images (max 3 MB) inside "dishes/".
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('menu-images', 'menu-images', true, 3145728, ARRAY['image/jpeg','image/png','image/webp'])
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = 3145728,
  allowed_mime_types = ARRAY['image/jpeg','image/png','image/webp'];

DROP POLICY IF EXISTS "dd menu images upload" ON storage.objects;
CREATE POLICY "dd menu images upload" ON storage.objects
  FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id = 'menu-images' AND (storage.foldername(name))[1] = 'dishes');

-- Cheap change check used by every device before downloading the full state (saves mobile data).
CREATE OR REPLACE FUNCTION public.dd_get_version()
RETURNS bigint LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  SELECT updated_at FROM public.app_state WHERE id = 1;
$$;
REVOKE ALL ON FUNCTION public.dd_get_version() FROM public;
GRANT EXECUTE ON FUNCTION public.dd_get_version() TO anon, authenticated;
