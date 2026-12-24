import { adminHomePath, requestOrigin } from "@/lib/admin/integrations";

/**
 * Web app manifest for the admin PWA ("aravind. routine"). Served from a route handler instead of
 * app/manifest.ts so the public site keeps its own (lack of a) manifest. On admin.<domain> the app lives at "/";
 * on localhost and preview URLs it lives at "/admin", so start_url and scope follow the host.
 * Link it from the admin layout with `metadata.manifest = "/api/admin/manifest"`.
 */
export async function GET(request: Request) {
  const home = adminHomePath(requestOrigin(request));
  const scope = home; // "/admin" (no trailing slash) so start_url and the page itself fall inside the scope
  const manifest = {
    id: home === "/" ? "/" : "/admin",
    name: "aravind. routine",
    short_name: "routine",
    description: "Habits, tasks and streaks. Aravind's personal routine tracker.",
    start_url: home,
    scope,
    display: "standalone",
    display_override: ["standalone", "minimal-ui"],
    orientation: "portrait",
    background_color: "#0b0b0b",
    theme_color: "#0b0b0b",
    categories: ["productivity", "lifestyle"],
    icons: [
      { src: "/api/admin/icons/192", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/api/admin/icons/512", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/api/admin/icons/maskable-512", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
  return new Response(JSON.stringify(manifest), {
    headers: {
      "Content-Type": "application/manifest+json; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
      "X-Robots-Tag": "noindex, nofollow",
    },
  });
}
