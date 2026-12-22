import { hasApiToken } from "@/lib/admin/auth";
import { loadState } from "@/lib/admin/data";
import { jsonError, serverError } from "@/lib/admin/http";
import { renderCalendar } from "@/lib/admin/ical";
import { getSql } from "@/lib/db";

/**
 * Private iCalendar feed for Google Calendar ("Other calendars → From URL") and Apple Calendar
 * ("File → New Calendar Subscription"). Calendar apps can't send headers, so the ADMIN_API_TOKEN may come
 * as `?token=`. Subscribe with:  https://admin.<domain>/api/admin/calendar?token=…  (or webcal://…)
 */
export async function GET(request: Request) {
  if (!(await hasApiToken(request, { allowQuery: true }))) {
    return new Response("Unauthorized\r\n", { status: 401, headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "no-store" } });
  }
  const sql = getSql();
  if (!sql) return jsonError(503, "DATABASE_URL isn't set.");
  try {
    const now = new Date();
    const body = renderCalendar(await loadState(sql, now), now);
    return new Response(body, {
      headers: {
        "Content-Type": "text/calendar; charset=utf-8",
        "Content-Disposition": 'inline; filename="routine.ics"',
        "Cache-Control": "private, no-store",
        "X-Robots-Tag": "noindex, nofollow",
      },
    });
  } catch (err) {
    return serverError("Calendar feed failed", err);
  }
}

export async function HEAD(request: Request) {
  const res = await GET(request);
  return new Response(null, { status: res.status, headers: res.headers });
}
