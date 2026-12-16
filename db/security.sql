-- =====================================================================
-- Dubai Dhaba — data security layer (applied to Supabase).
-- Customers: only menu + public settings + their own table / own order / own booking.
-- Staff: full data only with a login read-key (issued by the server after PIN login).
-- Writes: only the Next.js server, which holds DD_SERVER_SECRET (same value as dd_config.server_secret).
-- =====================================================================

create table if not exists public.dd_config (key text primary key, value text not null);
create table if not exists public.dd_tokens (token text primary key, role text not null, member_id text, expires_at timestamptz not null);
create table if not exists public.dd_upload_tickets (path text primary key, expires_at timestamptz not null);
alter table public.dd_config enable row level security;
alter table public.dd_tokens enable row level security;
alter table public.dd_upload_tickets enable row level security;
revoke all on public.dd_config, public.dd_tokens, public.dd_upload_tickets from anon, authenticated, public;

create or replace function public.dd_check_secret(p_secret text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if p_secret is null or length(p_secret) < 32
     or not exists (select 1 from dd_config where key = 'server_secret' and value = p_secret) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
end $$;
revoke all on function public.dd_check_secret(text) from public, anon, authenticated;

create or replace function public.dd_srv_get(p_secret text) returns jsonb
language plpgsql security definer set search_path = public as $$
begin
  perform dd_check_secret(p_secret);
  return (select data from app_state where id = 1);
end $$;

create or replace function public.dd_srv_save(p_secret text, new_state jsonb, expected_updated_at bigint) returns jsonb
language plpgsql security definer set search_path = public as $$
declare n int;
begin
  perform dd_check_secret(p_secret);
  if new_state is null or (new_state->>'updatedAt') is null or jsonb_typeof(new_state->'menu') <> 'array' then
    raise exception 'invalid_state';
  end if;
  if expected_updated_at is null then
    insert into app_state (id, data, updated_at) values (1, new_state, (new_state->>'updatedAt')::bigint)
    on conflict (id) do nothing;
  else
    update app_state set data = new_state, updated_at = (new_state->>'updatedAt')::bigint
     where id = 1 and updated_at = expected_updated_at;
  end if;
  get diagnostics n = row_count;
  if n = 1 then return jsonb_build_object('ok', true); end if;
  return jsonb_build_object('ok', false, 'state', (select data from app_state where id = 1));
end $$;

create or replace function public.dd_srv_issue_token(p_secret text, p_role text, p_member text, p_days int) returns text
language plpgsql security definer set search_path = public as $$
declare t text;
begin
  perform dd_check_secret(p_secret);
  if p_role not in ('admin', 'staff', 'member') then raise exception 'bad_role'; end if;
  delete from dd_tokens where expires_at < now();
  t := replace(gen_random_uuid()::text || gen_random_uuid()::text, '-', '');
  insert into dd_tokens (token, role, member_id, expires_at)
  values (t, p_role, p_member, now() + make_interval(days => greatest(1, least(p_days, 60))));
  return t;
end $$;

create or replace function public.dd_srv_revoke_token(p_secret text, p_token text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform dd_check_secret(p_secret);
  delete from dd_tokens where token = p_token;
end $$;

create or replace function public.dd_srv_revoke_member(p_secret text, p_member text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform dd_check_secret(p_secret);
  delete from dd_tokens where member_id = p_member;
end $$;

create or replace function public.dd_srv_upload_ticket(p_secret text, p_path text) returns void
language plpgsql security definer set search_path = public as $$
begin
  perform dd_check_secret(p_secret);
  if p_path !~ '^dishes/[a-z0-9-]{8,80}\.jpg$' then raise exception 'bad_path'; end if;
  delete from dd_upload_tickets where expires_at < now();
  insert into dd_upload_tickets (path, expires_at) values (p_path, now() + interval '10 minutes')
  on conflict (path) do update set expires_at = excluded.expires_at;
end $$;

create or replace function public.dd_upload_allowed(p_name text) returns boolean
language sql security definer set search_path = public stable as $$
  select exists (select 1 from dd_upload_tickets where path = p_name and expires_at > now());
$$;

create or replace function public.dd_staff_view(p_token text) returns jsonb
language plpgsql security definer set search_path = public stable as $$
declare r record; d jsonb;
begin
  select role, member_id into r from dd_tokens where token = p_token and expires_at > now();
  if not found then raise exception 'unauthorized' using errcode = '42501'; end if;
  select data into d from app_state where id = 1;
  if d is null then return jsonb_build_object('role', r.role, 'member_id', r.member_id, 'state', null); end if;
  d := d || jsonb_build_object('staff', coalesce((select jsonb_agg(s - 'pinHash') from jsonb_array_elements(d->'staff') s), '[]'::jsonb));
  return jsonb_build_object('role', r.role, 'member_id', r.member_id, 'state', d);
end $$;

create or replace function public.dd_public_view(p_table text, p_orders jsonb, p_bookings jsonb) returns jsonb
language plpgsql security definer set search_path = public stable as $$
declare
  d jsonb; st jsonb; pub jsonb; tbl text; now_ms bigint := (extract(epoch from now()) * 1000)::bigint;
  table_sessions jsonb := '[]'; own_orders jsonb := '[]'; own_sessions jsonb := '[]'; table_orders jsonb := '[]'; own_bookings jsonb := '[]';
  k text;
begin
  select data into d from app_state where id = 1;
  if d is null then return null; end if;
  st := coalesce(d->'settings', '{}'::jsonb);
  pub := '{}'::jsonb;
  foreach k in array array['restaurantName','address','phone','gstin','gstRate','upiId','upiPayeeName','razorpayKeyId','googleReviewUrl',
    'ownerWhatsapp','closingTime','takeawayEnabled','deliveryEnabled','deliveryFee','freeDeliveryAbove','minDeliveryOrder','deliveryAreaNote',
    'bookingEnabled','bookingOpenTime','bookingLastTime','bookingSlotMinutes','bookingMaxGuests','bookingAdvanceDays',
    'autoStockFromInventory','open24Hours','openTime','closeTime','publicBaseUrl'] loop
    if st ? k then pub := pub || jsonb_build_object(k, st->k); end if;
  end loop;

  tbl := upper(coalesce(p_table, ''));
  if tbl ~ '^[TM][0-9]{1,2}$' then
    pub := pub || jsonb_build_object('wifiSsid', st->'wifiSsid', 'wifiPassword', st->'wifiPassword', 'wifiSecurity', st->'wifiSecurity');
    select coalesce(jsonb_agg(s), '[]') into table_sessions from jsonb_array_elements(d->'sessions') s
     where s->>'tableId' = tbl
       and (s->>'status' = 'active'
            or (s->>'paymentStatus' = 'paid' and coalesce((s->>'closedAt')::bigint, 0) > now_ms - 20 * 60000));
    select coalesce(jsonb_agg(o - 'customer' - 'trackToken' - 'stockDeducted'), '[]') into table_orders
      from jsonb_array_elements(d->'orders') o
     where o->>'sessionId' in (select x->>'id' from jsonb_array_elements(table_sessions) x);
  end if;

  if jsonb_typeof(p_orders) = 'array' then
    select coalesce(jsonb_agg(o - 'stockDeducted'), '[]') into own_orders
      from jsonb_array_elements(d->'orders') o
     where exists (select 1 from jsonb_array_elements(p_orders) q
                    where q->>'id' = o->>'id' and length(coalesce(q->>'token', '')) > 8 and q->>'token' = o->>'trackToken');
    select coalesce(jsonb_agg(s), '[]') into own_sessions from jsonb_array_elements(d->'sessions') s
     where s->>'id' in (select x->>'sessionId' from jsonb_array_elements(own_orders) x);
  end if;

  if jsonb_typeof(p_bookings) = 'array' then
    select coalesce(jsonb_agg(b), '[]') into own_bookings from jsonb_array_elements(coalesce(d->'bookings', '[]')) b
     where exists (select 1 from jsonb_array_elements(p_bookings) q
                    where q->>'id' = b->>'id' and length(coalesce(q->>'token', '')) > 8 and q->>'token' = b->>'trackToken');
  end if;

  return jsonb_build_object(
    'version', d->'version', 'updatedAt', d->'updatedAt', 'menu', d->'menu', 'settings', pub,
    'sessions', table_sessions || own_sessions, 'orders', table_orders || own_orders, 'bookings', own_bookings,
    'orderCounter', 0, 'bookingCounter', 0);
end $$;

revoke all on function public.dd_srv_get(text), public.dd_srv_save(text, jsonb, bigint), public.dd_srv_issue_token(text, text, text, int),
  public.dd_srv_revoke_token(text, text), public.dd_srv_revoke_member(text, text), public.dd_srv_upload_ticket(text, text),
  public.dd_upload_allowed(text), public.dd_staff_view(text), public.dd_public_view(text, jsonb, jsonb) from public;
grant execute on function public.dd_srv_get(text), public.dd_srv_save(text, jsonb, bigint), public.dd_srv_issue_token(text, text, text, int),
  public.dd_srv_revoke_token(text, text), public.dd_srv_revoke_member(text, text), public.dd_srv_upload_ticket(text, text),
  public.dd_upload_allowed(text), public.dd_staff_view(text), public.dd_public_view(text, jsonb, jsonb) to anon, authenticated;

-- ---------------- Lock-down (run after the new app version is live) ----------------
-- Old open functions: nobody but the database owner may call them any more.
revoke execute on function public.dd_get_state() from public, anon, authenticated;
revoke execute on function public.dd_save_state(jsonb, bigint) from public, anon, authenticated;
-- Photo uploads: only to a path the server approved for the logged-in Owner (10-minute ticket).
-- drop policy "dd menu images upload" on storage.objects;
-- create policy "dd menu images upload" on storage.objects for insert to anon, authenticated
--   with check (bucket_id = 'menu-images' and public.dd_upload_allowed(name));
