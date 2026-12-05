import { Suspense } from "react";
import AppShell from "@/components/layout/AppShell";
import Topbar from "@/components/layout/Topbar";
import DraftingStudio from "@/components/drafting/DraftingStudio";

export const metadata = { title: "Drafting Engine · LEXIFYI" };

export default async function DraftingPage({ searchParams }) {
  const sp = await searchParams;
  return (
    <AppShell>
      <Topbar />
      <Suspense fallback={<div className="page">Loading…</div>}>
        <DraftingStudio startId={sp?.id || null} />
      </Suspense>
    </AppShell>
  );
}
