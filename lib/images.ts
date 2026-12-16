"use client";

const SUPABASE_URL = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? "").trim().replace(/\/+$/, "");
const SUPABASE_KEY = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "").trim();
const BUCKET = "menu-images";

export const cloudImagesEnabled = Boolean(SUPABASE_URL && SUPABASE_KEY);

/** Load any phone/camera photo and re-encode it as a compact JPEG (keeps menus fast on mobile data). */
export async function compressImage(file: File, maxSide: number, quality: number): Promise<Blob> {
  if (!file.type.startsWith("image/")) throw new Error("Please choose an image file (JPG, PNG or WebP).");
  if (file.size > 25 * 1024 * 1024) throw new Error("Photo is too large (max 25 MB).");
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error("Couldn't read this photo. Try a JPG or PNG."));
      i.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Your browser can't process images.");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("Couldn't compress the photo."))), "image/jpeg", quality),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Couldn't read the photo."));
    r.readAsDataURL(blob);
  });
}

/**
 * Compresses and uploads a dish photo. Returns the public URL to store on the menu item.
 * With Supabase configured, the photo goes to the public "menu-images" bucket.
 * Without it (local demo mode), a small inline image is returned instead.
 */
export async function uploadDishImage(file: File, dishId: string): Promise<string> {
  if (!cloudImagesEnabled) {
    const small = await compressImage(file, 480, 0.7);
    return blobToDataUrl(small);
  }
  const blob = await compressImage(file, 1000, 0.82);
  // The server (Owner login required) approves one upload path; nobody else can upload.
  const ticket = await fetch("/api/upload-ticket", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ dishId }),
  }).catch(() => null);
  const tj = ticket ? ((await ticket.json().catch(() => ({}))) as { path?: string; error?: string }) : {};
  if (!ticket || !ticket.ok || !tj.path) throw new Error(tj.error ?? "Couldn't start the upload. Please log in again with the Owner PIN.");
  const path = tj.path;
  const headers: Record<string, string> = { apikey: SUPABASE_KEY, "Content-Type": "image/jpeg", "Cache-Control": "31536000" };
  if (SUPABASE_KEY.startsWith("eyJ")) headers.Authorization = `Bearer ${SUPABASE_KEY}`;
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}/${path}`, { method: "POST", headers, body: blob });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(`Upload failed (${res.status}). ${text.slice(0, 120)}`);
  }
  return `${SUPABASE_URL}/storage/v1/object/public/${BUCKET}/${path}`;
}

export function isValidImageUrl(v: string): boolean {
  return /^https:\/\/\S+$/i.test(v.trim()) || v.startsWith("data:image/");
}
