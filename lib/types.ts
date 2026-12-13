export type CategoryId =
  | "rice"
  | "starters"
  | "grills"
  | "soups"
  | "veg"
  | "desserts"
  | "beverages";

export type DishTag = "Bestseller" | "Chef Special" | "Viral" | "Spicy" | "New";

export interface MenuVariant {
  id: string;
  name: string;
  price: number;
}

export interface MenuItem {
  id: string;
  name: string;
  category: CategoryId;
  description: string;
  price: number; // base price (used when no variants)
  isVeg: boolean;
  tags: DishTag[];
  prepTime: number; // minutes
  inStock: boolean;
  variants?: MenuVariant[];
  spiceCustomizable?: boolean;
  /** Public image URL (Supabase Storage / any https URL) or a small data: URL in local demo mode */
  image?: string;
}

export type SpiceLevel = "Mild" | "Medium" | "Spicy" | "Extra Spicy";

export interface CartLine {
  lineId: string;
  itemId: string;
  name: string;
  variantId?: string;
  variantName?: string;
  unitPrice: number;
  qty: number;
  isVeg: boolean;
  spice?: SpiceLevel;
  note?: string;
}

export type OrderStatus = "received" | "preparing" | "ready" | "served";

export interface Order {
  id: string; // e.g. DD-1042
  tableId: string;
  sessionId: string;
  lines: CartLine[];
  status: OrderStatus;
  etaMinutes: number;
  createdAt: number;
  startedAt?: number;
  readyAt?: number;
  servedAt?: number;
}

export type PaymentMode = "online" | "cash" | "counter";
export type PaymentStatus = "unpaid" | "requested" | "paid";

export interface TableSession {
  id: string;
  tableId: string;
  openedAt: number;
  closedAt?: number;
  status: "active" | "closed";
  paymentMode?: PaymentMode;
  paymentStatus: PaymentStatus;
  paymentRef?: string;
  billRequestedAt?: number;
  /** Customer tapped "I have paid" for UPI — staff must verify in the bank/UPI app and mark paid. */
  paymentClaimedAt?: number;
  paidAt?: number;
  amountPaid?: number;
}

export type WaiterRequestType = "Need Water" | "Cutlery" | "Clean Table" | "Need Help" | "Bring Bill (Cash)";

export interface WaiterRequest {
  id: string;
  tableId: string;
  type: WaiterRequestType;
  createdAt: number;
  resolved: boolean;
  resolvedAt?: number;
}

export interface Feedback {
  id: string;
  tableId: string;
  sessionId?: string;
  food: number;
  ambience: number;
  service: number;
  comment?: string;
  createdAt: number;
}

export interface Settings {
  restaurantName: string;
  address: string;
  phone: string;
  gstin: string;
  gstRate: number; // percent, e.g. 5
  wifiSsid: string;
  wifiPassword: string;
  wifiSecurity: "WPA" | "WEP" | "nopass";
  upiId: string;
  upiPayeeName: string;
  razorpayKeyId: string;
  googleReviewUrl: string;
  ownerWhatsapp: string; // digits incl. country code, e.g. 919876543210
  closingTime: string; // "23:30"
  autoSendOrderAlerts: boolean;
  autoSendDailyReport: boolean;
  publicBaseUrl: string; // base used in QR codes, empty = current origin
}

export interface AppState {
  version: number;
  menu: MenuItem[];
  orders: Order[];
  sessions: TableSession[];
  waiterRequests: WaiterRequest[];
  feedback: Feedback[];
  settings: Settings;
  orderCounter: number;
  reportsSent: string[]; // yyyy-mm-dd dates when the auto daily report was sent
  updatedAt: number;
}

export interface TableDef {
  id: string;
  label: string;
  kind: "table" | "majlis";
  seats: number;
}
