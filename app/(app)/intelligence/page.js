import { Suspense } from "react";
import AppShell from "@/components/layout/AppShell";
import Topbar from "@/components/layout/Topbar";
import ResearchTabs from "@/components/research/ResearchTabs";
import IntelligenceWorkspace from "@/components/case-intel/IntelligenceWorkspace";

export const metadata = { title: "Case Intelligence · Legal Research · LEXIFYI" };

export default function IntelligencePage() {
  return (
    <AppShell>
      <Topbar />
      <div className="rt-inline"><ResearchTabs /></div>
      <Suspense fallback={<div className="page">Loading…</div>}>
        <IntelligenceWorkspace />
      </Suspense>
    </AppShell>
  );
}
