import { cookies } from "next/headers";
import { ADMIN_COOKIE } from "@/lib/admin/token";

export async function POST() {
  (await cookies()).delete(ADMIN_COOKIE);
  return Response.json({ success: true });
}
