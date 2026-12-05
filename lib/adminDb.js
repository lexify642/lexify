import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

// Tables the admin panel never exposes (one-time codes, device tokens, framework bookkeeping).
export const HIDDEN_TABLES = new Set(["login_otps", "extension_pairing_codes", "extension_devices", "_prisma_migrations"]);

export const GROUPS = [
  { key: "knowledge", label: "Legal knowledge base", match: (t) => t.startsWith("lx_") },
  { key: "drafting", label: "Drafting & templates", match: (t) => /^(legal_draft|clause|deed_|draft)/.test(t) },
  { key: "practice", label: "Practice", match: (t) => /^(matter|client|tasks?|task_|appointments|attachments|cases?|case_|legal_case|efiling)/.test(t) },
  { key: "team", label: "Team & communication", match: (t) => /^(profiles|groups|messages|message_|direct_|client_chat|audit_log)/.test(t) },
];

let cache = { at: 0, data: null };
export async function tableInfo() {
  if (cache.data && Date.now() - cache.at < 60_000) return cache.data;
  const sb = createSupabaseAdminClient();
  const { data, error } = await sb.rpc("admin_table_info");
  if (error) throw error;
  const rows = (data || []).filter((t) => !HIDDEN_TABLES.has(t.table_name)).map((t) => ({
    name: t.table_name, approxRows: Number(t.approx_rows) || 0, columns: t.columns || [], pk: t.pk || [],
    group: (GROUPS.find((g) => g.match(t.table_name)) || { key: "other" }).key,
  }));
  cache = { at: Date.now(), data: rows };
  return rows;
}

export async function getTable(name) {
  const all = await tableInfo();
  return all.find((t) => t.name === name) || null;
}

const TEXTY = /^(text|character varying|character|citext|uuid)/;
export const isText = (c) => TEXTY.test(c.type) && c.type !== "uuid";

// Turns spreadsheet / form values into what Postgres expects for each column type.
export function coerce(col, v) {
  if (v === undefined) return undefined;
  if (v === "" || v === null) return col.nullable ? null : col.default ? undefined : "";
  const t = col.type;
  if (/\[\]$/.test(t)) {
    if (Array.isArray(v)) return v;
    const s = String(v).trim();
    if (s.startsWith("{") || s.startsWith("[")) { try { return JSON.parse(s.replace(/^\{/, "[").replace(/\}$/, "]")); } catch { /* fallthrough */ } }
    return s.replace(/^[{[]|[}\]]$/g, "").split(/\s*[;|]\s*|\s*,\s*/).map((x) => x.replace(/^"|"$/g, "")).filter(Boolean);
  }
  if (/^(jsonb?|json)/.test(t)) { if (typeof v === "object") return v; try { return JSON.parse(v); } catch { return v; } }
  if (/^(integer|bigint|smallint|numeric|real|double)/.test(t)) { const n = Number(String(v).replace(/,/g, "")); return Number.isFinite(n) ? n : null; }
  if (/^boolean/.test(t)) return /^(true|yes|1|y)$/i.test(String(v));
  if (/^date$/.test(t) && typeof v === "number") return new Date(Math.round((v - 25569) * 864e5)).toISOString().slice(0, 10); // Excel serial date
  return typeof v === "object" ? JSON.stringify(v) : String(v);
}

export function cleanRow(table, row, { forInsert } = {}) {
  const out = {};
  for (const c of table.columns) {
    if (!(c.name in row)) continue;
    const v = coerce(c, row[c.name]);
    if (v === undefined) continue;
    if (forInsert && v === null && c.default && !c.nullable) continue; // let the default (id, timestamps) apply
    out[c.name] = v;
  }
  return out;
}
