import { redirect } from "next/navigation";
import { getSessionAndProfile } from "@/lib/supabase/server";
import AdminShell from "@/components/admin/AdminShell";
import "./admin.css";

// Server-side gate: only admins reach /admin. The admin panel is not linked from the website;
// open it at /admin.
export default async function AdminLayout({ children }) {
  const { profile } = await getSessionAndProfile();
  if (!profile || profile.role !== "admin") redirect("/");
  return <AdminShell>{children}</AdminShell>;
}
