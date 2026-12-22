import { createHabit, loadState } from "@/lib/admin/data";
import { guard, parseBody, serverError } from "@/lib/admin/http";
import { habitInput } from "@/lib/admin/schemas";

export async function POST(request: Request) {
  const g = await guard();
  if ("error" in g) return g.error;
  const body = await parseBody(request, habitInput);
  if ("error" in body) return body.error;
  try {
    const id = await createHabit(g.sql, body.data);
    return Response.json({ success: true, id, state: await loadState(g.sql) }, { status: 201 });
  } catch (err) {
    return serverError("Create habit failed", err);
  }
}
