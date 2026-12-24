import { loadState } from "@/lib/admin/data";
import { guard, serverError } from "@/lib/admin/http";

/** Everything the dashboard needs in one round trip: habits with streaks, tasks, the heatmap and totals. */
export async function GET() {
  const g = await guard();
  if ("error" in g) return g.error;
  try {
    return Response.json({ success: true, state: await loadState(g.sql) }, { headers: { "Cache-Control": "private, no-store" } });
  } catch (err) {
    return serverError("Admin state failed", err);
  }
}
