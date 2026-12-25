import { guardPrep, parseBody, serverError } from "@/lib/admin/http";
import { loadPrep, saveSettings } from "@/lib/admin/prep";
import { prepSettingsInput } from "@/lib/admin/prep-schemas";

export async function GET() {
  const g = await guardPrep();
  if ("error" in g) return g.error;
  try {
    return Response.json({ success: true, prep: await loadPrep(g.sql) });
  } catch (err) {
    return serverError("Load prep failed", err);
  }
}

/** Changes the pace or the interview date. */
export async function PATCH(request: Request) {
  const g = await guardPrep();
  if ("error" in g) return g.error;
  const body = await parseBody(request, prepSettingsInput);
  if ("error" in body) return body.error;
  try {
    await saveSettings(g.sql, body.data);
    return Response.json({ success: true, prep: await loadPrep(g.sql) });
  } catch (err) {
    return serverError("Save prep plan failed", err);
  }
}
