"use client";

import { Clock, MapPin, MessageCircle, Phone } from "lucide-react";
import { hoursLabel } from "@/lib/seo";
import { useAppState } from "@/lib/store";
import { DEFAULT_SETTINGS } from "@/lib/config";
import { waLink } from "@/lib/utils";

/** Address / phone / WhatsApp from the owner's live Settings. */
export function LiveInfo() {
  const state = useAppState();
  const s = state?.settings ?? DEFAULT_SETTINGS;
  const maps = `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.restaurantName}, ${s.address}`)}`;
  return (
    <div className="grid gap-3 sm:grid-cols-3">
      <a href={maps} target="_blank" rel="noopener noreferrer" className="flex items-start gap-3 rounded-2xl bg-white/5 p-4 ring-1 ring-gold-400/20 hover:bg-white/10">
        <MapPin className="h-6 w-6 shrink-0 text-gold-300" />
        <span>
          <span className="block font-bold">Find us</span>
          <span className="block text-sm text-white/70">{s.address}</span>
          <span className="mt-1 flex items-center gap-1 text-xs font-semibold text-gold-300">
            <Clock className="h-3 w-3" /> {hoursLabel(s)}
          </span>
        </span>
      </a>
      <a href={`tel:${s.phone.replace(/[^\d+]/g, "")}`} className="flex items-start gap-3 rounded-2xl bg-white/5 p-4 ring-1 ring-gold-400/20 hover:bg-white/10">
        <Phone className="h-6 w-6 shrink-0 text-gold-300" />
        <span>
          <span className="block font-bold">Call us</span>
          <span className="block text-sm text-white/70">{s.phone}</span>
        </span>
      </a>
      <a href={waLink(s.ownerWhatsapp, `Hello ${s.restaurantName}!`)} target="_blank" rel="noopener noreferrer" className="flex items-start gap-3 rounded-2xl bg-white/5 p-4 ring-1 ring-gold-400/20 hover:bg-white/10">
        <MessageCircle className="h-6 w-6 shrink-0 text-gold-300" />
        <span>
          <span className="block font-bold">WhatsApp</span>
          <span className="block text-sm text-white/70">Chat for large orders & events</span>
        </span>
      </a>
    </div>
  );
}
