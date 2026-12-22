import { ImageResponse } from "next/og";

// PNG icons for the admin PWA: "ai." in hot pink on jet black. Prerendered at build via generateStaticParams.
//   /api/admin/icons/192, /512        manifest icons ("any")
//   /api/admin/icons/maskable-512     manifest icon with safe-zone padding ("maskable")
//   /api/admin/icons/180              apple-touch-icon
//   /api/admin/icons/badge            96px monochrome notification badge (white on transparent)
const ICONS = {
  "192": { size: 192, maskable: false, badge: false },
  "512": { size: 512, maskable: false, badge: false },
  "maskable-512": { size: 512, maskable: true, badge: false },
  "180": { size: 180, maskable: false, badge: false },
  badge: { size: 96, maskable: false, badge: true },
} as const;

type IconName = keyof typeof ICONS;

export function generateStaticParams() {
  return Object.keys(ICONS).map((name) => ({ name }));
}

export async function GET(_request: Request, ctx: RouteContext<"/api/admin/icons/[name]">) {
  const { name } = await ctx.params;
  const icon = ICONS[name as IconName];
  if (!icon) return new Response("Not found", { status: 404 });
  const { size, maskable, badge } = icon;
  // Maskable icons keep the mark inside the central 80% safe zone; regular icons fill more of the tile.
  const fontSize = Math.round(size * (badge ? 0.5 : maskable ? 0.34 : 0.44));

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: badge ? "transparent" : "#0b0b0b",
          color: badge ? "#ffffff" : "#ff2dab",
          fontSize,
          fontWeight: 700,
          letterSpacing: -fontSize * 0.06,
          lineHeight: 1,
          paddingBottom: Math.round(fontSize * 0.12),
        }}
      >
        ai.
      </div>
    ),
    {
      width: size,
      height: size,
      headers: { "Cache-Control": "public, max-age=86400, stale-while-revalidate=604800" },
    },
  );
}
