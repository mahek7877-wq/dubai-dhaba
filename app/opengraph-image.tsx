import { ImageResponse } from "next/og";

export const alt = "Dubai Dhaba — Arabian Mandi Restaurant in Ravet, Pune";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

export default function OpengraphImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          padding: "70px 80px",
          background: "linear-gradient(135deg, #04241B 0%, #073B2C 60%, #0F604A 100%)",
          color: "white",
          fontFamily: "serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 24 }}>
          <div style={{ width: 96, height: 96, borderRadius: 24, background: "#D4AC3A", display: "flex", alignItems: "center", justifyContent: "center", fontSize: 60, color: "#04241B", fontWeight: 800 }}>
            D
          </div>
          <div style={{ fontSize: 64, fontWeight: 800, color: "#E2C15A" }}>Dubai Dhaba</div>
        </div>
        <div style={{ marginTop: 40, fontSize: 58, fontWeight: 700, lineHeight: 1.15 }}>Arabian Mandi Restaurant</div>
        <div style={{ fontSize: 58, fontWeight: 700, color: "#E2C15A" }}>in Ravet, Pune</div>
        <div style={{ marginTop: 34, fontSize: 30, color: "rgba(255,255,255,0.8)", fontFamily: "sans-serif" }}>
          Mandi · Al-Faham · Shawarma · Majlis Seating · Dubai Pistachio Kunafa
        </div>
        <div style={{ marginTop: 18, fontSize: 26, color: "rgba(255,255,255,0.6)", fontFamily: "sans-serif" }}>Order online · Book a table · dubaidhaba.in</div>
      </div>
    ),
    size,
  );
}
