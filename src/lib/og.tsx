import { ImageResponse } from "next/og";
import { profile } from "@/content/site";

// Shared preview card for opengraph-image routes: jet black, the sunflower/amber node motif top right,
// a mono kicker, a huge lowercase title, an optional dek and a mono footer line.
export const ogSize = { width: 1200, height: 630 };
export const ogContentType = "image/png";

export function ogCard({
  kicker,
  title,
  dek,
  footer = `${profile.name} · AI Engineer`,
  titleSize = 128,
}: {
  kicker: string;
  title: string;
  dek?: string;
  footer?: string;
  titleSize?: number;
}) {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          padding: 64,
          background: "#000000",
          color: "#fff7e8",
          position: "relative",
        }}
      >
        {/* Architecture motif: a ring of nodes in the site palette */}
        <div style={{ position: "absolute", right: -80, top: -80, width: 520, height: 520, borderRadius: 999, border: "2px dashed #fdc803", display: "flex" }} />
        <div style={{ position: "absolute", right: 70, top: 70, width: 220, height: 220, borderRadius: 999, background: "#fdc803", display: "flex" }} />
        <div style={{ position: "absolute", right: 380, top: 230, width: 44, height: 44, borderRadius: 999, background: "#f5a303", display: "flex" }} />
        <div style={{ position: "absolute", right: 300, top: 40, width: 28, height: 28, borderRadius: 999, background: "#f5a303", display: "flex" }} />

        <div style={{ display: "flex", fontSize: 22, letterSpacing: 3, textTransform: "uppercase", color: "#f5a303" }}>{kicker}</div>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <div style={{ display: "flex", fontSize: titleSize, fontWeight: 800, lineHeight: 0.9, letterSpacing: -6, maxWidth: 900 }}>{title}</div>
          {dek && <div style={{ display: "flex", fontSize: 30, lineHeight: 1.3, color: "#ddd4c5", maxWidth: 900 }}>{dek}</div>}
        </div>
        <div style={{ display: "flex", fontSize: 22, letterSpacing: 2, textTransform: "uppercase", color: "#a99f92" }}>{footer}</div>
      </div>
    ),
    ogSize,
  );
}
