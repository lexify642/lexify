"use client";

import dynamic from "next/dynamic";
import AppShell from "@/components/layout/AppShell";
import Topbar from "@/components/layout/Topbar";

// pdf.js and pdf-lib run only in the browser.
const CauseListMatcher = dynamic(() => import("@/components/cause-list/CauseListMatcher"), {
  ssr: false,
  loading: () => <div className="page">Loading…</div>,
});

export default function CauseListPage() {
  return (
    <AppShell>
      <Topbar />
      <CauseListMatcher />
    </AppShell>
  );
}
