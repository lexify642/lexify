import AppShell from "@/components/layout/AppShell";
import Topbar from "@/components/layout/Topbar";
import ResearchTabs from "@/components/research/ResearchTabs";

// Research Library — every page below reads the lx_* knowledge-base tables server-side.
export default function LibraryLayout({ children }) {
  return (
    <AppShell>
      <Topbar />
      <div className="lx-page"><ResearchTabs />{children}</div>
    </AppShell>
  );
}
