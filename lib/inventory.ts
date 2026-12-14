import type { AppState, CartLine, Ingredient, MenuItem, Recipe, StockMove } from "./types";
import { round2, uid } from "./utils";

const MAX_MOVES = 1500;

export function recipeFor(state: AppState, itemId: string): Recipe | undefined {
  return state.recipes.find((r) => r.itemId === itemId);
}

export function hasRecipe(r?: Recipe): boolean {
  return !!r && r.batchQty > 0 && r.ingredients.some((i) => i.qty > 0);
}

function variantMultiplier(item: MenuItem | undefined, variantId?: string): number {
  if (!item || !variantId) return 1;
  const v = item.variants?.find((x) => x.id === variantId);
  return v?.recipeMultiplier && v.recipeMultiplier > 0 ? v.recipeMultiplier : 1;
}

/** Ingredient quantities needed for the given cart lines. */
export function usageForLines(state: AppState, lines: CartLine[]): Map<string, number> {
  const need = new Map<string, number>();
  for (const l of lines) {
    const r = recipeFor(state, l.itemId);
    if (!hasRecipe(r)) continue;
    const item = state.menu.find((m) => m.id === l.itemId);
    const factor = (l.qty * variantMultiplier(item, l.variantId)) / r!.batchQty;
    for (const ing of r!.ingredients) {
      if (ing.qty <= 0) continue;
      need.set(ing.ingredientId, round4((need.get(ing.ingredientId) ?? 0) + ing.qty * factor));
    }
  }
  return need;
}

function round4(n: number) {
  return Math.round(n * 10000) / 10000;
}

/** How many more portions (base size) of a dish the current stock allows. null = no recipe. */
export function canMake(state: AppState, itemId: string): number | null {
  const r = recipeFor(state, itemId);
  if (!hasRecipe(r)) return null;
  let min = Infinity;
  for (const ing of r!.ingredients) {
    if (ing.qty <= 0) continue;
    const stock = state.ingredients.find((i) => i.id === ing.ingredientId)?.stock ?? 0;
    const perDish = ing.qty / r!.batchQty;
    min = Math.min(min, Math.floor((Math.max(0, stock) + 1e-9) / perDish));
  }
  return min === Infinity ? null : min;
}

/** Throws a readable error if the stock can't cover these lines (only checks dishes with recipes). */
export function shortages(state: AppState, lines: CartLine[]): string[] {
  const need = usageForLines(state, lines);
  const short: string[] = [];
  for (const [id, qty] of need) {
    const ing = state.ingredients.find((i) => i.id === id);
    if (!ing) continue;
    if (ing.stock + 1e-9 < qty) short.push(ing.name);
  }
  return short;
}

export function logMove(state: AppState, move: Omit<StockMove, "id" | "at"> & { at?: number }) {
  state.stockMoves.push({ id: uid("mv"), at: Date.now(), ...move });
  if (state.stockMoves.length > MAX_MOVES) state.stockMoves = state.stockMoves.slice(-MAX_MOVES);
}

/** Deducts stock for an order and returns what was deducted (stored on the order for exact restore). */
export function deductForOrder(state: AppState, lines: CartLine[], orderId: string): { ingredientId: string; qty: number }[] {
  const need = usageForLines(state, lines);
  const out: { ingredientId: string; qty: number }[] = [];
  for (const [id, qty] of need) {
    const ing = state.ingredients.find((i) => i.id === id);
    if (!ing || qty <= 0) continue;
    ing.stock = round4(ing.stock - qty);
    out.push({ ingredientId: id, qty });
    logMove(state, { ingredientId: id, type: "consumption", qty: -qty, orderId, note: `Order ${orderId}` });
  }
  return out;
}

export function restoreForOrder(state: AppState, deducted: { ingredientId: string; qty: number }[] | undefined, orderId: string) {
  for (const d of deducted ?? []) {
    const ing = state.ingredients.find((i) => i.id === d.ingredientId);
    if (!ing) continue;
    ing.stock = round4(ing.stock + d.qty);
    logMove(state, { ingredientId: d.ingredientId, type: "return", qty: d.qty, orderId, note: `Cancelled ${orderId}` });
  }
}

/**
 * Keeps the customer menu honest: dishes whose ingredients ran out are switched to Sold out
 * (marked autoDisabled), and switched back on automatically after a restock.
 * Dishes the owner switched off by hand are never switched on by the system.
 */
export function syncMenuWithStock(state: AppState) {
  if (!state.settings.autoStockFromInventory) return;
  for (const m of state.menu) {
    const n = canMake(state, m.id);
    if (n === null) {
      if (m.autoDisabled) {
        m.autoDisabled = false;
        m.inStock = true;
      }
      continue;
    }
    if (n < 1 && m.inStock) {
      m.inStock = false;
      m.autoDisabled = true;
    } else if (n >= 1 && !m.inStock && m.autoDisabled) {
      m.inStock = true;
      m.autoDisabled = false;
    }
  }
}

export function isLow(i: Ingredient): boolean {
  return i.stock <= i.reorderLevel;
}

export function stockValue(state: AppState): number {
  return round2(state.ingredients.reduce((s, i) => s + Math.max(0, i.stock) * (i.costPerUnit || 0), 0));
}

/** Food cost of one base portion, when all ingredient costs are known. */
export function dishCost(state: AppState, itemId: string): number | null {
  const r = recipeFor(state, itemId);
  if (!hasRecipe(r)) return null;
  let total = 0;
  for (const ing of r!.ingredients) {
    const i = state.ingredients.find((x) => x.id === ing.ingredientId);
    if (!i || !i.costPerUnit) return null;
    total += (ing.qty / r!.batchQty) * i.costPerUnit;
  }
  return round2(total);
}

export function fmtQty(n: number): string {
  if (Number.isInteger(n)) return String(n);
  return (Math.round(n * 1000) / 1000).toString();
}
