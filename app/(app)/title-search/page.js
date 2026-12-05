import { Suspense } from "react";
import AppShell from "@/components/layout/AppShell";
import Topbar from "@/components/layout/Topbar";
import TitleSearchWorkspace from "@/components/title-search/TitleSearchWorkspace";

export const metadata = { title: "Title Search · LEXIFYI" };

export default function TitleSearchPage() {
  return (
    <AppShell>
      <Topbar />
      <Suspense fallback={<div className="page">Loading…</div>}>
        <TitleSearchWorkspace />
      </Suspense>
    </AppShell>
  );
}
