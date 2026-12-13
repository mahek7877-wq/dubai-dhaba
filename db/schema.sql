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
