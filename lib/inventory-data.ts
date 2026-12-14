import type { Ingredient, Permission, StaffRole } from "./types";

type Seed = Omit<Ingredient, "stock" | "costPerUnit"> & { costPerUnit?: number };

/**
 * Starter raw-material list for the Dubai Dhaba menu. Stock starts at 0 —
 * enter your actual stock (Inventory → Stock In) and the chef's recipe quantities.
 */
const SEED: Seed[] = [
  // Meat & seafood
  { id: "chicken", name: "Chicken (curry cut / whole)", unit: "kg", reorderLevel: 10, category: "Meat & Seafood" },
  { id: "chicken-boneless", name: "Chicken boneless", unit: "kg", reorderLevel: 5, category: "Meat & Seafood" },
  { id: "mutton", name: "Mutton", unit: "kg", reorderLevel: 8, category: "Meat & Seafood" },
  { id: "lamb-mince", name: "Lamb / mutton mince (keema)", unit: "kg", reorderLevel: 3, category: "Meat & Seafood" },
  { id: "fish", name: "Fish (fillet / whole)", unit: "kg", reorderLevel: 3, category: "Meat & Seafood" },
  // Rice, grains & bread
  { id: "basmati", name: "Basmati rice (long grain)", unit: "kg", reorderLevel: 25, category: "Rice, Grains & Bread" },
  { id: "chickpeas", name: "Chickpeas (kabuli chana)", unit: "kg", reorderLevel: 5, category: "Rice, Grains & Bread" },
  { id: "red-lentils", name: "Red lentils (masoor dal)", unit: "kg", reorderLevel: 2, category: "Rice, Grains & Bread" },
  { id: "bulgur", name: "Bulgur wheat", unit: "kg", reorderLevel: 1, category: "Rice, Grains & Bread" },
  { id: "pita", name: "Pita bread", unit: "pcs", reorderLevel: 50, category: "Rice, Grains & Bread" },
  { id: "khubus", name: "Khubus (Arabic bread)", unit: "pcs", reorderLevel: 60, category: "Rice, Grains & Bread" },
  { id: "rumali", name: "Rumali roti", unit: "pcs", reorderLevel: 40, category: "Rice, Grains & Bread" },
  { id: "puff-pastry", name: "Puff pastry sheets", unit: "packet", reorderLevel: 3, category: "Rice, Grains & Bread" },
  // Dairy & veg protein
  { id: "paneer", name: "Paneer", unit: "kg", reorderLevel: 3, category: "Dairy & Veg Protein" },
  { id: "soya-chaap", name: "Soya chaap sticks", unit: "pcs", reorderLevel: 30, category: "Dairy & Veg Protein" },
  { id: "curd", name: "Curd / yogurt", unit: "kg", reorderLevel: 5, category: "Dairy & Veg Protein" },
  { id: "fresh-cream", name: "Fresh cream", unit: "L", reorderLevel: 2, category: "Dairy & Veg Protein" },
  { id: "milk", name: "Milk", unit: "L", reorderLevel: 10, category: "Dairy & Veg Protein" },
  { id: "butter", name: "Butter / ghee", unit: "kg", reorderLevel: 2, category: "Dairy & Veg Protein" },
  { id: "cream-cheese", name: "Cream cheese / Akkawi", unit: "kg", reorderLevel: 2, category: "Dairy & Veg Protein" },
  // Dessert supplies
  { id: "kataifi", name: "Kataifi (kunafa dough)", unit: "packet", reorderLevel: 10, category: "Dessert Supplies" },
  { id: "pistachio", name: "Pistachio", unit: "kg", reorderLevel: 1, category: "Dessert Supplies" },
  { id: "pistachio-cream", name: "Pistachio cream / spread", unit: "kg", reorderLevel: 1, category: "Dessert Supplies" },
  { id: "chocolate", name: "Chocolate (couverture)", unit: "kg", reorderLevel: 1, category: "Dessert Supplies" },
  { id: "nutella", name: "Nutella", unit: "kg", reorderLevel: 1, category: "Dessert Supplies" },
  { id: "baklava", name: "Baklava (ready, assorted)", unit: "pcs", reorderLevel: 36, category: "Dessert Supplies" },
  { id: "sugar", name: "Sugar", unit: "kg", reorderLevel: 5, category: "Dessert Supplies" },
  { id: "date-syrup", name: "Date syrup", unit: "bottle", reorderLevel: 2, category: "Dessert Supplies" },
  { id: "dates", name: "Dates (premium)", unit: "kg", reorderLevel: 2, category: "Dessert Supplies" },
  { id: "almonds", name: "Almonds", unit: "kg", reorderLevel: 1, category: "Dessert Supplies" },
  // Produce
  { id: "onion", name: "Onion", unit: "kg", reorderLevel: 10, category: "Vegetables & Herbs" },
  { id: "tomato", name: "Tomato", unit: "kg", reorderLevel: 8, category: "Vegetables & Herbs" },
  { id: "potato", name: "Potato", unit: "kg", reorderLevel: 5, category: "Vegetables & Herbs" },
  { id: "garlic", name: "Garlic", unit: "kg", reorderLevel: 2, category: "Vegetables & Herbs" },
  { id: "cucumber", name: "Cucumber", unit: "kg", reorderLevel: 3, category: "Vegetables & Herbs" },
  { id: "lettuce", name: "Lettuce / salad leaves", unit: "kg", reorderLevel: 2, category: "Vegetables & Herbs" },
  { id: "eggplant", name: "Eggplant (brinjal)", unit: "kg", reorderLevel: 2, category: "Vegetables & Herbs" },
  { id: "capsicum", name: "Capsicum / red pepper", unit: "kg", reorderLevel: 2, category: "Vegetables & Herbs" },
  { id: "beetroot", name: "Beetroot", unit: "kg", reorderLevel: 1, category: "Vegetables & Herbs" },
  { id: "lemon", name: "Lemon", unit: "pcs", reorderLevel: 50, category: "Vegetables & Herbs" },
  { id: "mint", name: "Mint", unit: "bunch", reorderLevel: 10, category: "Vegetables & Herbs" },
  { id: "parsley", name: "Parsley / coriander", unit: "bunch", reorderLevel: 10, category: "Vegetables & Herbs" },
  // Pantry & spices
  { id: "tahini", name: "Tahini", unit: "kg", reorderLevel: 2, category: "Pantry & Spices" },
  { id: "olive-oil", name: "Olive oil", unit: "L", reorderLevel: 2, category: "Pantry & Spices" },
  { id: "cooking-oil", name: "Cooking oil", unit: "L", reorderLevel: 15, category: "Pantry & Spices" },
  { id: "mandi-spice", name: "Mandi / kabsa spice mix", unit: "kg", reorderLevel: 1, category: "Pantry & Spices" },
  { id: "peri-peri", name: "Peri-peri sauce / spice", unit: "kg", reorderLevel: 1, category: "Pantry & Spices" },
  { id: "mayonnaise", name: "Mayonnaise", unit: "kg", reorderLevel: 2, category: "Pantry & Spices" },
  { id: "saffron", name: "Saffron", unit: "g", reorderLevel: 5, category: "Pantry & Spices" },
  { id: "pomegranate-molasses", name: "Pomegranate molasses", unit: "bottle", reorderLevel: 1, category: "Pantry & Spices" },
  { id: "walnuts", name: "Walnuts", unit: "kg", reorderLevel: 1, category: "Pantry & Spices" },
  { id: "sesame", name: "Sesame seeds", unit: "kg", reorderLevel: 1, category: "Pantry & Spices" },
  { id: "charcoal", name: "Charcoal", unit: "kg", reorderLevel: 20, category: "Pantry & Spices" },
  // Beverages
  { id: "coffee-arabic", name: "Arabic coffee powder", unit: "kg", reorderLevel: 1, category: "Beverages" },
  { id: "tea-leaves", name: "Tea leaves", unit: "kg", reorderLevel: 1, category: "Beverages" },
  { id: "cardamom", name: "Cardamom", unit: "g", reorderLevel: 100, category: "Beverages" },
  { id: "ice-cream", name: "Vanilla ice cream", unit: "L", reorderLevel: 2, category: "Beverages" },
  // Packaging (online orders)
  { id: "container-large", name: "Takeaway container (large)", unit: "pcs", reorderLevel: 50, category: "Packaging" },
  { id: "container-small", name: "Takeaway container (small)", unit: "pcs", reorderLevel: 50, category: "Packaging" },
  { id: "carry-bag", name: "Carry bag", unit: "pcs", reorderLevel: 50, category: "Packaging" },
];

export const DEFAULT_INGREDIENTS: Ingredient[] = SEED.map((s) => ({ ...s, stock: 0, costPerUnit: s.costPerUnit ?? 0 }));

export const INGREDIENT_CATEGORIES = [
  "Meat & Seafood",
  "Rice, Grains & Bread",
  "Dairy & Veg Protein",
  "Dessert Supplies",
  "Vegetables & Herbs",
  "Pantry & Spices",
  "Beverages",
  "Packaging",
  "Other",
];

/** Default recipe multipliers for the preloaded variants (Full = 2 × Half, etc.). */
export const DEFAULT_VARIANT_MULTIPLIERS: Record<string, Record<string, number>> = {
  "sultan-thaal": { s4: 1, s6: 1.5, s8: 2 },
  "al-faham": {
    "classic-half": 1,
    "classic-full": 2,
    "peri-half": 1,
    "peri-full": 2,
    "pepper-half": 1,
    "pepper-full": 2,
    "afghani-half": 1,
    "afghani-full": 2,
  },
};

export const PERMISSIONS: { id: Permission; label: string; hint: string }[] = [
  { id: "viewTables", label: "See tables & live orders", hint: "Table grid, running bills, order status" },
  { id: "resolveCalls", label: "Handle Call-Waiter alerts", hint: "Mark water/cutlery/clean-table requests done" },
  { id: "updateOrders", label: "Update order status", hint: "Preparing → Ready → Served" },
  { id: "collectPayments", label: "Collect payments", hint: "Mark bills paid (Cash / UPI / Counter)" },
  { id: "closeTables", label: "Close tables", hint: "Free a table after the guests leave" },
  { id: "cancelOrders", label: "Cancel orders", hint: "Cancel an order (stock is restored)" },
  { id: "menuStock", label: "Switch dishes In/Out of stock", hint: "1-click sold-out toggle" },
  { id: "inventoryStock", label: "Update inventory stock", hint: "Stock in (purchases), wastage, count corrections" },
  { id: "viewSales", label: "See sales report", hint: "Revenue, top dishes, payment split" },
  { id: "manageBookings", label: "Manage table bookings", hint: "Confirm, assign table, seat, cancel" },
  { id: "manageOnlineOrders", label: "Manage online orders", hint: "Delivery & takeaway orders, payments" },
  { id: "assignTasks", label: "Assign tasks to staff", hint: "Create tasks for waiters" },
];

export const DEFAULT_ROLE_PERMISSIONS: Record<StaffRole, Permission[]> = {
  manager: [
    "viewTables",
    "resolveCalls",
    "updateOrders",
    "collectPayments",
    "closeTables",
    "cancelOrders",
    "menuStock",
    "inventoryStock",
    "viewSales",
    "manageBookings",
    "manageOnlineOrders",
    "assignTasks",
  ],
  waiter: ["viewTables", "resolveCalls", "updateOrders"],
};

export const ROLE_LABEL: Record<StaffRole, string> = { manager: "Manager", waiter: "Waiter" };
