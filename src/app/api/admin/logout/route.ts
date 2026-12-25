import { cookies } from "next/headers";
import { ADMIN_COOKIE, PREP_COOKIE } from "@/lib/admin/token";

export async function POST() {
  const jar = await cookies();
  jar.delete(ADMIN_COOKIE);
  jar.delete(PREP_COOKIE);
  return Response.json({ success: true });
}
