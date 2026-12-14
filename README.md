# Dubai Dhaba — Smart QR Ordering, KDS & Management System

Royal Arabian-Dhaba QR ordering system for **Dubai Dhaba, Ravet BRT Road, Pune**.
Built with Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS and Lucide icons.

| Screen | URL | Who uses it |
|---|---|---|
| Customer menu | `/menu?table=T1` … `T15`, `/menu?table=M1` … `M5` | Guests (scan QR, no login) |
| Kitchen Display (KDS) | `/kitchen` | Kitchen tablet / TV |
| Owner dashboard | `/admin` | Owner / manager |
| QR generator | `/admin?tab=qr` | Print table cards |
| Online order & table booking | `/order` (`/order?tab=book`) | Public: delivery, takeaway, pre-booking |
| Staff app | `/staff` | Managers & waiters (name + PIN login) |
| Hub | `/` | Quick links |

---

## 1. Run it (2 minutes)

```bash
npm install
npm run dev          # http://localhost:3000
```

Open `/menu?table=T1`, `/kitchen` and `/admin` in separate browser tabs (create `.env.local` with `ADMIN_PIN` / `STAFF_PIN` first).
Place an order: it shows up on the KDS instantly, and status changes reach the customer's tracker live.

Production build:

```bash
npm run build && npm start       # serves on port 3000
```


---

## 2. Features

**Customer app (mobile-first, no login)**
- Categorised menu with all 50+ preloaded Dubai Dhaba dishes and Pune ₹ prices
- Veg-only toggle, search, tags (Bestseller, Chef Special, Viral, Spicy), prep time
- Live stock: dishes switched off in Admin show "Sold out" immediately and are removed from carts
- Item sheet: variants (Al-Faham flavours Half/Full, Sultan Thaal Serves 4/6/8, Shawarma Khubus/Rumali, Marag Chicken/Mutton), spice level and cooking notes ("Extra Dakous chutney", "Less oil", …)
- One-tap order → confirmation with Order ID + **ETA** (longest prep time + kitchen queue load)
- Live tracker: Order Received → Preparing in Kitchen → Ready → Served. Guests can keep adding items to the same table session.
- Sticky utility bar: **Call Waiter** (Water / Cutlery / Clean Table / Help), **Free Wi-Fi** (SSID, Copy Password, Wi-Fi QR), My Orders, Bill/Pay
- Live itemised GST bill (Subtotal + CGST 2.5% + SGST 2.5% + round-off = Grand Total)
- Request Bill / Pay Now offers 3 choices:
  1. **Pay Online**: dynamic UPI QR with the exact amount, an "Open UPI App" deep link, an optional Razorpay card/netbanking checkout and a UTR field
  2. **Cash at Table**: alerts staff to bring the bill
  3. **Pay at Counter**: shows on the Admin payment queue
- Post-meal feedback (Food / Ambience / Service + comment) opens automatically once the bill is paid. A "Rate Us" button is always available. Happy guests get a prominent **Review Dubai Dhaba on Google** button.

**Kitchen Display (KDS)**
- Dark, high-contrast 3-column board: New → Preparing → Ready
- Large table/Majlis number, Order ID, quantities, spice level and highlighted cooking notes
- Live elapsed timer per ticket: card turns **yellow after 15 min** and **red after 25 min**
- Audio chime on new orders (tap "Enable sound" once; browsers require one tap before playing audio)
- One-tap Start Preparing → Mark Ready → Served buttons, full-screen mode, and "recall" for recently served tickets

**Owner dashboard**
- Live Ops: KPIs, Call-Waiter alerts with **Resolve**, payment queue (incl. "Customer says UPI paid — verify" with the UTR), colour-coded grid of the 15 tables + 5 Majlis, and a table drawer to view the bill, mark paid (UPI / Cash / Counter) and close the table
- Menu & Stock: add/edit/delete dishes, ₹ prices, variants, tags and prep time, plus a **1-click In-stock toggle**
- Sales Analytics (any date): revenue, net sales, GST, orders, average order value, collected vs pending, UPI/Cash/Counter split, top dishes, revenue by hour, category sales and feedback scores
- WhatsApp: **Send Report on WhatsApp** (`wa.me` link, works with no setup), Copy, and Send via API
- QR Generator: branded "Dubai Dhaba — Scan to Order" cards for every table/Majlis, A4 print layout, and PNG download for each card
- Settings: Wi-Fi, UPI ID, Razorpay Key ID, Google Review URL, owner WhatsApp, closing time, GSTIN, GST rate, and data reset

---

### Inventory & recipes (Admin → Inventory)
- 60 common raw materials are preloaded (meat, rice, kataifi, cream cheese, spices, packaging…) with stock 0. Edit, delete or add your own.
- **Stock in** (purchases with price & supplier), **Waste** (spoilage), **Count** (physical stock-take; the difference is logged).
- **Recipes:** every menu dish has a recipe card. Enter what a batch uses, e.g. *10 Kunafa = 20 packets kataifi + 1 kg cream cheese*. For sizes, set a multiplier (Al-Faham Full ×2, Sultan Thaal Serves 8 ×2).
- Every order deducts stock automatically, and cancelled orders put it back. A dish turns **Sold out** on all menus when its ingredients run out, and comes back after a restock (Settings → Inventory to switch off).
- See "Can make" per dish, food cost & margin (when costs are entered), low-stock alerts and the full stock history.

### Staff & roles (Admin → Staff & Tasks)
- Add **Managers** and **Waiters** with a 4–6 digit PIN, and give each waiter a section (e.g. T1–T5).
- Tick exactly what each role may do: tables, waiter calls, order status, payments, closing tables, cancelling, stock, inventory, sales, bookings, online orders, assigning tasks.
- Assign tasks to a person or to all waiters/managers, with priority and a due time.
- Staff open **/staff** on their phone, tap their name and enter their PIN. They only see their permitted screens, their section's tables and their own tasks, with sound alerts.

### Online orders & table booking (`/order`)
- Delivery (fee, free-above amount, minimum order, area note) and takeaway, with UPI QR / card (Razorpay) / cash on delivery / pay at pickup.
- Live tracking on the customer's phone (Received → Preparing → Out for delivery → Delivered). Customers can cancel before the kitchen starts.
- Table pre-booking: date, time slot, guests, Table/Majlis preference, occasion, special request. The owner confirms, assigns a table and can send a WhatsApp confirmation in one tap.
- Online orders appear on the KDS as 🛵 DELIVERY / 🥡 TAKEAWAY and in Admin → Online Orders, and they are counted separately in sales reports.

## 3. Before going live: checklist

1. **Admin → Settings**: set your real UPI ID, Wi-Fi details, GSTIN, owner WhatsApp number and Google Review link
   (Google Business Profile → *Ask for reviews* → copy link).
2. **Admin → QR Generator**: enter your live domain (e.g. `https://order.dubaidhaba.in`), then print the cards.
   Phones cannot open `localhost`, so for testing on your Wi-Fi use your PC's LAN IP, e.g. `http://192.168.1.10:3000`.
3. Switch to the **database mode** (section 4) so guests' phones, the kitchen tablet and the admin PC all share one live state.
4. Set `ADMIN_PIN`, `STAFF_PIN` and `AUTH_SECRET` (Vercel → Settings → Environment Variables), then redeploy. Staff screens stay locked until `ADMIN_PIN` is set.
5. URLs are case-insensitive: `/Kitchen`, `/ADMIN`, `/QR` redirect to the lowercase page.

---

## 4. Storage modes

> **Live on Vercel with Supabase:** set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (plus `SUPABASE_URL` / `SUPABASE_KEY` for server routes) and run `db/schema.sql` once in the Supabase SQL editor. Multi-device mode switches on automatically, and browsers talk to Supabase directly, so live polling doesn't use up Vercel function invocations.

All data access goes through one interface, `lib/db/adapter.ts` (`DataAdapter`), with two implementations:

| Mode | `.env` | Syncs | Use for |
|---|---|---|---|
| `local` (default) | nothing | Live across tabs of **one browser**, via `localStorage` + `BroadcastChannel` | Demo, testing, single-device use |
| `remote` | `NEXT_PUBLIC_DATA_ADAPTER=remote` + `DATABASE_URL` | Every device (polling every 2 s, plus instant sync across tabs) | **Real restaurant use** |

The `remote` mode stores state in PostgreSQL through `/api/state`. Writes use optimistic concurrency: if two devices save at the same moment, the later write is re-applied on top of the newer state, so no order is lost.

**Supabase (recommended):** use the `NEXT_PUBLIC_SUPABASE_*` variables above, so no database password is needed. Alternatively, put the Postgres connection string in `DATABASE_URL`.
**Own Postgres on the VPS:** `DATABASE_URL=postgres://dhaba:password@localhost:5432/dubaidhaba`.
The table is created automatically. `db/schema.sql` also adds optional reporting views (`v_orders`, `v_order_lines`, `v_sessions`, `v_daily_sales`).

```bash
cp .env.example .env.local
# edit values, then
npm run build && npm start
```

> **Important:** `NEXT_PUBLIC_*` variables are baked in at build time. Rebuild after changing them.

---

## 5. WhatsApp integration

| What | How |
|---|---|
| Test/share reports now (free) | Admin → Sales Analytics → **Send Report on WhatsApp** (opens `wa.me` with the formatted report) |
| Auto alert on every new order | `POST /api/whatsapp/notify`, sent automatically when "new order alerts" is on in Settings |
| Auto Daily Sales Report | At the closing time in Settings, the open Admin dashboard sends it through the API. If the API isn't configured, it shows a one-tap wa.me banner instead. With the database mode you can also use a server cron (below). |
| Meta webhook | `GET/POST /api/whatsapp/webhook` (verification handshake + delivery receipts) |

**Meta WhatsApp Cloud API** (`.env.local`):
```
WHATSAPP_PROVIDER=meta
WHATSAPP_OWNER_NUMBER=919876543210
META_WA_TOKEN=EAAG...
META_WA_PHONE_NUMBER_ID=1234567890
META_WA_VERIFY_TOKEN=dubai-dhaba-verify
```
Free-form text messages are delivered inside WhatsApp's 24-hour window (the owner messages the business number once a day), or to numbers added as test recipients. For guaranteed delivery at any time, create an approved *utility template* in Meta and change `sendViaMeta` in `lib/server/whatsapp.ts` to send `type: "template"`.

**Twilio:**
```
WHATSAPP_PROVIDER=twilio
WHATSAPP_OWNER_NUMBER=919876543210
TWILIO_ACCOUNT_SID=AC...
TWILIO_AUTH_TOKEN=...
TWILIO_WHATSAPP_FROM=whatsapp:+14155238886
```

**Server cron for the daily report** (database mode, server in IST):
```
30 23 * * * curl -s -X POST -H "x-notify-secret: YOUR_SECRET" https://your-domain/api/whatsapp/daily-report
```
Messages are only ever sent to `WHATSAPP_OWNER_NUMBER`, so the endpoint can't be misused to message others. Set `NOTIFY_API_SECRET` and `NEXT_PUBLIC_NOTIFY_API_SECRET` to the same value to lock it down further.

---

## 6. Payments

- **UPI QR** works with no setup: it generates `upi://pay?pa=<your VPA>&am=<exact bill>&tn=Dubai Dhaba T1`.
  When a guest taps "I have completed the payment", the table shows **Verify UPI** on the dashboard. Staff check the bank/UPI app and press **Mark paid → UPI**.
- **Razorpay**: paste your **Key ID** (never the secret) in Settings to show the card/netbanking button. Successful payments are marked paid automatically with the `razorpay_payment_id`.
  For high volume, add a server route that creates Razorpay Orders and verifies the signature with your Key Secret before marking paid.

---

## 7. Deploy on a Linux VPS (Ubuntu)

```bash
# Node 20+ and PM2
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash - && sudo apt install -y nodejs
sudo npm i -g pm2

# App
git clone <your repo> dubai-dhaba && cd dubai-dhaba
cp .env.example .env.local   # fill in values
npm ci && npm run build
pm2 start npm --name dubai-dhaba -- start
pm2 save && pm2 startup

# Nginx reverse proxy + free SSL
sudo apt install -y nginx certbot python3-certbot-nginx
#   server { server_name order.dubaidhaba.in; location / { proxy_pass http://127.0.0.1:3000; proxy_set_header Host $host; } }
sudo certbot --nginx -d order.dubaidhaba.in
```

---

## 8. Project structure

```
app/
  page.tsx                 hub
  menu/page.tsx            customer app (reads ?table=)
  kitchen/page.tsx         KDS
  admin/page.tsx           owner dashboard (?tab=live|menu|analytics|qr|settings)
  api/state                PostgreSQL/Supabase state API (remote mode)
  api/whatsapp/notify      send to owner via Meta / Twilio
  api/whatsapp/daily-report  server-side daily report (cron)
  api/whatsapp/webhook     Meta/Twilio webhook
components/
  customer/                menu, item sheet, cart, tracker, bill & payment, waiter, Wi-Fi, feedback
  admin/                   live ops, menu & stock, analytics, QR generator, settings
  KitchenDisplay.tsx, DevBar.tsx, Logo.tsx, ui/
lib/
  types.ts  menu-data.ts  config.ts (tables, default settings)
  db/adapter.ts  db/local-adapter.ts  db/remote-adapter.ts
  store.ts (useAppState hook)  actions.ts (all business logic)
  analytics.ts  whatsapp-format.ts  notify.ts  sound.ts  utils.ts
  server/db.ts  server/whatsapp.ts
middleware.ts              lowercase redirects + PIN gate for /admin, /qr, /kitchen, /waiter
db/schema.sql              table + reporting views
```

## 9. Customising

- **Tables:** `lib/config.ts` → `TABLES`
- **Default menu:** `lib/menu-data.ts` (later changes from Admin are saved in storage)
- **KDS colour thresholds:** `KDS_WARN_MIN` / `KDS_LATE_MIN` in `lib/config.ts`
- **Brand colours:** `tailwind.config.ts` (emerald / gold / charcoal)
