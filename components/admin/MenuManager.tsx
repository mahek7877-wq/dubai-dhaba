"use client";

import { useMemo, useRef, useState } from "react";
import { Image as ImageIcon, Link as LinkIcon, Loader2, Pencil, Plus, Search, Trash2, Upload, X } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/components/ui/Toast";
import { TagChip, VegMark } from "@/components/customer/MenuBits";
import { deleteMenuItem, toggleStock, upsertMenuItem } from "@/lib/actions";
import { cloudImagesEnabled, isValidImageUrl, uploadDishImage } from "@/lib/images";
import { CATEGORIES } from "@/lib/menu-data";
import type { AppState, CategoryId, DishTag, MenuItem, MenuVariant } from "@/lib/types";
import { cn, formatINR, uid } from "@/lib/utils";

const ALL_TAGS: DishTag[] = ["Bestseller", "Chef Special", "Viral", "Spicy", "New"];

function slugify(s: string): string {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 40) || uid("item");
}

export function MenuManager({ state, stockOnly = false }: { state: AppState; stockOnly?: boolean }) {
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<CategoryId | "all">("all");
  const [stock, setStock] = useState<"all" | "in" | "out">("all");
  const [editing, setEditing] = useState<MenuItem | null>(null);
  const [isNew, setIsNew] = useState(false);

  const list = useMemo(
    () =>
      state.menu.filter(
        (m) =>
          (cat === "all" || m.category === cat) &&
          (stock === "all" || (stock === "in" ? m.inStock : !m.inStock)) &&
          (!q || m.name.toLowerCase().includes(q.toLowerCase())),
      ),
    [state.menu, q, cat, stock],
  );
  const outCount = state.menu.filter((m) => !m.inStock).length;

  const newItem = () => {
    setIsNew(true);
    setEditing({
      id: "",
      name: "",
      category: cat === "all" ? "rice" : cat,
      description: "",
      price: 0,
      isVeg: false,
      tags: [],
      prepTime: 15,
      inStock: true,
      spiceCustomizable: false,
    });
  };

  return (
    <div className="space-y-4">
      <div className="card flex flex-wrap items-center gap-2 p-3">
        <div className="relative min-w-[200px] flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-charcoal-400" />
          <input className="input pl-9" placeholder="Search dishes…" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <select className="input w-auto" value={cat} onChange={(e) => setCat(e.target.value as CategoryId | "all")}>
          <option value="all">All categories</option>
          {CATEGORIES.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
        <select className="input w-auto" value={stock} onChange={(e) => setStock(e.target.value as "all" | "in" | "out")}>
          <option value="all">All stock</option>
          <option value="in">In stock</option>
          <option value="out">Out of stock ({outCount})</option>
        </select>
        {!stockOnly && (
          <button className="btn-primary" onClick={newItem}>
            <Plus className="h-4 w-4" /> Add dish
          </button>
        )}
      </div>

      {CATEGORIES.filter((c) => cat === "all" || c.id === cat).map((c) => {
        const items = list.filter((m) => m.category === c.id);
        if (!items.length) return null;
        return (
          <section key={c.id} className="card overflow-hidden">
            <h2 className="border-b border-charcoal-100 bg-emerald-900 px-4 py-2.5 font-display font-bold text-gold-300">
              {c.name} <span className="text-xs font-normal text-white/60">({items.length})</span>
            </h2>
            <ul className="divide-y divide-charcoal-100">
              {items.map((m) => (
                <li key={m.id} className={cn("flex flex-wrap items-center gap-3 px-4 py-3", !m.inStock && "bg-charcoal-50")}>
                  <button
                    className="relative h-12 w-12 shrink-0 overflow-hidden rounded-lg bg-charcoal-100 ring-1 ring-charcoal-200"
                    title={m.image ? "Change photo" : "Add photo"}
                    disabled={stockOnly}
                    onClick={() => {
                      setIsNew(false);
                      setEditing({ ...m, tags: [...m.tags], variants: m.variants?.map((v) => ({ ...v })) });
                    }}
                  >
                    {m.image ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={m.image} alt="" loading="lazy" className="h-full w-full object-cover" />
                    ) : (
                      <ImageIcon className="mx-auto h-5 w-5 text-charcoal-400" />
                    )}
                  </button>
                  <VegMark veg={m.isVeg} />
                  <div className="min-w-[180px] flex-1">
                    <p className={cn("font-semibold", !m.inStock && "text-charcoal-400 line-through")}>{m.name}</p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-charcoal-600">
                      {m.variants?.length ? (
                        <span>{m.variants.map((v) => `${v.name} ${formatINR(v.price)}`).join(" · ")}</span>
                      ) : (
                        <span className="font-semibold text-emerald-900">{formatINR(m.price)}</span>
                      )}
                      <span className="text-charcoal-400">· {m.prepTime} min</span>
                      {m.tags.map((t) => (
                        <TagChip key={t} tag={t} />
                      ))}
                    </div>
                  </div>
                  <button
                    onClick={() => toggleStock(m.id)}
                    className={cn(
                      "flex items-center gap-2 rounded-full px-3 py-1.5 text-xs font-bold ring-1 transition",
                      m.inStock ? "bg-emerald-50 text-emerald-800 ring-emerald-600" : "bg-red-50 text-red-700 ring-red-400",
                    )}
                    aria-pressed={m.inStock}
                    title="Toggle stock"
                  >
                    <span className={cn("relative h-4 w-7 rounded-full transition", m.inStock ? "bg-emerald-600" : "bg-red-400")}>
                      <span className={cn("absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all", m.inStock ? "left-3.5" : "left-0.5")} />
                    </span>
                    {m.inStock ? "In stock" : m.autoDisabled ? "Out (ingredients)" : "Out of stock"}
                  </button>
                  {!stockOnly && (
                  <button
                    className="rounded-lg p-2 text-charcoal-600 hover:bg-charcoal-100"
                    onClick={() => {
                      setIsNew(false);
                      setEditing({ ...m, tags: [...m.tags], variants: m.variants?.map((v) => ({ ...v })) });
                    }}
                    aria-label={`Edit ${m.name}`}
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  )}
                </li>
              ))}
            </ul>
          </section>
        );
      })}
      {list.length === 0 && <p className="py-10 text-center text-charcoal-400">No dishes match the filters.</p>}

      {editing && <EditDish item={editing} isNew={isNew} existingIds={state.menu.map((m) => m.id)} onClose={() => setEditing(null)} />}
    </div>
  );
}

function DishImageField({ value, dishId, onChange }: { value?: string; dishId: string; onChange: (v: string | undefined) => void }) {
  const toast = useToast();
  const inputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [showUrl, setShowUrl] = useState(false);
  const [url, setUrl] = useState("");

  const pick = async (file?: File | null) => {
    if (!file) return;
    setBusy(true);
    try {
      const out = await uploadDishImage(file, dishId);
      onChange(out);
      toast("success", "Photo uploaded", cloudImagesEnabled ? "Click Save dish to publish it." : "Saved in this browser (demo mode).");
    } catch (e) {
      toast("error", "Photo upload failed", e instanceof Error ? e.message : undefined);
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const applyUrl = () => {
    if (!isValidImageUrl(url)) return toast("error", "Enter a valid https:// image link");
    onChange(url.trim());
    setUrl("");
    setShowUrl(false);
  };

  return (
    <div>
      <label className="label">Dish photo</label>
      <div
        className="flex flex-col gap-3 rounded-2xl bg-charcoal-50 p-3 sm:flex-row sm:items-center"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void pick(e.dataTransfer.files?.[0]);
        }}
      >
        <div className="relative h-32 w-full shrink-0 overflow-hidden rounded-xl bg-white ring-1 ring-charcoal-200 sm:w-44">
          {value ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={value} alt="Dish" className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full flex-col items-center justify-center text-charcoal-400">
              <ImageIcon className="h-8 w-8" />
              <span className="mt-1 text-[11px]">No photo</span>
            </div>
          )}
          {busy && (
            <div className="absolute inset-0 flex items-center justify-center bg-white/80">
              <Loader2 className="h-6 w-6 animate-spin text-emerald-800" />
            </div>
          )}
        </div>
        <div className="flex-1 space-y-2">
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-primary" disabled={busy} onClick={() => inputRef.current?.click()}>
              <Upload className="h-4 w-4" /> {value ? "Change photo" : "Upload photo"}
            </button>
            {value && (
              <button type="button" className="btn-ghost" disabled={busy} onClick={() => onChange(undefined)}>
                <Trash2 className="h-4 w-4" /> Remove
              </button>
            )}
            <button type="button" className="btn-ghost" onClick={() => setShowUrl((s) => !s)}>
              <LinkIcon className="h-4 w-4" /> Paste link
            </button>
          </div>
          {showUrl && (
            <div className="flex gap-2">
              <input className="input" placeholder="https://…/photo.jpg" value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === "Enter" && applyUrl()} />
              <button type="button" className="btn-gold" onClick={applyUrl}>
                Use
              </button>
            </div>
          )}
          <p className="text-[11px] text-charcoal-400">
            Take a photo with the phone camera or choose from the gallery (you can also drag &amp; drop). It is compressed automatically so the menu loads fast.
          </p>
        </div>
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={(e) => void pick(e.target.files?.[0])} />
      </div>
    </div>
  );
}

function EditDish({ item, isNew, existingIds, onClose }: { item: MenuItem; isNew: boolean; existingIds: string[]; onClose: () => void }) {
  const toast = useToast();
  const [d, setD] = useState<MenuItem>(item);
  const [hasVariants, setHasVariants] = useState(!!item.variants?.length);
  const set = <K extends keyof MenuItem>(k: K, v: MenuItem[K]) => setD((x) => ({ ...x, [k]: v }));

  const setVariant = (i: number, patch: Partial<MenuVariant>) =>
    setD((x) => ({ ...x, variants: (x.variants ?? []).map((v, j) => (j === i ? { ...v, ...patch } : v)) }));

  const save = async () => {
    if (!d.name.trim()) return toast("error", "Dish name is required");
    const variants = hasVariants ? (d.variants ?? []).filter((v) => v.name.trim() && v.price > 0) : undefined;
    if (hasVariants && !variants?.length) return toast("error", "Add at least one option with a price");
    if (!hasVariants && !(d.price > 0)) return toast("error", "Enter a valid ₹ price");
    let id = d.id;
    if (isNew) {
      id = slugify(d.name);
      while (existingIds.includes(id)) id = `${slugify(d.name)}-${uid().slice(0, 4)}`;
    }
    const out: MenuItem = {
      ...d,
      id,
      name: d.name.trim(),
      description: d.description.trim(),
      price: hasVariants ? Math.min(...variants!.map((v) => v.price)) : Math.round(d.price),
      variants: variants?.map((v) => ({ ...v, name: v.name.trim(), price: Math.round(v.price) })),
      prepTime: Math.max(1, Math.round(d.prepTime)),
    };
    await upsertMenuItem(out);
    toast("success", isNew ? "Dish added" : "Dish updated", out.name);
    onClose();
  };

  const remove = async () => {
    if (!window.confirm(`Delete "${d.name}" from the menu? This cannot be undone.`)) return;
    await deleteMenuItem(d.id);
    toast("success", "Dish deleted", d.name);
    onClose();
  };

  return (
    <Modal
      open
      onClose={onClose}
      sheet={false}
      size="lg"
      title={isNew ? "Add new dish" : `Edit: ${item.name}`}
      footer={
        <div className="flex items-center gap-2">
          {!isNew && (
            <button className="btn-danger" onClick={remove}>
              <Trash2 className="h-4 w-4" /> Delete
            </button>
          )}
          <button className="btn-ghost ml-auto" onClick={onClose}>
            Cancel
          </button>
          <button className="btn-primary" onClick={save}>
            Save dish
          </button>
        </div>
      }
    >
      <div className="grid gap-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <DishImageField value={d.image} dishId={d.id || slugify(d.name || "dish")} onChange={(v) => set("image", v)} />
        </div>
        <div className="md:col-span-2">
          <label className="label">Dish name</label>
          <input className="input" value={d.name} onChange={(e) => set("name", e.target.value)} placeholder="e.g. Chicken Mandi" />
        </div>
        <div>
          <label className="label">Category</label>
          <select className="input" value={d.category} onChange={(e) => set("category", e.target.value as CategoryId)}>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="label">Prep time (min)</label>
            <input className="input" type="number" min={1} value={d.prepTime} onChange={(e) => set("prepTime", Number(e.target.value))} />
          </div>
          <div>
            <label className="label">Type</label>
            <div className="flex overflow-hidden rounded-xl ring-1 ring-charcoal-200">
              <button className={cn("flex-1 py-2.5 text-xs font-bold", d.isVeg ? "bg-green-600 text-white" : "bg-white")} onClick={() => set("isVeg", true)}>
                Veg
              </button>
              <button className={cn("flex-1 py-2.5 text-xs font-bold", !d.isVeg ? "bg-red-700 text-white" : "bg-white")} onClick={() => set("isVeg", false)}>
                Non-Veg
              </button>
            </div>
          </div>
        </div>
        <div className="md:col-span-2">
          <label className="label">Description</label>
          <textarea className="input min-h-[70px]" value={d.description} onChange={(e) => set("description", e.target.value)} />
        </div>
        <div className="md:col-span-2">
          <label className="label">Tags</label>
          <div className="flex flex-wrap gap-2">
            {ALL_TAGS.map((t) => {
              const on = d.tags.includes(t);
              return (
                <button
                  key={t}
                  onClick={() => set("tags", on ? d.tags.filter((x) => x !== t) : [...d.tags, t])}
                  className={cn("rounded-full px-3 py-1 text-xs font-semibold ring-1", on ? "bg-emerald-800 text-white ring-emerald-800" : "bg-white ring-charcoal-200")}
                >
                  {t}
                </button>
              );
            })}
          </div>
        </div>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" className="h-4 w-4 accent-emerald-800" checked={!!d.spiceCustomizable} onChange={(e) => set("spiceCustomizable", e.target.checked)} />
          Customer can choose spice level
        </label>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" className="h-4 w-4 accent-emerald-800" checked={d.inStock} onChange={(e) => set("inStock", e.target.checked)} />
          In stock
        </label>

        <div className="rounded-2xl bg-charcoal-50 p-4 md:col-span-2">
          <div className="mb-3 flex items-center gap-3">
            <label className="flex items-center gap-2 text-sm font-bold">
              <input
                type="checkbox"
                className="h-4 w-4 accent-emerald-800"
                checked={hasVariants}
                onChange={(e) => {
                  setHasVariants(e.target.checked);
                  if (e.target.checked && !d.variants?.length) set("variants", [{ id: uid("v"), name: "Half", price: d.price || 0 }]);
                }}
              />
              Has options / sizes (Half-Full, Serves 4-6-8…)
            </label>
          </div>
          {!hasVariants ? (
            <div className="max-w-[200px]">
              <label className="label">Price (₹)</label>
              <input className="input" type="number" min={0} value={d.price} onChange={(e) => set("price", Number(e.target.value))} />
            </div>
          ) : (
            <div className="space-y-2">
              {(d.variants ?? []).map((v, i) => (
                <div key={v.id} className="flex items-center gap-2">
                  <input className="input flex-1" placeholder="Option name" value={v.name} onChange={(e) => setVariant(i, { name: e.target.value })} />
                  <div className="relative w-32">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-sm text-charcoal-400">₹</span>
                    <input className="input pl-7" type="number" min={0} value={v.price} onChange={(e) => setVariant(i, { price: Number(e.target.value) })} />
                  </div>
                  <button className="rounded-lg p-2 text-charcoal-400 hover:bg-white hover:text-red-600" onClick={() => set("variants", (d.variants ?? []).filter((_, j) => j !== i))} aria-label="Remove option">
                    <X className="h-4 w-4" />
                  </button>
                </div>
              ))}
              <button className="btn-ghost py-2 text-xs" onClick={() => set("variants", [...(d.variants ?? []), { id: uid("v"), name: "", price: 0 }])}>
                <Plus className="h-3.5 w-3.5" /> Add option
              </button>
            </div>
          )}
        </div>
      </div>
    </Modal>
  );
}
