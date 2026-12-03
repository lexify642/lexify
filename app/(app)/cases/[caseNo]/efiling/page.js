"use client";

import { Suspense } from "react";
import { useParams } from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import Topbar from "@/components/layout/Topbar";
import FilingAssistant from "@/components/efiling/FilingAssistant";
import "@/components/efiling/efiling.css";

function Content() {
  const { caseNo } = useParams();
  return <FilingAssistant caseNo={caseNo} />;
}

export default function CaseEfilingPage() {
  return (
    <AppShell>
      <Topbar />
      <Suspense fallback={<div className="page">Loading…</div>}>
        <Content />
      </Suspense>
    </AppShell>
  );
}
