"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";

interface Props {
  value: string;
  size?: number;
  dark?: string;
  light?: string;
  className?: string;
  alt?: string;
}

export function QRImage({ value, size = 220, dark = "#04241B", light = "#FFFFFF", className, alt = "QR code" }: Props) {
  const [src, setSrc] = useState<string>("");
  useEffect(() => {
    let alive = true;
    QRCode.toDataURL(value, { width: size * 2, margin: 1, errorCorrectionLevel: "M", color: { dark, light } })
      .then((url) => alive && setSrc(url))
      .catch(() => alive && setSrc(""));
    return () => {
      alive = false;
    };
  }, [value, size, dark, light]);

  if (!src) return <div style={{ width: size, height: size }} className={`animate-pulse rounded-lg bg-charcoal-100 ${className ?? ""}`} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} width={size} height={size} alt={alt} className={className} />;
}
