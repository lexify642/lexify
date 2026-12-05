import AppShell from "@/components/layout/AppShell";
import Topbar from "@/components/layout/Topbar";
import DataManager from "@/components/admin/DataManager";

export const metadata = { title: "Admin · Database · LEXIFYI" };

export default async function AdminTablePage({ params }) {
  const { table } = await params;
  return (
    <AppShell>
      <Topbar />
      <DataManager name={decodeURIComponent(table)} />
    </AppShell>
  );
}
