import { NextResponse, type NextRequest } from "next/server";
import { ADMIN_COOKIE, sessionSecret, verifySession } from "@/lib/admin/token";

// admin.<domain> serves the routine tracker in src/app/admin:
//   admin.aravindbaranitharan.in/        → /admin
//   admin.aravindbaranitharan.in/login   → /admin/login
// On the public domain, /admin redirects to the subdomain in production (localhost keeps /admin for dev).
// This is only an optimistic gate; every admin route handler re-checks the session itself.

const isAdminHost = (host: string) => host.startsWith("admin.");
const isLocal = (host: string) => /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) || host.endsWith(".localhost") || host.includes(".localhost:");

export async function proxy(request: NextRequest) {
  const host = request.headers.get("host") ?? "";
  const { pathname, search } = request.nextUrl;
  const adminHost = isAdminHost(host);

  // Public domain: keep /admin on the subdomain in production.
  if (!adminHost) {
    if (!pathname.startsWith("/admin")) return NextResponse.next();
    const isPreview = host.endsWith(".vercel.app");
    if (!isLocal(host) && !isPreview) {
      const apex = host.replace(/^www\./, "");
      const rest = pathname.replace(/^\/admin/, "") || "/";
      return NextResponse.redirect(new URL(`https://admin.${apex}${rest}${search}`));
    }
    return gate(request, pathname, "/admin/login");
  }

  // Admin subdomain: APIs pass through; pages map onto /admin.
  if (pathname.startsWith("/api/")) return NextResponse.next();
  const target = pathname.startsWith("/admin") ? pathname : `/admin${pathname === "/" ? "" : pathname}`;
  return gate(request, target, "/login", true);
}

async function gate(request: NextRequest, target: string, loginPath: string, rewrite = false) {
  const signedIn = await verifySession(request.cookies.get(ADMIN_COOKIE)?.value, sessionSecret());
  const onLogin = target === "/admin/login";

  if (!signedIn && !onLogin) {
    const url = request.nextUrl.clone();
    url.pathname = loginPath;
    url.search = "";
    return withAdminHeaders(NextResponse.redirect(url));
  }
  if (signedIn && onLogin) {
    const url = request.nextUrl.clone();
    url.pathname = rewrite ? "/" : "/admin";
    url.search = "";
    return withAdminHeaders(NextResponse.redirect(url));
  }
  if (rewrite) {
    const url = request.nextUrl.clone();
    url.pathname = target;
    return withAdminHeaders(NextResponse.rewrite(url));
  }
  return withAdminHeaders(NextResponse.next());
}

function withAdminHeaders(res: NextResponse) {
  res.headers.set("X-Robots-Tag", "noindex, nofollow");
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}

export const config = {
  // Skip Next internals and any file with an extension (icons, videos, manifest, service worker…).
  matcher: ["/((?!_next/static|_next/image|.*\\.[\\w]+$).*)"],
};
