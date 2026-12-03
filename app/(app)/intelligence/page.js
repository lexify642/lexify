import AppShell from "@/components/layout/AppShell";
import Topbar from "@/components/layout/Topbar";
import IntelligenceWorkspace from "@/components/case-intel/IntelligenceWorkspace";

export const metadata = { title: "Case Intelligence · LEXIFYI" };

export default function IntelligencePage() {
  return (
    <AppShell>
      <Topbar />
      <IntelligenceWorkspace />
    </AppShell>
  );
}
