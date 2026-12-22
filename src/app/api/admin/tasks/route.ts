import { createTask, loadState } from "@/lib/admin/data";
import { guard, parseBody, serverError } from "@/lib/admin/http";
import { taskInput } from "@/lib/admin/schemas";

export async function POST(request: Request) {
  const g = await guard();
  if ("error" in g) return g.error;
  const body = await parseBody(request, taskInput);
  if ("error" in body) return body.error;
  try {
    const task = await createTask(g.sql, body.data);
    return Response.json({ success: true, task, state: await loadState(g.sql) }, { status: 201 });
  } catch (err) {
    return serverError("Create task failed", err);
  }
}
