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
  /** Ingredient usage relative to the dish recipe (e.g. Half = 1, Full = 2, Serves 8 = 2). Default 1. */
  recipeMultiplier?: number;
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
  /** true when the system switched the dish off because ingredients ran out (it switches back on after restock) */
  autoDisabled?: boolean;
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

export type OrderStatus = "received" | "preparing" | "ready" | "served" | "cancelled";

export type OrderChannel = "dine-in" | "takeaway" | "delivery";

export interface OnlineCustomer {
  name: string;
  phone: string;
  address?: string;
  landmark?: string;
  note?: string;
}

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
  /** Absent = dine-in (older orders). */
  channel?: OrderChannel;
  customer?: OnlineCustomer;
  /** Secret used by the customer's device to follow an online order. */
  trackToken?: string;
  deliveryFee?: number;
  cancelledAt?: number;
  cancelReason?: string;
  /** Ingredients already deducted for this order (so a cancel can restore exactly these). */
  stockDeducted?: { ingredientId: string; qty: number }[];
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
  ownerWhatsapp: string; // digits incl. country code, e.g. 919850750188
  closingTime: string; // "23:30"
  autoSendOrderAlerts: boolean;
  autoSendDailyReport: boolean;
  publicBaseUrl: string; // base used in QR codes, empty = current origin
  // Online ordering & booking
  takeawayEnabled: boolean;
  deliveryEnabled: boolean;
  deliveryFee: number;
  freeDeliveryAbove: number; // 0 = never free
  minDeliveryOrder: number;
  deliveryAreaNote: string;
  bookingEnabled: boolean;
  bookingOpenTime: string; // "00:00"
  bookingLastTime: string; // "23:30"
  bookingSlotMinutes: number;
  bookingMaxGuests: number;
  bookingAdvanceDays: number;
  // Inventory
  autoStockFromInventory: boolean;
  // Opening hours (shown on the website & sent to Google)
  open24Hours: boolean;
  openTime: string; // "11:00" — used when open24Hours is false
  closeTime: string; // "23:30"
}

// ---------------------------------------------------------------- Inventory

export type StockUnit = "kg" | "g" | "L" | "ml" | "pcs" | "packet" | "box" | "bottle" | "dozen" | "tin" | "bunch";

export interface Ingredient {
  id: string;
  name: string;
  unit: StockUnit;
  stock: number;
  reorderLevel: number; // low-stock alert when stock <= this
  costPerUnit: number; // ₹ per unit (optional, 0 = unknown)
  category: string;
  supplier?: string;
}

/** batchQty dishes consume `qty` of each ingredient — e.g. 10 Kunafa use 20 packets of kataifi. */
export interface Recipe {
  itemId: string;
  batchQty: number;
  ingredients: { ingredientId: string; qty: number }[];
  notes?: string;
  updatedAt?: number;
}

export type StockMoveType = "purchase" | "consumption" | "wastage" | "adjustment" | "return";

export interface StockMove {
  id: string;
  ingredientId: string;
  type: StockMoveType;
  qty: number; // positive = stock in, negative = stock out
  at: number;
  note?: string;
  by?: string;
  orderId?: string;
}

// ---------------------------------------------------------------- Staff

export type StaffRole = "manager" | "waiter";

export type Permission =
  | "viewTables"
  | "resolveCalls"
  | "updateOrders"
  | "collectPayments"
  | "closeTables"
  | "cancelOrders"
  | "menuStock"
  | "inventoryStock"
  | "viewSales"
  | "manageBookings"
  | "manageOnlineOrders"
  | "assignTasks";

export interface StaffMember {
  id: string;
  name: string;
  role: StaffRole;
  phone?: string;
  pinHash: string;
  active: boolean;
  /** Waiter's section, e.g. ["T1","T2","M1"]. Empty = all tables. */
  tables: string[];
  createdAt: number;
  lastLoginAt?: number;
}

export type TaskStatus = "todo" | "doing" | "done";

export interface StaffTask {
  id: string;
  title: string;
  notes?: string;
  assigneeId: string; // staff id, or "role:manager" / "role:waiter" for everyone in a role
  priority: "low" | "normal" | "high";
  status: TaskStatus;
  dueAt?: number;
  createdAt: number;
  createdBy: string;
  doneAt?: number;
  doneBy?: string;
}

// ---------------------------------------------------------------- Bookings

export type BookingStatus = "pending" | "confirmed" | "seated" | "completed" | "cancelled" | "no-show";

export interface Booking {
  id: string; // e.g. BK-2001
  name: string;
  phone: string;
  date: string; // yyyy-mm-dd
  time: string; // HH:mm
  guests: number;
  seating: "table" | "majlis" | "any";
  occasion?: string;
  note?: string;
  status: BookingStatus;
  tableId?: string;
  createdAt: number;
  updatedAt?: number;
  trackToken: string;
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
  ingredients: Ingredient[];
  recipes: Recipe[];
  stockMoves: StockMove[];
  staff: StaffMember[];
  rolePermissions: Record<StaffRole, Permission[]>;
  tasks: StaffTask[];
  bookings: Booking[];
  bookingCounter: number;
}

export interface TableDef {
  id: string;
  label: string;
  kind: "table" | "majlis";
  seats: number; // maximum guests
  minSeats?: number; // for a range, e.g. Majlis 6–8
}
