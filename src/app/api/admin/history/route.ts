import { loadHistory } from "@/lib/admin/data";
import { guard, serverError } from "@/lib/admin/http";

/** Recent check-offs and finished tasks for the track record feed. ?days=1..365 (default 30). */
export async function GET(request: Request) {
  const g = await guard();
  if ("error" in g) return g.error;
  const days = Math.min(365, Math.max(1, Number(new URL(request.url).searchParams.get("days")) || 30));
  try {
    return Response.json({ success: true, history: await loadHistory(g.sql, { days }) });
  } catch (err) {
    return serverError("Admin history failed", err);
  }
}
