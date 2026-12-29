"use client";

import AppShell from "@/components/layout/AppShell";
import Topbar from "@/components/layout/Topbar";
import CourtUpdates from "@/components/court-updates/CourtUpdates";

export default function CourtUpdatesPage() {
  return (
    <AppShell>
      <Topbar />
      <CourtUpdates />
    </AppShell>
  );
}
