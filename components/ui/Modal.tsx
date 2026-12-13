"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface Props {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  children: React.ReactNode;
  footer?: React.ReactNode;
  size?: "sm" | "md" | "lg";
  /** Bottom sheet on mobile, centered dialog on larger screens */
  sheet?: boolean;
}

export function Modal({ open, onClose, title, children, footer, size = "md", sheet = true }: Props) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div className="no-print fixed inset-0 z-[80] flex items-end justify-center sm:items-center" role="dialog" aria-modal="true">
      <div className="absolute inset-0 animate-fadeIn bg-black/50 backdrop-blur-[2px]" onClick={onClose} />
      <div
        className={cn(
          "relative flex max-h-[92vh] w-full flex-col overflow-hidden bg-white shadow-2xl",
          sheet ? "animate-slideUp rounded-t-3xl sm:animate-fadeIn sm:rounded-3xl" : "mx-3 animate-fadeIn rounded-3xl",
          size === "sm" && "sm:max-w-sm",
          size === "md" && "sm:max-w-lg",
          size === "lg" && "sm:max-w-3xl",
        )}
      >
        <div className="flex items-center justify-between gap-3 border-b border-charcoal-100 px-5 py-4">
          <div className="min-w-0 font-display text-lg font-bold text-emerald-900">{title}</div>
          <button onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-charcoal-600 hover:bg-charcoal-100">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="border-t border-charcoal-100 bg-charcoal-50/60 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}
