import type { Metadata } from "next";
import { AdminApp } from "@/components/admin/AdminApp";

export const metadata: Metadata = { title: "today" };

// The shell is static; the client fetches /api/admin/state with the session cookie, and every API route checks it.
export default function AdminPage() {
  return <AdminApp />;
}
