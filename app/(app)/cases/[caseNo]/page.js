"use client";

import { Suspense } from "react";
import { useParams, useSearchParams } from "next/navigation";
import AppShell from "@/components/layout/AppShell";
import Topbar from "@/components/layout/Topbar";
import CaseModal from "@/components/cases/CaseModal";
import EditCaseModal from "@/components/cases/EditCaseModal";
import CaseOverview from "@/components/cases/CaseOverview";
import { useCaseActions } from "@/components/cases/useCaseActions";
import ConnectedTools from "@/components/cases/ConnectedTools";

function CaseDetailsContent() {
  const { caseNo } = useParams();
  const searchParams = useSearchParams();
  const initialTab = searchParams.get("tab");
  const {
    current,
    modal,
    openModal,
    closeModal,
    initialValues,
    handleModalSubmit,
    handleDelete,
    editCaseOpen,
    openEditCase,
    closeEditCase,
    handleSaveCaseDetails,
    toast,
  } = useCaseActions(caseNo);

  return (
    <AppShell>
      <Topbar />
      <div className="page">
        <div className="heading-row">
          <div>
            <p className="eyebrow">MATTER BRIEFCASE</p>
            <h1 className="page-title">{current?.parties ?? "Case not found"}</h1>
            <p className="page-subtitle">{current ? `${current.number} · ${current.filing}` : ""}</p>
          </div>
        </div>

        {current && <section className="card mb-tools"><ConnectedTools caseNo={current.no} /></section>}
        {current ? (
          <section className="card">
            <CaseOverview
              caseData={current}
              onAdd={openModal}
              onEdit={openModal}
              onDelete={handleDelete}
              onEditCase={openEditCase}
              initialTab={initialTab}
            />
          </section>
        ) : (
          <div className="empty-inline">No case found for number {caseNo}.</div>
        )}
      </div>

      <CaseModal modal={modal} initialValues={initialValues} onClose={closeModal} onSubmit={handleModalSubmit} />

      <EditCaseModal open={editCaseOpen} caseData={current} onClose={closeEditCase} onSave={handleSaveCaseDetails} />

      <div className={`toast${toast.visible ? " show" : ""}`} role="status">
        {toast.message}
      </div>
    </AppShell>
  );
}

export default function CaseDetailsPage() {
  return (
    <Suspense fallback={<div className="page">Loading…</div>}>
      <CaseDetailsContent />
    </Suspense>
  );
}
