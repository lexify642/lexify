import { Suspense } from "react";
import AppShell from "@/components/layout/AppShell";
import Topbar from "@/components/layout/Topbar";
import EfilingDashboard from "@/components/efiling/EfilingDashboard";
import "@/components/efiling/efiling.css";

export const metadata = { title: "E-Filing · LEXIFYI" };

export default function EfilingPage() {
  return (
    <AppShell>
      <Topbar />
      <Suspense fallback={<div className="page">Loading…</div>}>
        <EfilingDashboard />
      </Suspense>
    </AppShell>
  );
}
