import type { AppState, Settings, TableDef } from "./types";
import { DEFAULT_MENU } from "./menu-data";

export const TABLES: TableDef[] = [
  ...Array.from({ length: 15 }, (_, i) => ({
    id: `T${i + 1}`,
    label: `Table ${i + 1}`,
    kind: "table" as const,
    seats: i < 6 ? 2 : i < 12 ? 4 : 6,
  })),
  ...Array.from({ length: 5 }, (_, i) => ({
    id: `M${i + 1}`,
    label: `Majlis ${i + 1}`,
    kind: "majlis" as const,
    seats: 8,
  })),
];

export const TABLE_IDS = new Set(TABLES.map((t) => t.id));

export function getTable(id: string | null | undefined): TableDef | undefined {
  if (!id) return undefined;
  return TABLES.find((t) => t.id === id.toUpperCase());
}

export const DEFAULT_SETTINGS: Settings = {
  restaurantName: "Dubai Dhaba",
  address: "Ravet BRT Road, Ravet, Pune, Maharashtra 412101",
  phone: "+91 98765 43210",
  gstin: "27ABCDE1234F1Z5",
  gstRate: 5,
  wifiSsid: "DubaiDhaba_Guest",
  wifiPassword: "mandi@2026",
  wifiSecurity: "WPA",
  upiId: "dubaidhaba@upi",
  upiPayeeName: "Dubai Dhaba",
  razorpayKeyId: "",
  googleReviewUrl: "https://search.google.com/local/writereview?placeid=YOUR_GOOGLE_PLACE_ID",
  ownerWhatsapp: "919876543210",
  closingTime: "23:30",
  autoSendOrderAlerts: true,
  autoSendDailyReport: true,
  publicBaseUrl: "",
};

export const STATE_VERSION = 1;

export function createInitialState(): AppState {
  return {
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
  };
}

export const KDS_WARN_MIN = 15;
export const KDS_LATE_MIN = 25;
