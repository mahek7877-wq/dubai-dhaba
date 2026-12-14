import type { AppState, MenuItem, Recipe, Settings, TableDef } from "./types";
import { DEFAULT_MENU } from "./menu-data";
import { DEFAULT_INGREDIENTS, DEFAULT_ROLE_PERMISSIONS, DEFAULT_VARIANT_MULTIPLIERS } from "./inventory-data";

export const TABLE_COUNT = 12;
export const MAJLIS_COUNT = 4;

export const TABLES: TableDef[] = [
  ...Array.from({ length: TABLE_COUNT }, (_, i) => ({
    id: `T${i + 1}`,
    label: `Table ${i + 1}`,
    kind: "table" as const,
    seats: 4,
  })),
  ...Array.from({ length: MAJLIS_COUNT }, (_, i) => ({
    id: `M${i + 1}`,
    label: `Majlis ${i + 1}`,
    kind: "majlis" as const,
    minSeats: 6,
    seats: 8,
  })),
];

/** "4 seats" or "6–8 seats" */
export function seatsLabel(t: TableDef): string {
  return t.minSeats && t.minSeats < t.seats ? `${t.minSeats}–${t.seats} seats` : `${t.seats} seats`;
}

export const TABLE_IDS = new Set(TABLES.map((t) => t.id));

export function getTable(id: string | null | undefined): TableDef | undefined {
  if (!id) return undefined;
  return TABLES.find((t) => t.id === id.toUpperCase());
}

export const DEFAULT_SETTINGS: Settings = {
  restaurantName: "Dubai Dhaba",
  address: "Ravet BRT Road, Ravet, Pune, Maharashtra 412101",
  phone: "+91 98507 50188",
  gstin: "27ABCDE1234F1Z5",
  gstRate: 5,
  wifiSsid: "DubaiDhaba_Guest",
  wifiPassword: "mandi@2026",
  wifiSecurity: "WPA",
  upiId: "dubaidhaba@upi",
  upiPayeeName: "Dubai Dhaba",
  razorpayKeyId: "",
  googleReviewUrl: "https://search.google.com/local/writereview?placeid=YOUR_GOOGLE_PLACE_ID",
  ownerWhatsapp: "919850750188",
  closingTime: "23:55",
  autoSendOrderAlerts: true,
  autoSendDailyReport: true,
  publicBaseUrl: "",
  takeawayEnabled: true,
  deliveryEnabled: true,
  deliveryFee: 40,
  freeDeliveryAbove: 799,
  minDeliveryOrder: 299,
  deliveryAreaNote: "We deliver within 5 km of Ravet BRT Road (Ravet, Punawale, Kiwale, Akurdi, Nigdi Pradhikaran).",
  bookingEnabled: true,
  bookingOpenTime: "00:00",
  bookingLastTime: "23:30",
  bookingSlotMinutes: 30,
  bookingMaxGuests: 20,
  bookingAdvanceDays: 30,
  autoStockFromInventory: true,
  open24Hours: true,
  openTime: "00:00",
  closeTime: "23:59",
};

export const STATE_VERSION = 1;

export function createInitialState(): AppState {
  return normalizeState({
    version: STATE_VERSION,
    menu: DEFAULT_MENU.map((m) => ({ ...m, variants: m.variants?.map((v) => ({ ...v })), tags: [...m.tags] })),
    orders: [],
    sessions: [],
    waiterRequests: [],
    feedback: [],
    settings: { ...DEFAULT_SETTINGS },
    orderCounter: 1000,
    reportsSent: [],
    updatedAt: Date.now(),
  } as unknown as AppState);
}

function withVariantMultipliers(m: MenuItem): MenuItem {
  if (!m.variants?.length) return m;
  const defaults = DEFAULT_VARIANT_MULTIPLIERS[m.id] ?? {};
  if (m.variants.every((v) => typeof v.recipeMultiplier === "number")) return m;
  return { ...m, variants: m.variants.map((v) => (typeof v.recipeMultiplier === "number" ? v : { ...v, recipeMultiplier: defaults[v.id] ?? 1 })) };
}

/**
 * Upgrades older saved data in place-safe way: fills new sections (inventory, staff, bookings…)
 * with defaults and makes sure every menu dish has a recipe card for the chef to fill in.
 * Safe to call repeatedly.
 */
export function normalizeState(input: AppState): AppState {
  const s = { ...input } as AppState;
  s.settings = { ...DEFAULT_SETTINGS, ...(s.settings ?? {}) };
  s.menu = (s.menu ?? []).map(withVariantMultipliers);
  s.orders = s.orders ?? [];
  s.sessions = s.sessions ?? [];
  s.waiterRequests = s.waiterRequests ?? [];
  s.feedback = s.feedback ?? [];
  s.reportsSent = s.reportsSent ?? [];
  s.ingredients = s.ingredients ?? DEFAULT_INGREDIENTS.map((i) => ({ ...i }));
  s.stockMoves = s.stockMoves ?? [];
  s.staff = s.staff ?? [];
  s.rolePermissions = {
    manager: s.rolePermissions?.manager ?? [...DEFAULT_ROLE_PERMISSIONS.manager],
    waiter: s.rolePermissions?.waiter ?? [...DEFAULT_ROLE_PERMISSIONS.waiter],
  };
  s.tasks = s.tasks ?? [];
  s.bookings = s.bookings ?? [];
  s.bookingCounter = s.bookingCounter ?? 2000;
  const recipes: Recipe[] = (s.recipes ?? []).filter((r) => s.menu.some((m) => m.id === r.itemId));
  for (const m of s.menu) {
    if (!recipes.some((r) => r.itemId === m.id)) recipes.push({ itemId: m.id, batchQty: 1, ingredients: [] });
  }
  s.recipes = recipes;
  return s;
}

export const KDS_WARN_MIN = 15;
export const KDS_LATE_MIN = 25;

export const ONLINE_TABLE_ID = "ONLINE";
