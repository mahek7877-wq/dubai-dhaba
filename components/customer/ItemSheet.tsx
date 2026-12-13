"use client";

import { useEffect, useState } from "react";
import { Clock, Minus, Plus } from "lucide-react";
import { Modal } from "@/components/ui/Modal";
import type { CartLine, MenuItem, SpiceLevel } from "@/lib/types";
import { cn, formatINR, uid } from "@/lib/utils";
import { TagChip, VegMark } from "./MenuBits";

const SPICE: SpiceLevel[] = ["Mild", "Medium", "Spicy", "Extra Spicy"];
const QUICK_NOTES = ["Extra Dakous chutney", "Less oil", "Extra garlic toum", "No onion", "Pack leftovers", "Serve together"];

interface Props {
  item: MenuItem | null;
  onClose: () => void;
  onAdd: (line: CartLine) => void;
}

export function ItemSheet({ item, onClose, onAdd }: Props) {
  const [variantId, setVariantId] = useState<string | undefined>();
  const [spice, setSpice] = useState<SpiceLevel>("Medium");
  const [note, setNote] = useState("");
  const [qty, setQty] = useState(1);

  useEffect(() => {
    if (item) {
      setVariantId(item.variants?.[0]?.id);
      setSpice("Medium");
      setNote("");
      setQty(1);
    }
  }, [item]);

  if (!item) return null;
  const variant = item.variants?.find((v) => v.id === variantId);
  const unit = variant?.price ?? item.price;

  const toggleNote = (n: string) => {
    const parts = note.split(",").map((p) => p.trim()).filter(Boolean);
    const next = parts.includes(n) ? parts.filter((p) => p !== n) : [...parts, n];
    setNote(next.join(", "));
  };

  const add = () => {
    onAdd({
      lineId: uid("ln"),
      itemId: item.id,
      name: item.name,
      variantId: variant?.id,
      variantName: variant?.name,
      unitPrice: unit,
      qty,
      isVeg: item.isVeg,
      spice: item.spiceCustomizable ? spice : undefined,
      note: note.trim() || undefined,
    });
  };

  return (
    <Modal
      open={!!item}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <VegMark veg={item.isVeg} /> <span className="line-clamp-1">{item.name}</span>
        </span>
      }
      footer={
        <div className="flex items-center gap-3">
          <div className="flex items-center rounded-xl bg-white ring-1 ring-charcoal-200">
            <button className="p-3" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Decrease">
              <Minus className="h-4 w-4" />
            </button>
            <span className="w-6 text-center font-bold">{qty}</span>
            <button className="p-3" onClick={() => setQty((q) => Math.min(20, q + 1))} aria-label="Increase">
              <Plus className="h-4 w-4" />
            </button>
          </div>
          <button className="btn-primary flex-1 py-3 text-base" onClick={add} disabled={!item.inStock}>
            {item.inStock ? <>Add to cart · {formatINR(unit * qty)}</> : "Out of stock"}
          </button>
        </div>
      }
    >
      <div className="space-y-5">
        {item.image && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.image} alt={item.name} className="-mx-5 -mt-4 aspect-[16/10] w-[calc(100%+2.5rem)] max-w-none object-cover" />
        )}
        <div>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {item.tags.map((t) => (
              <TagChip key={t} tag={t} />
            ))}
            <span className="chip bg-charcoal-100 text-charcoal-700">
              <Clock className="h-3 w-3" /> ~{item.prepTime} min
            </span>
          </div>
          <p className="text-sm leading-relaxed text-charcoal-600">{item.description}</p>
        </div>

        {item.variants && item.variants.length > 0 && (
          <div>
            <p className="label">Choose option</p>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {item.variants.map((v) => (
                <button
                  key={v.id}
                  onClick={() => setVariantId(v.id)}
                  className={cn(
                    "flex items-center justify-between rounded-xl px-3 py-2.5 text-left text-sm ring-1 transition",
                    v.id === variantId ? "bg-emerald-50 font-semibold text-emerald-900 ring-2 ring-emerald-700" : "bg-white ring-charcoal-200",
                  )}
                >
                  <span>{v.name}</span>
                  <span className="font-semibold">{formatINR(v.price)}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {item.spiceCustomizable && (
          <div>
            <p className="label">Spice level</p>
            <div className="grid grid-cols-4 gap-2">
              {SPICE.map((s, i) => (
                <button
                  key={s}
                  onClick={() => setSpice(s)}
                  className={cn(
                    "rounded-xl px-1 py-2 text-xs font-semibold ring-1 transition",
                    s === spice ? "bg-red-50 text-red-700 ring-2 ring-red-500" : "bg-white text-charcoal-700 ring-charcoal-200",
                  )}
                >
                  {"🌶".repeat(i + 1)}
                  <br />
                  {s}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <p className="label">Cooking instructions (optional)</p>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {QUICK_NOTES.map((n) => {
              const on = note.split(",").map((p) => p.trim()).includes(n);
              return (
                <button
                  key={n}
                  onClick={() => toggleNote(n)}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs font-medium ring-1",
                    on ? "bg-gold-100 text-gold-700 ring-gold-400" : "bg-white text-charcoal-700 ring-charcoal-200",
                  )}
                >
                  {n}
                </button>
              );
            })}
          </div>
          <textarea
            className="input min-h-[72px] resize-none"
            maxLength={160}
            placeholder='e.g. "Extra Dakous chutney", "Less oil"'
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        </div>
      </div>
    </Modal>
  );
}
