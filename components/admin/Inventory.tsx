"use client";

import { useMemo, useState } from "react";
import { AlertTriangle, BookOpen, ChefHat, ClipboardCheck, History, Minus, PackagePlus, Pencil, Plus, Search, Trash2, X } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { VegMark } from "@/components/customer/MenuBits";
import { deleteIngredient, moveStock, saveRecipe, setStockCount, upsertIngredient, upsertMenuItem } from "@/lib/actions";
import { INGREDIENT_CATEGORIES } from "@/lib/inventory-data";
import { canMake, dishCost, fmtQty, hasRecipe, isLow, recipeFor, stockValue } from "@/lib/inventory";
import { CATEGORIES } from "@/lib/menu-data";
import type { AppState, Ingredient, MenuItem, Recipe, StockMoveType, StockUnit } from "@/lib/types";
import { cn, formatINR, formatTime, uid } from "@/lib/utils";

const UNITS: StockUnit[] = ["kg", "g", "L", "ml", "pcs", "packet", "box", "bottle", "dozen", "tin", "bunch"];
type View = "stock" | "recipes" | "history";

export function Inventory({ state, mode = "owner", by = "Owner" }: { state: AppState; mode?: "owner" | "staff"; by?: string }) {
  const [view, setView] = useState<View>("stock");
  const owner = mode === "owner";
  const low = state.ingredients.filter(isLow);
  const recipesSet = state.menu.filter((m) => hasRecipe(recipeFor(state, m.id))).length;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Kpi label="Raw materials" value={state.ingredients.length} />
        <Kpi label="Low / out of stock" value={low.length} alert={low.length > 0} />
        <Kpi label="Recipes filled" value={`${recipesSet}/${state.menu.length}`} />
        {owner ? <Kpi label="Stock value" value={formatINR(stockValue(state))} /> : <Kpi label="Updated by" value={by} />}
      </div>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: "stock", label: "Stock", icon: PackagePlus },
            ...(owner ? [{ id: "recipes", label: "Recipes (dish ingredients)", icon: BookOpen }] : []),
            { id: "history", label: "Stock history", icon: History },
          ] as { id: View; label: string; icon: React.ComponentType<{ className?: string }> }[]
        ).map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setView(t.id)}
              className={cn("btn", view === t.id ? "bg-emerald-800 text-white" : "bg-white text-charcoal-700 ring-1 ring-charcoal-200")}
            >
              <Icon className="h-4 w-4" /> {t.label}
            </button>
          );
        })}
      </div>

      {view === "stock" && <StockView state={state} owner={owner} by={by} />}
      {view === "recipes" && owner && <RecipesView state={state} />}
      {view === "history" && <HistoryView state={state} />}
    </div>
  );
}

function Kpi({ label, value, alert }: { label: string; value: React.ReactNode; alert?: boolean }) {
  return (
    <div className={cn("card p-4", alert && "bg-red-50 ring-red-300")}>
      <p className="text-xs font-semibold uppercase tracking-wide text-charcoal-400">{label}</p>
      <p className={cn("mt-1 font-display text-2xl font-extrabold", alert ? "text-red-700" : "text-emerald-900")}>{value}</p>
    </div>
  );
}

// ================================================================== Stock

type MoveKind = "purchase" | "wastage" | "count";

function StockView({ state, owner, by }: { state: AppState; owner: boolean; by: string }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState("all");
  const [lowOnly, setLowOnly] = useState(false);
  const [move, setMove] = useState<{ ing: Ingredient; kind: MoveKind } | null>(null);
  const [edit, setEdit] = useState<Ingredient | null>(null);
  const [isNew, setIsNew] = useState(false);

  const usedIn = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of state.recipes) for (const i of r.ingredients) map.set(i.ingredientId, (map.get(i.ingredientId) ?? 0) + 1);
    return map;
  }, [state.recipes]);

  const list = state.ingredients
    .filter((i) => (cat === "all" || i.category === cat) && (!lowOnly || isLow(i)) && (!q || i.name.toLowerCase().includes(q.toLowerCase())))
    .sort((a, b) => Number(isLow(b)) - Number(isLow(a)) || a.category.localeCompare(b.category) || a.name.localeCompare(b.name));
  const cats = [...new Set(state.ingredients.map((i) => i.category))];

  return (
    <div className="space-y-3">
      <div className="card flex flex-wrap items-center gap-2 p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-400" />
          <input className="input pl-9" placeholder="Search raw material…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input w-auto" value={cat} onChange={(e) => setCat(e.target.value)}>
          <option value="all">All categories</option>
          {cats.map((c) => (
            <option key={c}>{c}</option>
          ))}
        </select>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input type="checkbox" className="h-4 w-4 accent-red-600" checked={lowOnly} onChange={(e) => setLowOnly(e.target.checked)} /> Low stock only
        </label>
        {owner && (
          <button
            className="btn-primary"
            onClick={() => {
              setIsNew(true);
              setEdit({ id: "", name: "", unit: "kg", stock: 0, reorderLevel: 1, costPerUnit: 0, category: cat === "all" ? "Other" : cat });
            }}
          >
            <Plus className="h-4 w-4" /> Add raw material
          </button>
        )}
      </div>

      <div className="card overflow-x-auto">
        <table className="w-full min-w-[720px] text-sm">
          <thead>
            <tr className="border-b border-charcoal-100 text-left text-xs uppercase tracking-wide text-charcoal-400">
              <th className="px-4 py-2.5">Raw material</th>
              <th>In stock</th>
              <th>Alert at</th>
              {owner && <th>Cost / unit</th>}
              <th>Used in</th>
              <th className="pr-4 text-right">Update</th>
            </tr>
          </thead>
          <tbody>
            {list.map((i) => {
              const lowNow = isLow(i);
              return (
                <tr key={i.id} className={cn("border-b border-charcoal-50", lowNow && "bg-red-50/60")}>
                  <td className="px-4 py-2.5">
                    <p className="font-semibold">{i.name}</p>
                    <p className="text-[11px] text-charcoal-400">
                      {i.category}
                      {i.supplier ? ` · ${i.supplier}` : ""}
                    </p>
                  </td>
                  <td>
                    <span className={cn("font-bold", i.stock <= 0 ? "text-red-700" : lowNow ? "text-red-600" : "text-emerald-900")}>
                      {fmtQty(i.stock)} {i.unit}
                    </span>
                    {lowNow && (
                      <span className="ml-2 inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-bold text-red-700">
                        <AlertTriangle className="h-3 w-3" /> {i.stock <= 0 ? "OUT" : "LOW"}
                      </span>
                    )}
                  </td>
                  <td className="text-charcoal-600">
                    {fmtQty(i.reorderLevel)} {i.unit}
                  </td>
                  {owner && <td className="text-charcoal-600">{i.costPerUnit ? `${formatINR(i.costPerUnit)}/${i.unit}` : "—"}</td>}
                  <td className="text-charcoal-600">{usedIn.get(i.id) ? `${usedIn.get(i.id)} dish${usedIn.get(i.id)! > 1 ? "es" : ""}` : "—"}</td>
                  <td className="pr-4">
                    <div className="flex justify-end gap-1">
                      <button className="btn bg-emerald-50 px-2.5 py-1.5 text-xs text-emerald-800 ring-1 ring-emerald-600/40" onClick={() => setMove({ ing: i, kind: "purchase" })}>
                        <Plus className="h-3.5 w-3.5" /> Stock in
                      </button>
                      <button className="btn bg-white px-2.5 py-1.5 text-xs ring-1 ring-charcoal-200" onClick={() => setMove({ ing: i, kind: "wastage" })} title="Wastage / spoilage">
                        <Minus className="h-3.5 w-3.5" /> Waste
                      </button>
                      <button className="btn bg-white px-2.5 py-1.5 text-xs ring-1 ring-charcoal-200" onClick={() => setMove({ ing: i, kind: "count" })} title="Physical count">
                        <ClipboardCheck className="h-3.5 w-3.5" /> Count
                      </button>
                      {owner && (
                        <button
                          className="rounded-lg p-1.5 text-charcoal-600 hover:bg-charcoal-100"
                          onClick={() => {
                            setIsNew(false);
                            setEdit({ ...i });
                          }}
                          aria-label={`Edit ${i.name}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {list.length === 0 && <p className="py-10 text-center text-sm text-charcoal-400">Nothing matches.</p>}
      </div>

      {move && <MoveModal ing={move.ing} kind={move.kind} by={by} onClose={() => setMove(null)} />}
      {edit && <IngredientModal ing={edit} isNew={isNew} existing={state.ingredients} onClose={() => setEdit(null)} />}
    </div>
  );
}

function MoveModal({ ing, kind, by, onClose }: { ing: Ingredient; kind: MoveKind; by: string; onClose: () => void }) {
  const toast = useToast();
  const [qty, setQty] = useState("");
  const [note, setNote] = useState("");
  const [cost, setCost] = useState(ing.costPerUnit ? String(ing.costPerUnit) : "");
  const [busy, setBusy] = useState(false);
  const title = kind === "purchase" ? `Stock in — ${ing.name}` : kind === "wastage" ? `Wastage — ${ing.name}` : `Physical count — ${ing.name}`;

  const save = async () => {
    const n = Number(qty);
    if (!(n >= 0) || qty.trim() === "" || (kind !== "count" && n <= 0)) return toast("error", "Enter a valid quantity");
    setBusy(true);
    try {
      if (kind === "count") await setStockCount(ing.id, n, by);
      else await moveStock(ing.id, kind, n, note, by, kind === "purchase" ? Number(cost) || undefined : undefined);
      toast("success", kind === "purchase" ? "Stock added" : kind === "wastage" ? "Wastage recorded" : "Stock count saved", `${ing.name}`);
      onClose();
    } catch (e) {
      toast("error", "Couldn't save", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title={title}
      footer={
        <button className={kind === "wastage" ? "btn-danger w-full" : "btn-primary w-full"} onClick={save} disabled={busy}>
          {kind === "purchase" ? "Add to stock" : kind === "wastage" ? "Remove from stock" : "Save count"}
        </button>
      }
    >
      <div className="space-y-3">
        <p className="rounded-xl bg-charcoal-50 p-3 text-sm">
          Current stock: <b>{fmtQty(ing.stock)} {ing.unit}</b>
        </p>
        <div>
          <label className="label">{kind === "count" ? `Counted on shelf (${ing.unit})` : `Quantity (${ing.unit})`}</label>
          <input className="input text-lg font-bold" type="number" inputMode="decimal" min={0} step="any" autoFocus value={qty} onChange={(e) => setQty(e.target.value)} />
        </div>
        {kind === "purchase" && (
          <div>
            <label className="label">Price per {ing.unit} (₹, optional)</label>
            <input className="input" type="number" inputMode="decimal" min={0} step="any" value={cost} onChange={(e) => setCost(e.target.value)} />
          </div>
        )}
        {kind !== "count" && (
          <div>
            <label className="label">{kind === "purchase" ? "Supplier / bill no. (optional)" : "Reason (optional)"}</label>
            <input className="input" value={note} maxLength={120} onChange={(e) => setNote(e.target.value)} placeholder={kind === "purchase" ? "e.g. Bill #4521, Al-Noor Traders" : "e.g. Spoiled, dropped"} />
          </div>
        )}
        {kind === "count" && <p className="text-xs text-charcoal-400">The difference is logged as an adjustment in Stock history.</p>}
      </div>
    </Modal>
  );
}

function IngredientModal({ ing, isNew, existing, onClose }: { ing: Ingredient; isNew: boolean; existing: Ingredient[]; onClose: () => void }) {
  const toast = useToast();
  const [d, setD] = useState<Ingredient>(ing);
  const set = <K extends keyof Ingredient>(k: K, v: Ingredient[K]) => setD((x) => ({ ...x, [k]: v }));

  const save = async () => {
    const name = d.name.trim();
    if (name.length < 2) return toast("error", "Enter a name");
    if (existing.some((x) => x.id !== d.id && x.name.toLowerCase() === name.toLowerCase())) return toast("error", "This raw material already exists");
    const id = isNew ? `${name.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30)}-${uid().slice(0, 4)}` : d.id;
    await upsertIngredient({ ...d, id, name, reorderLevel: Math.max(0, Number(d.reorderLevel) || 0), costPerUnit: Math.max(0, Number(d.costPerUnit) || 0), stock: isNew ? 0 : d.stock });
    toast("success", isNew ? "Raw material added" : "Saved", name);
    onClose();
  };

  const remove = async () => {
    if (!window.confirm(`Delete "${d.name}"? It will also be removed from all recipes.`)) return;
    await deleteIngredient(d.id);
    toast("success", "Deleted", d.name);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      sheet={false}
      title={isNew ? "Add raw material" : `Edit: ${ing.name}`}
      footer={
        <div className="flex gap-2">
          {!isNew && (
            <button className="btn-danger" onClick={remove}>
              <Trash2 className="h-4 w-4" /> Delete
            </button>
          )}
          <button className="btn-ghost ml-auto" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" onClick={save}>
            Save
          </button>
        </div>
      }
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <label className="label">Name</label>
          <input className="input" value={d.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Kataifi (kunafa dough)" />
        </div>
        <div>
          <label className="label">Unit</label>
          <select className="input" value={d.unit} onChange={(e) => set("unit", e.target.value as StockUnit)}>
            {UNITS.map((u) => (
              <option key={u}>{u}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Category</label>
          <select className="input" value={d.category} onChange={(e) => set("category", e.target.value)}>
            {[...new Set([...INGREDIENT_CATEGORIES, d.category])].map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </div>
        <div>
          <label className="label">Low-stock alert at ({d.unit})</label>
          <input className="input" type="number" min={0} step="any" value={d.reorderLevel} onChange={(e) => set("reorderLevel", Number(e.target.value))} />
        </div>
        <div>
          <label className="label">Cost per {d.unit} (₹)</label>
          <input className="input" type="number" min={0} step="any" value={d.costPerUnit} onChange={(e) => set("costPerUnit", Number(e.target.value))} />
        </div>
        <div className="sm:col-span-2">
          <label className="label">Supplier (optional)</label>
          <input className="input" value={d.supplier ?? ""} onChange={(e) => set("supplier", e.target.value)} />
        </div>
        {isNew && <p className="text-xs text-charcoal-400 sm:col-span-2">After saving, use “Stock in” to enter the quantity you have.</p>}
      </div>
    </Modal>
  );
}

// ================================================================== Recipes

function RecipesView({ state }: { state: AppState }) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<"all" | "missing" | "set">("all");
  const [editing, setEditing] = useState<MenuItem | null>(null);

  const items = state.menu.filter((m) => {
    const set = hasRecipe(recipeFor(state, m.id));
    return (filter === "all" || (filter === "set" ? set : !set)) && (!q || m.name.toLowerCase().includes(q.toLowerCase()));
  });

  return (
    <div className="space-y-3">
      <div className="card flex flex-wrap items-center gap-2 p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-400" />
          <input className="input pl-9" placeholder="Search dish…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="flex overflow-hidden rounded-xl ring-1 ring-charcoal-200">
          {(["all", "missing", "set"] as const).map((f) => (
            <button key={f} onClick={() => setFilter(f)} className={cn("px-3 py-2.5 text-xs font-bold", filter === f ? "bg-emerald-800 text-white" : "bg-white")}>
              {f === "all" ? "All dishes" : f === "missing" ? "Recipe missing" : "Recipe filled"}
            </button>
          ))}
        </div>
      </div>
      <p className="rounded-xl bg-gold-50 p-3 text-xs text-gold-700">
        Ask the chef how much raw material a batch uses — e.g. <b>10 Kunafa = 20 packets kataifi + 1 kg cream cheese</b>. Every order then deducts stock
        automatically, and a dish shows <b>Sold out</b> on the customer menu when its ingredients run out
        {state.settings.autoStockFromInventory ? "" : " (turn this on in Settings)"}.
      </p>

      {CATEGORIES.map((c) => {
        const list = items.filter((m) => m.category === c.id);
        if (!list.length) return null;
        return (
          <section key={c.id} className="card overflow-hidden">
            <h3 className="border-b border-charcoal-100 bg-emerald-900 px-4 py-2.5 font-display font-bold text-gold-300">{c.name}</h3>
            <ul className="divide-y divide-charcoal-100">
              {list.map((m) => {
                const r = recipeFor(state, m.id);
                const set = hasRecipe(r);
                const n = canMake(state, m.id);
                const cost = dishCost(state, m.id);
                const margin = cost !== null && m.price ? Math.round(((m.price - cost) / m.price) * 100) : null;
                return (
                  <li key={m.id}>
                    <button onClick={() => setEditing(m)} className="flex w-full flex-wrap items-center gap-3 px-4 py-3 text-left hover:bg-charcoal-50">
                      <VegMark veg={m.isVeg} />
                      <div className="min-w-[180px] flex-1">
                        <p className="font-semibold">{m.name}</p>
                        <p className="text-xs text-charcoal-400">
                          {set
                            ? `${r!.ingredients.length} ingredient${r!.ingredients.length > 1 ? "s" : ""} · batch of ${r!.batchQty}`
                            : "No ingredients yet — tap to add"}
                        </p>
                      </div>
                      {set ? (
                        <>
                          <span className={cn("chip", (n ?? 0) < 1 ? "bg-red-100 text-red-700" : (n ?? 0) < 10 ? "bg-gold-100 text-gold-700" : "bg-emerald-50 text-emerald-800")}>
                            Can make: {n}
                          </span>
                          {cost !== null && (
                            <span className="chip bg-charcoal-100 text-charcoal-700">
                              Cost {formatINR(cost)}
                              {margin !== null ? ` · ${margin}% margin` : ""}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="chip bg-gold-100 text-gold-700">Recipe missing</span>
                      )}
                      {m.autoDisabled && <span className="chip bg-red-600 text-white">Auto sold-out</span>}
                      <Pencil className="h-4 w-4 text-charcoal-400" />
                    </button>
                  </li>
                );
              })}
            </ul>
          </section>
        );
      })}
      {editing && <RecipeModal item={editing} state={state} onClose={() => setEditing(null)} />}
    </div>
  );
}

function RecipeModal({ item, state, onClose }: { item: MenuItem; state: AppState; onClose: () => void }) {
  const toast = useToast();
  const existing = recipeFor(state, item.id);
  const [batch, setBatch] = useState(String(existing?.batchQty ?? 1));
  const [rows, setRows] = useState<{ key: string; ingredientId: string; qty: string }[]>(
    (existing?.ingredients ?? []).map((i) => ({ key: uid(), ingredientId: i.ingredientId, qty: String(i.qty) })),
  );
  const [notes, setNotes] = useState(existing?.notes ?? "");
  const [mult, setMult] = useState<Record<string, string>>(Object.fromEntries((item.variants ?? []).map((v) => [v.id, String(v.recipeMultiplier ?? 1)])));
  const [busy, setBusy] = useState(false);

  const ingById = (id: string) => state.ingredients.find((i) => i.id === id);
  const batchN = Number(batch) || 0;

  const save = async () => {
    if (!(batchN >= 1)) return toast("error", "Enter how many portions this recipe makes (at least 1)");
    const ingredients = rows.filter((r) => r.ingredientId && Number(r.qty) > 0).map((r) => ({ ingredientId: r.ingredientId, qty: Number(r.qty) }));
    const ids = ingredients.map((i) => i.ingredientId);
    if (new Set(ids).size !== ids.length) return toast("error", "Each raw material can appear only once");
    setBusy(true);
    try {
      const recipe: Recipe = { itemId: item.id, batchQty: batchN, ingredients, notes: notes.trim() || undefined };
      await saveRecipe(recipe);
      if (item.variants?.length) {
        await upsertMenuItem({
          ...item,
          variants: item.variants.map((v) => ({ ...v, recipeMultiplier: Math.max(0.1, Number(mult[v.id]) || 1) })),
        });
      }
      toast("success", "Recipe saved", item.name);
      onClose();
    } catch (e) {
      toast("error", "Couldn't save", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
    }
  };

  const grouped = INGREDIENT_CATEGORIES.map((c) => ({ c, list: state.ingredients.filter((i) => i.category === c) })).filter((g) => g.list.length);
  const others = state.ingredients.filter((i) => !INGREDIENT_CATEGORIES.includes(i.category));

  return (
    <Modal
      open
      onClose={onClose}
      sheet={false}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          <ChefHat className="h-5 w-5 text-gold-500" /> Recipe: {item.name}
        </span>
      }
      footer={
        <div className="flex gap-2">
          <button className="btn-ghost ml-auto" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" onClick={save} disabled={busy}>
            Save recipe
          </button>
        </div>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-emerald-50 p-3 text-sm font-semibold text-emerald-900">
          This recipe makes
          <input className="input w-24 text-center font-bold" type="number" min={1} value={batch} onChange={(e) => setBatch(e.target.value)} />
          portion{batchN === 1 ? "" : "s"} of {item.variants?.length ? `${item.name} (${item.variants[0].name})` : item.name}, using:
        </div>

        <div className="space-y-2">
          {rows.map((r, idx) => {
            const ing = ingById(r.ingredientId);
            const per = ing && batchN > 0 && Number(r.qty) > 0 ? Number(r.qty) / batchN : null;
            return (
              <div key={r.key} className="flex flex-wrap items-center gap-2 rounded-xl bg-charcoal-50 p-2">
                <select
                  className="input min-w-[200px] flex-1"
                  value={r.ingredientId}
                  onChange={(e) => setRows((rs) => rs.map((x, j) => (j === idx ? { ...x, ingredientId: e.target.value } : x)))}
                >
                  <option value="">Choose raw material…</option>
                  {grouped.map((g) => (
                    <optgroup key={g.c} label={g.c}>
                      {g.list.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} ({i.unit})
                        </option>
                      ))}
                    </optgroup>
                  ))}
                  {others.length > 0 && (
                    <optgroup label="Other">
                      {others.map((i) => (
                        <option key={i.id} value={i.id}>
                          {i.name} ({i.unit})
                        </option>
                      ))}
                    </optgroup>
                  )}
                </select>
                <div className="relative w-36">
                  <input
                    className="input pr-14"
                    type="number"
                    min={0}
                    step="any"
                    placeholder="Qty"
                    value={r.qty}
                    onChange={(e) => setRows((rs) => rs.map((x, j) => (j === idx ? { ...x, qty: e.target.value } : x)))}
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-charcoal-400">{ing?.unit ?? ""}</span>
                </div>
                <span className="w-36 text-[11px] text-charcoal-400">{per !== null ? `= ${fmtQty(Math.round(per * 1000) / 1000)} ${ing!.unit} per portion` : ""}</span>
                <button className="rounded-lg p-2 text-charcoal-400 hover:bg-white hover:text-red-600" onClick={() => setRows((rs) => rs.filter((_, j) => j !== idx))} aria-label="Remove">
                  <X className="h-4 w-4" />
                </button>
              </div>
            );
          })}
          <button className="btn-ghost" onClick={() => setRows((rs) => [...rs, { key: uid(), ingredientId: "", qty: "" }])}>
            <Plus className="h-4 w-4" /> Add raw material
          </button>
          {state.ingredients.length === 0 && <p className="text-xs text-red-600">Add raw materials in the Stock tab first.</p>}
        </div>

        {item.variants && item.variants.length > 0 && (
          <div className="rounded-2xl bg-gold-50 p-3">
            <p className="mb-2 text-sm font-bold text-gold-700">Sizes / options use how many times this recipe?</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {item.variants.map((v) => (
                <label key={v.id} className="flex items-center justify-between gap-2 rounded-xl bg-white px-3 py-2 text-sm ring-1 ring-gold-200">
                  {v.name}
                  <span className="flex items-center gap-1">
                    ×
                    <input
                      className="input w-20 py-1.5 text-center"
                      type="number"
                      min={0.1}
                      step={0.5}
                      value={mult[v.id] ?? "1"}
                      onChange={(e) => setMult((m) => ({ ...m, [v.id]: e.target.value }))}
                    />
                  </span>
                </label>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-gold-700">Example: Al-Faham Half ×1, Full ×2 · Sultan Thaal Serves 4 ×1, Serves 8 ×2.</p>
          </div>
        )}

        <div>
          <label className="label">Chef&apos;s notes (optional)</label>
          <textarea className="input min-h-[60px]" value={notes} maxLength={400} onChange={(e) => setNotes(e.target.value)} placeholder="Method, garnish, plating…" />
        </div>
      </div>
    </Modal>
  );
}

// ================================================================== History

const MOVE_LABEL: Record<StockMoveType, { label: string; cls: string }> = {
  purchase: { label: "Stock in", cls: "bg-emerald-100 text-emerald-800" },
  consumption: { label: "Used (order)", cls: "bg-charcoal-100 text-charcoal-700" },
  wastage: { label: "Wastage", cls: "bg-red-100 text-red-700" },
  adjustment: { label: "Count adjust", cls: "bg-gold-100 text-gold-700" },
  return: { label: "Returned (cancel)", cls: "bg-sky-100 text-sky-700" },
};

function HistoryView({ state }: { state: AppState }) {
  const [type, setType] = useState<StockMoveType | "all" | "manual">("manual");
  const [ingId, setIngId] = useState("all");
  const list = [...state.stockMoves]
    .reverse()
    .filter((m) => (type === "all" || (type === "manual" ? m.type !== "consumption" && m.type !== "return" : m.type === type)) && (ingId === "all" || m.ingredientId === ingId))
    .slice(0, 300);

  return (
    <div className="space-y-3">
      <div className="card flex flex-wrap gap-2 p-3">
        <select className="input w-auto" value={type} onChange={(e) => setType(e.target.value as StockMoveType | "all" | "manual")}>
          <option value="manual">Purchases, wastage & counts</option>
          <option value="all">Everything (incl. order usage)</option>
          {(Object.keys(MOVE_LABEL) as StockMoveType[]).map((t) => (
            <option key={t} value={t}>
              {MOVE_LABEL[t].label}
            </option>
          ))}
        </select>
        <select className="input w-auto" value={ingId} onChange={(e) => setIngId(e.target.value)}>
          <option value="all">All raw materials</option>
          {state.ingredients.map((i) => (
            <option key={i.id} value={i.id}>
              {i.name}
            </option>
          ))}
        </select>
      </div>
      <div className="card divide-y divide-charcoal-100">
        {list.length === 0 && <p className="py-10 text-center text-sm text-charcoal-400">No stock movements yet.</p>}
        {list.map((m) => {
          const ing = state.ingredients.find((i) => i.id === m.ingredientId);
          return (
            <div key={m.id} className="flex flex-wrap items-center gap-3 px-4 py-2.5 text-sm">
              <span className={cn("chip w-28 justify-center", MOVE_LABEL[m.type].cls)}>{MOVE_LABEL[m.type].label}</span>
              <span className="min-w-[160px] flex-1 font-medium">{ing?.name ?? "(deleted)"}</span>
              <span className={cn("w-28 text-right font-bold", m.qty >= 0 ? "text-emerald-800" : "text-red-700")}>
                {m.qty >= 0 ? "+" : ""}
                {fmtQty(m.qty)} {ing?.unit ?? ""}
              </span>
              <span className="w-52 truncate text-xs text-charcoal-400">
                {new Date(m.at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })} {formatTime(m.at)}
                {m.by ? ` · ${m.by}` : ""}
                {m.note ? ` · ${m.note}` : ""}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
