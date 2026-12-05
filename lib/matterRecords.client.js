"use client";
// Client helpers for the matter briefcase records (/api/matter-records).
async function call(url, opts) {
  const r = await fetch(url, opts);
  const j = await r.json().catch(() => null);
  if (!r.ok || !j) throw new Error(j?.error?.message || "Something went wrong.");
  return j.data;
}
export const listRecords = (caseNo, kind) => call(`/api/matter-records?case=${encodeURIComponent(caseNo)}${kind ? `&kind=${kind}` : ""}`);
export const saveRecord = (caseNo, kind, title, data) => call("/api/matter-records", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ case: caseNo, kind, title, data }) });
export const updateRecord = (id, patch) => call(`/api/matter-records/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(patch) });
export const deleteRecord = (id) => call(`/api/matter-records/${id}`, { method: "DELETE" });
