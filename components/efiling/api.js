import { fetchJson } from "@/lib/fetchJson";

// Thin client for /api/efiling/* (cookie session).
const json = (method, body) => ({ method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const efilingApi = {
  list: (params = {}) => {
    const q = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== undefined && v !== null && v !== ""));
    return fetchJson(`/api/efiling${q.toString() ? `?${q}` : ""}`).then((r) => r.data);
  },
  create: (body) => fetchJson("/api/efiling", json("POST", body)).then((r) => r.data),
  get: (id) => fetchJson(`/api/efiling/${id}`).then((r) => r.data),
  update: (id, body) => fetchJson(`/api/efiling/${id}`, json("PATCH", body)).then((r) => r.data),
  remove: (id) => fetchJson(`/api/efiling/${id}`, { method: "DELETE" }).then((r) => r.data),
  setStatus: (id, body) => fetchJson(`/api/efiling/${id}/status`, json("POST", body)).then((r) => r.data),
  setDocuments: (id, documents) => fetchJson(`/api/efiling/${id}/documents`, json("PUT", { documents })).then((r) => r.data),
  addDefects: (id, items) => fetchJson(`/api/efiling/${id}/defects`, json("POST", { items })).then((r) => r.data),
  updateDefect: (id, defectId, body) => fetchJson(`/api/efiling/${id}/defects/${defectId}`, json("PATCH", body)).then((r) => r.data),
  setAck: (id, attachmentId) => fetchJson(`/api/efiling/${id}/ack`, json("POST", { attachmentId })).then((r) => r.data),
  register: (id, body) => fetchJson(`/api/efiling/${id}/register`, json("POST", body)).then((r) => r.data),
  addReminder: (id, body) => fetchJson(`/api/efiling/${id}/reminder`, json("POST", body)).then((r) => r.data),
  pairingCode: () => fetchJson("/api/efiling/extension/pairing-code", { method: "POST" }).then((r) => r.data),
  devices: () => fetchJson("/api/efiling/extension/devices").then((r) => r.data),
  revokeDevice: (id) => fetchJson(`/api/efiling/extension/devices/${id}`, { method: "DELETE" }).then((r) => r.data),
  mappings: () => fetchJson("/api/efiling/mappings").then((r) => r.data),
  saveMapping: (body) => fetchJson("/api/efiling/mappings", json("POST", body)).then((r) => r.data),
  setMappingStatus: (id, status) => fetchJson(`/api/efiling/mappings/${id}`, json("PATCH", { status })).then((r) => r.data),
};

export function fmtDateTime(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleString("en-IN", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
}

export function fmtDate(iso) {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return String(iso);
  return d.toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
}

export function fmtSize(bytes) {
  if (!bytes && bytes !== 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1048576) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1048576).toFixed(1)} MB`;
}

export function todayIso(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
