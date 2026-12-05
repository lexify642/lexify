import AppShell from "@/components/layout/AppShell";
import Topbar from "@/components/layout/Topbar";
import DataManager from "@/components/admin/DataManager";

export const metadata = { title: "Admin · Database · LEXIFYI" };

export default async function AdminTablePage({ params, searchParams }) {
  const { table } = await params;
  const sp = await searchParams;
  return (
    <AppShell>
      <Topbar />
      <DataManager name={decodeURIComponent(table)} initialQ={sp?.q || ""} />
    </AppShell>
  );
}
