"use client";

import Link from "next/link";
import { Card } from "@/components/library/ui";

const AREA_LABEL = {
  case: "Court & case",
  parties: "Parties",
  acts: "Acts",
  advocate: "Advocate",
  documents: "Documents",
  privacy: "Privacy",
  portal: "Portal",
};

export default function ChecklistPanel({ checklist, onGoTo }) {
  const { items, errors, warnings, ready } = checklist;
  const ordered = items.slice().sort((a, b) => (a.level === b.level ? 0 : a.level === "error" ? -1 : 1));
  return (
    <Card title="Pre-filing checklist">
      <div className={`lx-note${ready ? " info" : ""}`} style={{ marginBottom: 12 }}>
        {ready
          ? `Ready to file. ${warnings} thing${warnings === 1 ? "" : "s"} worth a second look below.`
          : `${errors} thing${errors === 1 ? "" : "s"} to fix before this is ready, ${warnings} to double-check.`}
      </div>
      {ordered.map((i) => (
        <div key={i.id} className="ef-check-item">
          <span className={`dot ${i.level}`}>{i.level === "error" ? "!" : i.level === "warn" ? "?" : "✓"}</span>
          <div style={{ flex: 1 }}>
            <div>{i.text}</div>
            <div className="lx-row-sub">
              {AREA_LABEL[i.area] || i.area}
              {i.fix && (
                <>
                  {" · "}
                  <Link className="link" href={i.fix}>
                    Open
                  </Link>
                </>
              )}
              {onGoTo && ["case", "parties", "acts", "advocate", "privacy"].includes(i.area) && (
                <>
                  {" · "}
                  <button type="button" className="link" style={{ background: "none", border: 0, padding: 0, cursor: "pointer" }} onClick={() => onGoTo("details")}>
                    Edit details
                  </button>
                </>
              )}
              {onGoTo && i.area === "documents" && (
                <>
                  {" · "}
                  <button type="button" className="link" style={{ background: "none", border: 0, padding: 0, cursor: "pointer" }} onClick={() => onGoTo("documents")}>
                    Edit documents
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      ))}
    </Card>
  );
}
