// "What needs doing next" for each filing. Pure module.
//
// Lexifyi cannot see the portal on its own (no public API). Status only
// changes when the advocate visits the portal with the extension (sync on
// visit) or records it by hand — so the main reminder is "go and check".
import { statusMeta, isClosedStatus } from "./portals.js";

const DAY = 24 * 60 * 60 * 1000;

function daysBetween(a, b) {
  return Math.floor((b.getTime() - a.getTime()) / DAY);
}

function toDate(v) {
  if (!v) return null;
  const d = new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
}

// How often to nudge a status check, by status (days).
export const CHECK_INTERVAL_DAYS = {
  submitted: 2,
  pending_scrutiny: 3,
  refiled: 3,
  defective: 1,
  deficit_court_fee: 1,
};

/**
 * @param {object} f  filing in API shape (status, updatedAt, createdAt,
 *                    lastSyncedAt, submittedAt, efilingNo, cnr,
 *                    deficitFeeDue, deficitFeeAmount, defectDueDate,
 *                    openDefects, ready)
 * @param {Date}   now
 * @returns {{ level: "urgent"|"due"|"info", text: string, dueDate?: string, action: string }[]}
 */
export function remindersForFiling(f, now = new Date()) {
  const out = [];
  if (!f || isClosedStatus(f.status)) {
    if (f && f.status === "registered" && !f.cnr)
      out.push({ level: "due", action: "enter-cnr", text: "Registered — enter the CNR so case tracking can take over." });
    return out;
  }

  const updated = toDate(f.updatedAt) || toDate(f.createdAt) || now;
  const lastSync = toDate(f.lastSyncedAt) || toDate(f.submittedAt) || updated;

  if (f.status === "draft") {
    const age = daysBetween(toDate(f.createdAt) || now, now);
    if (age >= 7) out.push({ level: "info", action: "prepare", text: `Draft for ${age} days — finish the filing pack.` });
  }
  if (f.status === "ready") {
    out.push({ level: "info", action: "file", text: "Ready — open the portal and file with the Filing Assistant." });
  }
  if (f.status === "in_progress") {
    const age = daysBetween(updated, now);
    if (age >= 1) out.push({ level: "due", action: "confirm-submit", text: "Filing was started on the portal — did you complete Final Submit? Record the e-filing number." });
  }
  if (["submitted", "pending_scrutiny", "refiled"].includes(f.status) && !f.efilingNo) {
    out.push({ level: "due", action: "enter-efiling-no", text: "Submitted but no e-filing number saved — add it from the acknowledgement." });
  }
  if (f.status === "defective") {
    const due = toDate(f.defectDueDate);
    const open = Number(f.openDefects || 0);
    let level = "due";
    let text = `Defective — ${open || "some"} defect${open === 1 ? "" : "s"} to cure and re-file.`;
    if (due) {
      const left = daysBetween(now, due);
      level = left <= 2 ? "urgent" : "due";
      text += left < 0 ? ` Cure date passed ${-left} day(s) ago.` : ` Cure by ${due.toISOString().slice(0, 10)} (${left} day${left === 1 ? "" : "s"} left).`;
    }
    out.push({ level, action: "cure-defects", text, dueDate: due ? due.toISOString().slice(0, 10) : undefined });
  }
  if (f.status === "deficit_court_fee") {
    const due = toDate(f.deficitFeeDue);
    const amt = f.deficitFeeAmount ? `₹${Number(f.deficitFeeAmount).toLocaleString("en-IN")}` : "the deficit";
    let level = "due";
    let text = `Pay ${amt} court fee on the portal.`;
    if (due) {
      const left = daysBetween(now, due);
      level = left <= 2 ? "urgent" : "due";
      text += left < 0 ? ` Due date passed ${-left} day(s) ago.` : ` Due ${due.toISOString().slice(0, 10)}.`;
    }
    out.push({ level, action: "pay-deficit", text, dueDate: due ? due.toISOString().slice(0, 10) : undefined });
  }

  const interval = CHECK_INTERVAL_DAYS[f.status];
  if (interval) {
    const since = daysBetween(lastSync, now);
    if (since >= interval)
      out.push({
        level: since >= interval * 3 ? "due" : "info",
        action: "check-status",
        text: `Status last checked ${since} day${since === 1 ? "" : "s"} ago (${statusMeta(f.status).label}) — open the portal's filing list with the extension to refresh.`,
      });
  }
  return out;
}

const LEVEL_RANK = { urgent: 0, due: 1, info: 2 };

export function sortReminders(list) {
  return list.slice().sort((a, b) => LEVEL_RANK[a.level] - LEVEL_RANK[b.level] || String(a.dueDate || "9").localeCompare(String(b.dueDate || "9")));
}
